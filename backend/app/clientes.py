"""Un supermercado, una base de datos.

**La idea en una frase:** el programa es uno solo, pero cada cliente tiene su
propia base de datos dentro de la misma instancia de Postgres. Una consulta que
corre contra la base de un supermercado no puede ni nombrar la tabla de otro —
la separación la hace el motor, no la disciplina de quien escribe la consulta.

Se eligió así por tres razones, y la tercera es la que decidió:

1. Cuesta lo mismo que mezclar todo con una columna `tenant_id`: la instancia de
   Postgres es la misma y Render permite crear bases adentro de ella.
2. Aísla por construcción y no por política. Con una columna, una sola consulta
   que se olvide del filtro entrega los contratos de un supermercado a otro, sin
   error y sin aviso.
3. **No necesita migraciones.** La regla de este repositorio es que
   `create_all` crea tablas que faltan pero nunca agrega columnas a una que ya
   existe. Meter `tenant_id` en diez tablas con datos vivos adentro pedía
   adoptar Alembic; armar una base nueva y vacía no pide nada. (Desde el
   2026-10-30 hay Alembic, sólo aditivo, para lo que `create_all` no hace: ver
   `app/migraciones.py`. La razón sigue en pie: separar por base no pidió
   tocar una sola tabla con datos.)

**Dónde vive la lista de clientes.** En la base por defecto —la que apunta
`DATABASE_URL`, que además es la de GALERIAS—, en la tabla `clientes`.
`create_all` va a crear esa tabla también dentro de la base de cada cliente,
donde no significa nada: **la única copia que vale es la de la base por
defecto**, y por eso se lee siempre con `sesion_registro()` y nunca con la
sesión de un cliente.
"""
import contextlib
import logging
import os
import re
import threading
import time
import weakref
from dataclasses import dataclass
from urllib.parse import urlsplit, urlunsplit

from fastapi import HTTPException, Request
from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.util import LRUCache

from app.database import (
    SQLALCHEMY_DATABASE_URL,
    Base,
    argumentos_de_conexion,
    argumentos_de_pool,
    engine as motor_por_defecto,
)

# El interruptor de estado de cuenta (Fase 2). El import va ARRIBA, a nivel de
# módulo, por dos motivos: acá se aplica el corte en cada pedido, y de paso
# `plataforma_estado` importa `models/plataforma.py`, con lo que las tablas
# nuevas quedan en `Base.metadata` antes de que el arranque llame a
# `create_all()`. No hay ciclo: `models/plataforma.py` sólo importa
# `app.database`, que no importa este archivo a nivel de módulo.
from app import plataforma_estado

log = logging.getLogger("recabra.clientes")

# Cada cliente abre su propio grupo de conexiones, y Postgres admite pocas (100
# en los planes chicos de Render). Los valores de fábrica de SQLAlchemy —5 fijas
# más 10 de desborde— se comerían el límite con siete supermercados. Con éstos
# un cliente puede tener hasta cinco pedidos a la vez (como siempre) pero su
# motor guarda UNA sola conexión ociosa: lo que se espera son muchos
# supermercados chicos, y así el tope alcanza para el doble de ellos «tibios».
# Lo que hace que entren cientos de clientes no es este número sino que los
# motores se SUELTAN cuando nadie los usa y que el total tiene tope: ver
# «Motores, uno por cliente» más abajo.
POOL_POR_CLIENTE = 1
DESBORDE_POR_CLIENTE = 4

SLUG_VALIDO = re.compile(r"^[a-z][a-z0-9_]{1,30}$")


@dataclass(frozen=True)
class Cliente:
    """Un supermercado que usa el sistema."""
    slug: str        # "olimpica" — va adentro del token y arma el nombre de la base
    nombre: str      # "Olímpica" — lo que se ve en la pantalla de ingreso
    db_name: str     # el nombre real de la base en Postgres
    activo: bool = True


def nombre_de_base(slug: str) -> str:
    return f"recabra_{slug}"


def url_para(db_name: str) -> str:
    """La URL de conexión de esa base, derivada de la que ya está configurada.

    Es la misma instancia: cambia el último componente, que es justo lo que dice
    la documentación de Render para conectarse a una base adicional.

    Se parsea de verdad en vez de cortar por la última barra porque la URL puede
    traer parámetros —`?sslmode=require` es el caso típico en Postgres
    administrado—. Cortando a mano, el nombre de la base se llevaría el
    `?sslmode=require` puesto y la conexión del cliente nuevo saldría sin TLS o
    directamente no saldría.
    """
    base = SQLALCHEMY_DATABASE_URL
    if base.startswith("sqlite"):
        # En desarrollo y en las pruebas, una base es un archivo. Sirve igual
        # para probar el aislamiento, que es lo que importa.
        cabeza, _, cola = base.rpartition("/")
        sufijo = ".db" if cola.endswith(".db") else ""
        return f"{cabeza}/{db_name}{sufijo}"
    partes = urlsplit(base)
    return urlunsplit(partes._replace(path=f"/{db_name}"))


# ─── Motores, uno por cliente… mientras se usa ────────────────────────────────
#
# Hasta el 2026-11-23 cada cliente abría su motor la primera vez y no lo soltaba
# nunca: N clientes eran hasta 2N conexiones ociosas (y 5N con todos pidiendo a
# la vez), y la instancia de Postgres admite 100. Medido con un Postgres 16 de
# 100 conexiones: el supermercado número 51 ya no se podía fundar.
#
# Ahora hay tres frenos, los tres configurables por entorno:
#
# · `DB_CONEXIONES_CLIENTES` (30): el tope de conexiones abiertas a bases de
#   clientes, sumando todos los motores. Cuando hace falta una más y no hay
#   lugar, primero se le cierran las GUARDADAS al cliente que hace más que
#   nadie usa (su motor queda: volver a usarlo cuesta sólo conectar); si de
#   verdad están todas trabajando, el pedido espera `DB_ESPERA_CONEXION_S`
#   (10) y recién entonces contesta 503 (`SinConexiones`). 0 = sin tope.
# · `DB_MOTORES_MAX` (300): cuántos motores de cliente quedan vivos. Al abrir
#   uno de más se suelta ENTERO el menos usado que no esté atendiendo a nadie.
#   Un motor sin conexiones casi no pesa (comparte el dialecto y la caché de
#   consultas con los demás: ver «Un solo dialecto»); el tope acota la memoria.
# · `DB_MOTOR_OCIOSO_S` (300): un motor que nadie usa hace ese rato se suelta
#   (`soltar_motores_ociosos`, que el servicio llama cada minuto).
#
# El motor de la base por defecto —el registro y el cliente de siempre— queda
# afuera de todo esto: es el de `app/database.py`, con su grupo de siempre (5
# fijas, 10 de desborde), y no se suelta nunca. La cuenta para Postgres es
# entonces 15 + `DB_CONEXIONES_CLIENTES` por instancia, y durante un despliegue
# hay DOS instancias a la vez: con 100 conexiones, 45 + 45 dejan lugar para el
# respaldo, las migraciones y la consola de Render.
#
# **Soltar un motor nunca rompe un pedido en vuelo.** `dispose()` sólo cierra
# las conexiones que están devueltas; la que un pedido tiene en la mano sigue
# sirviendo, y al devolverla se cierra en vez de quedar guardada en un motor
# que ya nadie mira (`_al_devolver`). Las cachés de «Un solo proceso»
# (membresías, estado de cuenta, la copia, las sesiones cerradas) no cuelgan de
# ningún motor: soltarlo no las toca.

_motores: dict[str, Engine] = {}
_fabricas: dict[str, sessionmaker] = {}

# La caché de consultas compiladas de los motores de cliente: UNA para todos, y
# acotada (`DB_CONSULTAS_EN_CACHE`, 1000). Cada motor de SQLAlchemy trae la suya
# (500 consultas), y medido son unos 30 KB por consulta. En Postgres, además,
# todos los motores de cliente comparten el dialecto (ver «Un solo dialecto»),
# así que una consulta se compila una vez y les sirve a todos: mil entradas son
# de sobra para toda la aplicación. El motor de la base por defecto conserva
# la suya, como siempre.
_ultimo_uso: dict[str, float] = {}
# Los clientes que hicieron algún PEDIDO desde la última vez que alguien
# preguntó (`tocados_recien`): la cola de correos mira sólo a ésos. Se anota en
# `sesion_para_pedido` y no al abrir el motor, o la propia pasada de la cola
# —que abre la base para mirar— los volvería a anotar para siempre.
_tocados: set[str] = set()
_candado = threading.RLock()


def _es_sqlite() -> bool:
    return SQLALCHEMY_DATABASE_URL.startswith("sqlite")


def _entero_de_entorno(nombre: str, defecto: int) -> int:
    try:
        return max(0, int((os.getenv(nombre) or "").strip() or defecto))
    except ValueError:
        return defecto


_consultas_compiladas = LRUCache(max(100, _entero_de_entorno("DB_CONSULTAS_EN_CACHE", 1000)))


def conexiones_maximas() -> int:
    """`DB_CONEXIONES_CLIENTES`: el tope de conexiones a bases de clientes.
    30 en Postgres; en SQLite (desarrollo y pruebas) no hay tope salvo que se
    pida. 0 = sin tope."""
    return _entero_de_entorno("DB_CONEXIONES_CLIENTES", 0 if _es_sqlite() else 30)


def motores_maximos() -> int:
    """`DB_MOTORES_MAX`: cuántos motores de cliente quedan vivos (300). 0 = sin tope."""
    return _entero_de_entorno("DB_MOTORES_MAX", 300)


def segundos_de_ocio() -> int:
    """`DB_MOTOR_OCIOSO_S`: cuánto puede pasar un motor sin uso antes de
    soltarse (300). 0 = no se sueltan por ocio."""
    return _entero_de_entorno("DB_MOTOR_OCIOSO_S", 300)


def espera_de_conexion() -> float:
    """`DB_ESPERA_CONEXION_S`: cuánto espera un pedido una conexión cuando el
    tope está lleno (10 s)."""
    return float(_entero_de_entorno("DB_ESPERA_CONEXION_S", 10))


SIN_CONEXIONES = (
    "RECABRA está atendiendo muchos pedidos a la vez. Prueba de nuevo en unos segundos."
)


class SinConexiones(HTTPException):
    """El tope de conexiones está lleno y nadie soltó una a tiempo. Un 503 con
    `Retry-After`, no un 500: el pedido se puede repetir tal cual."""

    def __init__(self) -> None:
        super().__init__(status_code=503, detail=SIN_CONEXIONES, headers={"Retry-After": "5"})


# Las conexiones abiertas a bases de clientes: id → (referencia débil, slug).
# Débil para que una que se pierde sin cerrarse (un motor que el recolector se
# llevó) salga sola de la cuenta: el tope no se puede «gastar» por un descuido.
# Las de SQLite no admiten referencia débil (`None`): ésas salen al cerrarse.
_conexiones: dict[int, tuple["weakref.ref | None", str]] = {}
_reservadas = 0
_lugar = threading.Condition()  # su candado es reentrante: el recolector puede
                                # llamar a `_olvidar_id` en el mismo hilo
_de_este_hilo = threading.local()


class _NoAbrir(Exception):
    """`_cerrar_guardadas` no encontró una conexión guardada: no se abre otra."""


def _olvidar_id(clave: int) -> None:
    with _lugar:
        _conexiones.pop(clave, None)
        _lugar.notify_all()


def _anotar_conexion(conexion, slug: str) -> None:
    clave = id(conexion)
    try:
        ref = weakref.ref(conexion, lambda _r, k=clave: _olvidar_id(k))
    except TypeError:
        ref = None
    _conexiones[clave] = (ref, slug)


def _vivas(slug: str | None = None) -> int:
    vivas = 0
    for ref, de_quien in list(_conexiones.values()):
        if slug is not None and de_quien != slug:
            continue
        conexion = ref() if ref is not None else None
        if ref is None or (conexion is not None and not getattr(conexion, "closed", 0)):
            vivas += 1
    return vivas


def conexiones_abiertas() -> int:
    """Cuántas conexiones a bases de clientes tiene abiertas este proceso."""
    with _lugar:
        return _vivas()


def _pedir_lugar(slug: str) -> None:
    """Reserva el lugar de una conexión nueva, o espera a que haya."""
    global _reservadas
    tope = conexiones_maximas()
    limite = time.monotonic() + espera_de_conexion()
    while True:
        with _lugar:
            if tope <= 0 or _vivas() + _reservadas < tope:
                _reservadas += 1
                return
        # Sin lugar: antes de esperar, se le cierran las guardadas a otro cliente.
        if _cerrar_las_del_menos_usado(excepto=slug):
            continue
        with _lugar:
            falta = limite - time.monotonic()
            if falta <= 0:
                log.warning("Sin conexiones para %s: las %d del tope están trabajando", slug, tope)
                raise SinConexiones()
            _lugar.wait(min(0.05, falta))


def _conectar(slug: str, abrir):
    """Abre UNA conexión a la base de ese cliente, dentro del tope: reserva el
    lugar, conecta y la anota. Toda conexión de un motor de cliente nace acá."""
    global _reservadas
    if getattr(_de_este_hilo, "sin_abrir", False):
        raise _NoAbrir()
    _pedir_lugar(slug)
    try:
        conexion = abrir()
    except BaseException:
        with _lugar:
            _reservadas -= 1
            _lugar.notify_all()
        raise
    with _lugar:
        _anotar_conexion(conexion, slug)
        _reservadas -= 1
    return conexion


def _instrumentar(motor: Engine, slug: str, conecta_el_dialecto: bool) -> None:
    """Engancha el motor de un cliente a la cuenta de conexiones.

    ``conecta_el_dialecto``: el motor salió de `create_engine` y quien abre la
    conexión es su dialecto (propio de ese motor): se lo intercepta con
    `do_connect`. Los que comparten dialecto (`_motor_de_postgres`) ya abren
    por `_conectar`, y ahí `do_connect` NO se puede usar: es un evento del
    dialecto, y sonaría en las conexiones de todos los clientes."""

    def _al_conectar(dialect, _registro, cargs, cparams):
        return _conectar(slug, lambda: dialect.connect(*cargs, **cparams))

    def _al_cerrar(conexion, *_):
        _olvidar_id(id(conexion))

    def _al_devolver(_conexion, registro):
        # El motor ya se soltó: esta conexión era de un pedido que estaba en
        # vuelo. Se cierra acá en vez de quedar guardada donde nadie la busca.
        if _motores.get(slug) is not motor:
            registro.invalidate()
            return
        # Quedó guardada: si alguien espera lugar, que UNO mire ahora (puede
        # pedir que se cierre) en vez de dormir.
        with _lugar:
            _lugar.notify()

    if conecta_el_dialecto:
        event.listen(motor, "do_connect", _al_conectar)
    event.listen(motor, "close", _al_cerrar)
    event.listen(motor, "close_detached", _al_cerrar)
    event.listen(motor, "checkin", _al_devolver)


# ─── Un solo dialecto para todos los motores de Postgres ──────────────────────
#
# `create_engine` le arma a cada motor su propio DIALECTO —el objeto que sabe
# hablar con ese servidor—, lo inicia con media docena de consultas la primera
# vez que conecta, y guarda las consultas compiladas por dialecto. Para una
# base, perfecto. Para cientos de bases del MISMO servidor es hacer cientos de
# veces lo mismo: medido el 2026-11-23, 4,5 ms y ~0,2 MB por motor nuevo, más
# ~30 KB por cada consulta que ese motor compila (las mismas que ya compiló el
# de al lado). Y al soltar un motor todo eso quedaba para el recolector de
# basura, que frenaba el proceso entero 100–450 ms cada pocos segundos cuando
# había más clientes activos que motores.
#
# Las bases de los clientes viven todas en la misma instancia, con el mismo
# usuario y la misma versión: el dialecto es el mismo. Así que se inicia UNO
# (`_dialecto_compartido`, contra la base del registro) y cada motor de cliente
# se arma alrededor de él: su propio grupo de conexiones, su propia URL, el
# dialecto y la caché de consultas de todos. Un motor nuevo cuesta lo que
# cuesta conectar, y soltarlo no deja casi nada atrás.
#
# Es armar a mano lo que `create_engine` hace adentro (SQLAlchemy 2.0.x, fijada
# en `requirements.txt`). Si algo de eso cambia o falla, `_motor` cae al
# `create_engine` de siempre y lo deja dicho en el log: más lento, igual de
# correcto. SQLite (desarrollo y pruebas) va siempre por `create_engine`.

_prototipo: Engine | None = None
_prototipo_candado = threading.Lock()


def _dialecto_compartido():
    """El dialecto de Postgres, ya iniciado contra este servidor."""
    global _prototipo
    with _prototipo_candado:
        if _prototipo is None:
            from sqlalchemy.pool import NullPool

            prototipo = create_engine(
                SQLALCHEMY_DATABASE_URL, poolclass=NullPool,
                connect_args=argumentos_de_conexion(SQLALCHEMY_DATABASE_URL),
            )
            with prototipo.connect():
                pass  # la primera conexión es la que inicia el dialecto
            _prototipo = prototipo
        return _prototipo.dialect


def _motor_de_postgres(slug: str, url: str) -> Engine:
    """El motor de un cliente, con el dialecto y la caché de consultas de todos."""
    from sqlalchemy.engine import make_url
    from sqlalchemy.pool import QueuePool

    dialecto = _dialecto_compartido()
    destino = make_url(url)
    cargs_fijos, cparams = dialecto.create_connect_args(destino)
    cparams.update(argumentos_de_conexion(url))
    cargs = list(cargs_fijos)

    def abrir(_registro=None):
        return _conectar(slug, lambda: dialecto.connect(*cargs, **cparams))

    opciones = argumentos_de_pool(url)
    grupo = QueuePool(
        abrir,
        pool_size=POOL_POR_CLIENTE,
        max_overflow=DESBORDE_POR_CLIENTE,
        # Render corta las conexiones quietas; sin esto la primera consulta de
        # la mañana falla con "server closed the connection".
        pre_ping=bool(opciones.get("pool_pre_ping")),
        recycle=int(opciones.get("pool_recycle", -1)),
        dialect=dialecto,
    )
    # Lo que el dialecto le hace a cada conexión nueva (tipos, codificación):
    # lo mismo que engancha `create_engine`.
    al_conectar = dialecto.on_connect_url(destino)
    if al_conectar is not None:
        event.listen(grupo, "connect", lambda conexion, _registro: al_conectar(conexion))
    propio = dialecto._builtin_onconnect()
    if propio is not None:
        event.listen(grupo, "connect", propio)
    return Engine(grupo, dialecto, destino, execution_options={"compiled_cache": _consultas_compiladas})


def _en_uso(motor: Engine) -> int:
    """Conexiones de ese motor que alguien tiene en la mano ahora."""
    contar = getattr(motor.pool, "checkedout", None)
    return max(0, contar()) if callable(contar) else 0


def _guardadas(slug: str, motor: Engine) -> int:
    """Conexiones de ese cliente abiertas y sin usar. Se cuentan las abiertas
    de verdad y no los casilleros del grupo, que pueden estar vacíos."""
    with _lugar:
        return max(0, _vivas(slug) - _en_uso(motor))


def _es_propio(motor: Engine) -> bool:
    """¿Es un motor de cliente (y no el de la base por defecto)?"""
    return motor is not motor_por_defecto


def _cerrar_guardadas(motor: Engine) -> int:
    """Cierra las conexiones que ese motor tiene guardadas y deja el motor como
    está (con su dialecto ya iniciado y su caché de consultas: volver a usarlo
    cuesta sólo conectar). Las que un pedido tiene en la mano no se tocan.
    Devuelve cuántas cerró."""
    cerradas = 0
    _de_este_hilo.sin_abrir = True
    try:
        for _ in range(POOL_POR_CLIENTE + DESBORDE_POR_CLIENTE + 1):
            # Con todas sus conexiones en la mano de alguien no hay ninguna
            # guardada, y pedirle una al grupo sería esperar a que la devuelvan.
            if _en_uso(motor) >= POOL_POR_CLIENTE + DESBORDE_POR_CLIENTE:
                break
            try:
                prestada = motor.raw_connection()
            except _NoAbrir:
                break  # no quedaba ninguna guardada
            except Exception:  # noqa: BLE001 — la base no contesta: nada que cerrar
                break
            try:
                prestada.invalidate()
            finally:
                prestada.close()
            cerradas += 1
    finally:
        _de_este_hilo.sin_abrir = False
    return cerradas


def _cerrar_las_del_menos_usado(excepto: str | None = None) -> bool:
    """Le cierra las conexiones guardadas a UN cliente —el que hace más que
    nadie usa— para hacerle lugar a otro. Devuelve si cerró alguna."""
    with _candado:
        candidatos = sorted(
            (_ultimo_uso.get(slug, 0.0), slug, motor)
            for slug, motor in _motores.items()
            if slug != excepto and _es_propio(motor) and _guardadas(slug, motor) > 0
        )
    for _uso, _slug, motor in candidatos:
        if _cerrar_guardadas(motor) > 0:
            return True
    return False


def _soltar_el_menos_usado(excepto: str | None = None) -> bool:
    """Suelta entero UN motor de cliente —el que hace más que nadie usa y no
    está atendiendo a nadie—. Es lo que acota cuántos motores hay (la memoria).
    Devuelve si soltó alguno."""
    with _candado:
        libres = [
            (_ultimo_uso.get(slug, 0.0), slug)
            for slug, motor in _motores.items()
            if slug != excepto and _es_propio(motor) and _en_uso(motor) == 0
        ]
        if not libres:
            return False
        elegido = min(libres)[1]
    soltar_motor(elegido)
    return True


def soltar_motores_ociosos() -> list[str]:
    """Suelta los motores de cliente que nadie usa hace `DB_MOTOR_OCIOSO_S`.
    Devuelve a quiénes soltó. Lo llama el servicio cada minuto."""
    limite = segundos_de_ocio()
    if limite <= 0:
        return []
    ahora = time.monotonic()
    with _candado:
        viejos = [
            slug for slug, motor in _motores.items()
            if _es_propio(motor) and _en_uso(motor) == 0 and ahora - _ultimo_uso.get(slug, ahora) > limite
        ]
    for slug in viejos:
        soltar_motor(slug)
    return viejos


def soltar_todos_los_motores() -> None:
    """Cierra las conexiones de todos los clientes (al apagar el servicio). Lo
    que el proceso sabe de cada cliente —preparado, degradado— no se toca."""
    with _candado:
        slugs = [slug for slug, motor in _motores.items() if _es_propio(motor)]
    for slug in slugs:
        soltar_motor(slug)


def tocados_recien() -> set[str]:
    """Los clientes que hicieron algún pedido desde la última llamada a esta función."""
    with _candado:
        slugs = set(_tocados)
        _tocados.clear()
    return slugs


def motores_abiertos() -> list[str]:
    """Los clientes con motor propio abierto ahora (para la consola y las pruebas)."""
    with _candado:
        return sorted(slug for slug, motor in _motores.items() if _es_propio(motor))


# ─── Clientes degradados (auditoría P1-6) ─────────────────────────────────────
#
# Si la base de un cliente no se puede preparar —borrada, sin permisos,
# corrupta—, ese cliente queda anotado acá con su motivo (que va al log, nunca a
# la respuesta), sus pedidos reciben un 503 claro, y los demás siguen. Antes del
# P1-6 una sola base caída abortaba el arranque del servicio entero. Se vuelve a
# intentar solo: en el próximo pedido de ese cliente pasado
# `DB_REINTENTO_DEGRADADO_S` (60) y en cada vuelta de mantenimiento
# (`reintentar_degradados`).

_degradados: dict[str, str] = {}
_degradado_en: dict[str, float] = {}

CLIENTE_DEGRADADO = (
    "La base de este supermercado no está disponible en este momento. "
    "Prueba de nuevo en unos minutos; si sigue, avísale a RECABRA."
)


class ClienteNoDisponible(HTTPException):
    """La base de ese cliente no se pudo preparar. Un 503 y no un 500: no es un
    error del pedido, y se puede reintentar."""

    def __init__(self) -> None:
        super().__init__(status_code=503, detail=CLIENTE_DEGRADADO, headers={"Retry-After": "120"})


def marcar_degradado(slug: str, motivo: str) -> None:
    with _candado:
        _degradados[slug] = motivo
        _degradado_en[slug] = time.monotonic()
        _preparados.discard(slug)


def quitar_degradado(slug: str) -> None:
    with _candado:
        _degradados.pop(slug, None)
        _degradado_en.pop(slug, None)


def degradados() -> dict[str, str]:
    """Una copia: slug → motivo (texto del log, no para mostrar)."""
    with _candado:
        return dict(_degradados)


def esta_degradado(slug: str) -> bool:
    with _candado:
        return slug in _degradados


# ─── La base de cada cliente se prepara cuando hace falta ─────────────────────
#
# Hasta el 2026-11-23 el arranque preparaba (tablas + migraciones) la base de
# CADA cliente activo antes de atender. Con cientos de bases eso son minutos, y
# Render da por caído un despliegue que no contesta el health check a tiempo.
# Ahora el arranque prepara sólo el registro y el cliente de siempre, y la base
# de los demás se prepara la primera vez que alguien la pide en ESTE proceso
# —un pedido, el mantenimiento, la consola—, con un candado por cliente.
#
# **La garantía es la misma: ningún pedido corre contra una base sin migrar.**
# Toda sesión y todo motor de cliente salen de `sesion_de` / `motor_de`, y las
# dos pasan por `_asegurar_preparado` antes de entregar nada. La vuelta de
# mantenimiento que corre al arrancar las recorre a todas, así que en la
# práctica quedan listas en segundo plano mientras el servicio ya atiende.

_preparados: set[str] = set()
_candados_de_preparacion: dict[str, threading.Lock] = {}


def segundos_de_reintento() -> int:
    """`DB_REINTENTO_DEGRADADO_S`: cada cuánto un pedido vuelve a intentar
    preparar la base de un cliente degradado (60)."""
    return _entero_de_entorno("DB_REINTENTO_DEGRADADO_S", 60)


def esta_preparado(slug: str) -> bool:
    return slug in _preparados


def olvidar_preparacion(slug: str) -> None:
    """Que la próxima vez se vuelva a preparar (se borró su base, cambió de base)."""
    with _candado:
        _preparados.discard(slug)


def _asegurar_preparado(cliente: "Cliente") -> None:
    slug = cliente.slug
    if slug in _preparados:
        return
    if vive_en_la_base_principal(cliente):
        # La base por defecto la prepara el arranque, antes de atender. (Acá
        # entra también el «cliente» de la consola, que apunta a esa base.)
        # Por la BASE y no por quién es: el de siempre, una vez mudado a su
        # base propia (`services/mudanza.py`), se prepara como cualquiera.
        if esta_degradado(slug):
            raise ClienteNoDisponible()
        return
    with _candado:
        propio = _candados_de_preparacion.setdefault(slug, threading.Lock())
    with propio:
        if slug in _preparados:
            return
        with _candado:
            desde = _degradado_en.get(slug)
        if desde is not None and time.monotonic() - desde < segundos_de_reintento():
            raise ClienteNoDisponible()
        try:
            preparar_esquema(cliente)
        except SinConexiones:
            # No es la base de este cliente: es que el servicio está lleno. No
            # se lo marca degradado; el próximo pedido lo intenta de nuevo.
            raise
        except Exception as e:  # noqa: BLE001
            # El texto del driver va al log (trae servidor y usuario), no a la
            # respuesta: el pedido ve `CLIENTE_DEGRADADO`.
            log.exception("La base del cliente %s no se pudo preparar: queda degradado", slug)
            marcar_degradado(slug, f"{type(e).__name__}: {e}")
            raise ClienteNoDisponible() from e
        if desde is not None:
            log.warning("La base del cliente %s volvió: deja de estar degradado", slug)


def _motor(cliente: "Cliente") -> Engine:
    """El motor de ese cliente, creado si hace falta. SIN preparar la base: lo
    usan `preparar_esquema` y el alta, que son quienes la preparan."""
    with _candado:
        _ultimo_uso[cliente.slug] = time.monotonic()
        motor = _motores.get(cliente.slug)
        if motor is not None:
            return motor
        if cliente.db_name == _db_por_defecto():
            # El cliente que ya existía usa el motor que ya existía: ni una
            # conexión de más, y ningún cambio de comportamiento.
            motor = motor_por_defecto
        else:
            # Lugar para uno más: afuera el menos usado que no atienda a nadie.
            # Si todos están atendiendo se pasa del tope por un rato (los
            # pedidos en vuelo no se cortan); el de conexiones sigue mandando.
            tope = motores_maximos()
            while tope > 0 and sum(1 for m in _motores.values() if _es_propio(m)) >= tope:
                if not _soltar_el_menos_usado(excepto=cliente.slug):
                    break
            url = url_para(cliente.db_name)
            motor = None
            if not _es_sqlite():
                try:
                    motor = _motor_de_postgres(cliente.slug, url)
                    _instrumentar(motor, cliente.slug, conecta_el_dialecto=False)
                except Exception:  # noqa: BLE001
                    log.warning(
                        "No se pudo armar el motor de %s con el dialecto compartido: "
                        "se usa create_engine", cliente.slug, exc_info=True,
                    )
                    motor = None
            if motor is None:
                motor = create_engine(
                    url,
                    # El tope de cada consulta, el mismo que el de la base por
                    # defecto (`app/database.py`); en Postgres, además, un grupo
                    # chico con `pool_pre_ping` y `pool_recycle`.
                    connect_args=argumentos_de_conexion(url),
                    execution_options={"compiled_cache": _consultas_compiladas},
                    **({} if _es_sqlite() else {"pool_size": POOL_POR_CLIENTE, "max_overflow": DESBORDE_POR_CLIENTE}),
                    **argumentos_de_pool(url),
                )
                _instrumentar(motor, cliente.slug, conecta_el_dialecto=True)
        _motores[cliente.slug] = motor
        _fabricas[cliente.slug] = sessionmaker(autocommit=False, autoflush=False, bind=motor)
        return motor


def _sesion(cliente: "Cliente") -> Session:
    with _candado:
        _motor(cliente)
        return _fabricas[cliente.slug]()


def motor_de(cliente: "Cliente") -> Engine:
    """El motor de ese cliente, con su base ya preparada (tablas y migraciones)."""
    _asegurar_preparado(cliente)
    return _motor(cliente)


def sesion_de(cliente: "Cliente") -> Session:
    """Una sesión contra la base de ese cliente, ya preparada. Si no se puede
    preparar levanta `ClienteNoDisponible` (503)."""
    _asegurar_preparado(cliente)
    return _sesion(cliente)


def _soltar_si_nadie_lo_usa(slug: str) -> None:
    with _candado:
        motor = _motores.get(slug)
        if motor is None or not _es_propio(motor) or _en_uso(motor) > 0:
            return
        soltar_motor(slug)


@contextlib.contextmanager
def motor_de_paso(cliente: "Cliente"):
    """El motor de un cliente para una tarea que los RECORRE a todos (el
    mantenimiento, las métricas de la consola, buscar a un titular).

    Si el motor ya estaba abierto —hay gente usándolo— queda como estaba; si lo
    abrió esta visita, se suelta al terminar. Sin esto, una vuelta por 200
    clientes dejaba 200 motores abiertos, o —con el tope— les sacaba el suyo a
    los que sí están trabajando.
    """
    with _candado:
        estaba = cliente.slug in _motores
    motor = motor_de(cliente)
    try:
        yield motor
    finally:
        if not estaba:
            _soltar_si_nadie_lo_usa(cliente.slug)


@contextlib.contextmanager
def sesion_de_paso(cliente: "Cliente"):
    """Como `motor_de_paso`, con la sesión ya abierta (y cerrada al salir).

    La sesión sale de `sesion_de`, como todas: es el punto que las pruebas de
    frontera espían para saber qué rutas abren la base de un cliente
    (`test_f01` de `test_auditoria_frontera.py`)."""
    with _candado:
        estaba = cliente.slug in _motores
    db = sesion_de(cliente)
    try:
        yield db
    finally:
        db.close()
        if not estaba:
            _soltar_si_nadie_lo_usa(cliente.slug)


def sesion_registro() -> Session:
    """Una sesión contra la base por defecto, que es donde vive la lista.

    **Nunca** se lee la lista de clientes desde la sesión de un cliente: la
    tabla existe ahí, pero está vacía y no significa nada.
    """
    return sessionmaker(autocommit=False, autoflush=False, bind=motor_por_defecto)()


def olvidar_motores() -> None:
    """Suelta todos los motores. Las pruebas arman una base nueva por prueba."""
    with _candado:
        motores = [m for m in _motores.values() if _es_propio(m)]
        _motores.clear()
        _fabricas.clear()
        _ultimo_uso.clear()
        _tocados.clear()
        _degradados.clear()
        _degradado_en.clear()
        _preparados.clear()
        _candados_de_preparacion.clear()
        _consultas_compiladas.clear()
    for motor in motores:
        motor.dispose()
    global _prototipo
    with _prototipo_candado:
        _prototipo = None
    olvidar_cache_de_clientes()


def _db_por_defecto() -> str:
    """El nombre de la base a la que apunta `DATABASE_URL`.

    Mismo cuidado que en `url_para`: sin parsear, un `?sslmode=require` quedaría
    pegado al nombre y el cliente de siempre no se reconocería como el de la
    base por defecto — abriría un motor aparte contra la misma base, gastando
    conexiones de a dos.
    """
    if SQLALCHEMY_DATABASE_URL.startswith("sqlite"):
        cola = SQLALCHEMY_DATABASE_URL.rpartition("/")[2]
        return cola[:-3] if cola.endswith(".db") else cola
    return urlsplit(SQLALCHEMY_DATABASE_URL).path.lstrip("/")


# ─── La lista ─────────────────────────────────────────────────────────────────

SLUG_POR_DEFECTO = os.getenv("CLIENTE_POR_DEFECTO", "galerias")
NOMBRE_POR_DEFECTO = os.getenv("CLIENTE_POR_DEFECTO_NOMBRE", "Galerías")


def _fila_a_cliente(fila) -> Cliente:
    return Cliente(slug=fila.slug, nombre=fila.nombre, db_name=fila.db_name, activo=fila.activo)


def listar(solo_activos: bool = True) -> list[Cliente]:
    from app.models.models import ClienteRow

    db = sesion_registro()
    try:
        q = db.query(ClienteRow)
        if solo_activos:
            q = q.filter(ClienteRow.activo == True)  # noqa: E712
        return [_fila_a_cliente(f) for f in q.order_by(ClienteRow.nombre).all()]
    finally:
        db.close()


# ─── Caché de `buscar` (auditoría P1-7) ───────────────────────────────────────
#
# `cliente_del_pedido` llama a `buscar(slug)` en CADA pedido, y eso era una
# consulta al registro por pedido —el sondeo de cada pestaña, cada 20 s, más
# cada foto—. Se guarda la respuesta unos segundos (`CACHE_CLIENTES_S`, 10 por
# defecto; 0 lo apaga). Lo que la vuelve segura es la invalidación: cualquier
# alta, renombre, archivo, reactivación o mudanza de un `ClienteRow` —todos
# pasan por el ORM— la vacía al confirmarse (`_vigilar_registro`). El TTL sólo
# cubre lo que el ORM no ve: otra instancia del servicio, o una fila tocada a
# mano en la consola de Postgres.

_cache_buscar: dict[str, tuple[float, "Cliente | None"]] = {}
_cache_candado = threading.Lock()


def _segundos_de_cache() -> float:
    try:
        return max(0.0, float(os.getenv("CACHE_CLIENTES_S", "10")))
    except ValueError:
        return 10.0


def olvidar_cache_de_clientes() -> None:
    """Vacía la caché de `buscar`. Lo llama el ORM al confirmar un cambio en
    `clientes`; también sirve a mano (scripts, pruebas)."""
    global _generacion_cache
    with _cache_candado:
        _cache_buscar.clear()
        _generacion_cache += 1


# Sube con cada vaciado. Una lectura que empezó ANTES de un vaciado no guarda lo
# que leyó: pudo leer la fila de antes del commit que la cambió.
_generacion_cache = 0


def _al_tocar_un_cliente(_mapper, _conexion, fila) -> None:
    """Un `ClienteRow` se insertó, cambió o se borró en un flush: se vacía la
    caché YA y otra vez cuando esa sesión confirme (o deshaga). La segunda es
    la que importa: entre el flush y el commit otro hilo puede volver a llenar
    la caché leyendo la fila VIEJA, que es la única confirmada."""
    from sqlalchemy import event
    from sqlalchemy.orm import object_session

    olvidar_cache_de_clientes()
    sesion = object_session(fila)
    if sesion is not None and not sesion.info.get("_vigila_clientes"):
        sesion.info["_vigila_clientes"] = True

        def _despues(s, *_a):
            s.info.pop("_vigila_clientes", None)
            olvidar_cache_de_clientes()

        event.listen(sesion, "after_commit", _despues, once=True)
        event.listen(sesion, "after_rollback", _despues, once=True)


_registro_vigilado = False


def _vigilar_registro() -> None:
    """Engancha la invalidación a la clase `ClienteRow` (una sola vez por
    import del módulo: las pruebas reimportan todo `app.*`, clase incluida)."""
    global _registro_vigilado
    if _registro_vigilado:
        return
    from sqlalchemy import event
    from app.models.models import ClienteRow

    for evento in ("after_insert", "after_update", "after_delete"):
        event.listen(ClienteRow, evento, _al_tocar_un_cliente)
    _registro_vigilado = True


def buscar(slug: str) -> Cliente | None:
    import time

    slug = (slug or "").strip().lower()
    if not slug:
        return None
    _vigilar_registro()
    ttl = _segundos_de_cache()
    if ttl <= 0:
        return _buscar_en_el_registro(slug)
    with _cache_candado:
        guardado = _cache_buscar.get(slug)
        generacion = _generacion_cache
    if guardado is not None and time.monotonic() - guardado[0] < ttl:
        return guardado[1]
    cliente = _buscar_en_el_registro(slug)
    with _cache_candado:
        if generacion == _generacion_cache:
            _cache_buscar[slug] = (time.monotonic(), cliente)
    return cliente


def _buscar_en_el_registro(slug: str) -> Cliente | None:
    from app.models.models import ClienteRow

    db = sesion_registro()
    try:
        fila = db.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if fila is None or not fila.activo:
            return None
        return _fila_a_cliente(fila)
    finally:
        db.close()


# Las dos preguntas que `cliente_del_pedido` hace por cada pedido sin cliente en
# el token. Van a la misma caché que `buscar` (se vacía con cualquier cambio en
# `clientes`), con claves que ningún slug puede tener: sin eso, con cientos de
# clientes cada pedido anónimo —un robot, un enlace roto— leía la lista entera.
_CLAVE_DE_SIEMPRE = "\x00siempre"
_CLAVE_DE_CUANTOS = "\x00cuantos"


def _con_cache(clave: str, leer):
    ttl = _segundos_de_cache()
    if ttl <= 0:
        return leer()
    _vigilar_registro()
    with _cache_candado:
        guardado = _cache_buscar.get(clave)
        generacion = _generacion_cache
    if guardado is not None and time.monotonic() - guardado[0] < ttl:
        return guardado[1]
    valor = leer()
    with _cache_candado:
        if generacion == _generacion_cache:
            _cache_buscar[clave] = (time.monotonic(), valor)
    return valor


def el_de_siempre() -> Cliente | None:
    """El cliente de la instalación original, si está activo. `None` si está
    archivado.

    Es el que vive en la base por defecto; y, cuando ya se mudó a su base
    propia (P2-4, `services/mudanza.py`) y en la base por defecto no vive
    nadie, el que lleva el código de siempre (`CLIENTE_POR_DEFECTO`): mudarlo
    le cambia la base, no quién es."""
    def leer():
        from app.models.models import ClienteRow

        db = sesion_registro()
        try:
            fila = (
                db.query(ClienteRow)
                .filter(ClienteRow.db_name == _db_por_defecto(), ClienteRow.activo == True)  # noqa: E712
                .first()
            )
            if fila is None and db.query(ClienteRow).filter(ClienteRow.db_name == _db_por_defecto()).count() == 0:
                fila = (
                    db.query(ClienteRow)
                    .filter(ClienteRow.slug == SLUG_POR_DEFECTO, ClienteRow.activo == True)  # noqa: E712
                    .first()
                )
            return _fila_a_cliente(fila) if fila is not None else None
        finally:
            db.close()

    return _con_cache(_CLAVE_DE_SIEMPRE, leer)


def cuantos_activos() -> int:
    """Cuántos clientes activos hay (sin traer la lista)."""
    def leer():
        from app.models.models import ClienteRow

        db = sesion_registro()
        try:
            return db.query(ClienteRow).filter(ClienteRow.activo == True).count()  # noqa: E712
        finally:
            db.close()

    return _con_cache(_CLAVE_DE_CUANTOS, leer)


def unico() -> Cliente | None:
    """El cliente, cuando hay uno solo **y es el de siempre**.

    Resuelve lo que llega SIN claim `cliente`: un pedido sin credencial (para
    que `require_auth` conteste su 401 de siempre), un ingreso por clave sin
    `cliente`, y los tokens y enlaces de montaje emitidos antes del
    multi-tenant, que nacieron todos en la instalación original.

    **Con dos o más clientes activos devuelve `None`, y es a propósito**
    (revisado el 2026-11-23, antes de abrir el alta al público). Una credencial
    que no dice de qué supermercado es no se le atribuye a ninguno: si mañana
    un camino nuevo emitiera por error un enlace sin `cliente` para el
    supermercado B, atribuírselo «al de siempre» abriría un espacio de A con el
    mismo código. Cerrado, ese error se ve como un 401 y no como una fuga.

    Y no deja a nadie afuera: desde el 2026-08-30 (#27) TODO token lleva su
    cliente —la sesión, el de medios, el enlace de montaje, el de la guía; lo
    vigila `test_varios_supermercados.py`—, y lo emitido antes ya venció (la
    sesión vivía 12 horas y el enlace de montaje 30 días: el último murió el
    2026-09-29). Las sesiones y los enlaces de Galerías que estén abiertos el
    día que entre el segundo cliente siguen andando: dicen `galerias`.

    Lo que sí cambia ese día, y sólo para quien opera: el ingreso de emergencia
    por clave (`LOGIN_LEGADO`) pide `cliente` en el cuerpo.

    **Y ese uno tiene que ser el de siempre** (2026-09-23): desde que la consola
    puede archivar clientes, «queda uno solo» dejó de querer decir «es el de
    siempre». Con GALERIAS archivado y otro cliente activo, un enlace viejo de
    montaje se habría resuelto contra la base del OTRO, con el mismo código de
    espacio. Ahora no se cae a nadie.

    No trae la lista: dos preguntas chicas al registro, guardadas en la caché
    de `buscar`. Antes era `listar()` entero por cada pedido anónimo.
    """
    siempre = el_de_siempre()
    if siempre is not None and cuantos_activos() == 1:
        return siempre
    return None


def vive_en_la_base_principal(cliente) -> bool:
    """¿Este cliente (o fila de `clientes`) vive en la base por defecto?

    Esa base es la del REGISTRO —usuarios, membresías, la lista de clientes—:
    borrarla sería borrar el sistema entero, y la prepara el arranque. Es una
    pregunta sobre DÓNDE están sus datos. Quién es el cliente original, lo
    contesta `es_el_de_siempre`.
    """
    return cliente.db_name == _db_por_defecto()


def es_el_de_siempre(cliente) -> bool:
    """¿Es el cliente de la instalación original?

    El que vive en la base por defecto —se decide por la base porque
    `registrar_el_de_siempre` sigue a `DATABASE_URL`, no a un nombre— o, una vez
    mudado a su base propia (P2-4, `services/mudanza.py`), el que lleva el
    código de siempre (`CLIENTE_POR_DEFECTO`). Mudarlo no le quita lo que tiene
    por ser quien es: no baja a plan gratis, queda fuera de la cobranza
    automática y de las cuentas sin uso, la clave de emergencia abre sólo el
    suyo y no se borra desde la consola.
    """
    return vive_en_la_base_principal(cliente) or cliente.slug == SLUG_POR_DEFECTO


def nombre_normalizado(nombre: str) -> str:
    """El nombre para COMPARAR, no para mostrar: sin tildes, sin mayúsculas y
    sin nada que no sea letra o número.

    «Galerías», «GALERIAS» y «galerías.» son el mismo supermercado para quien
    los lee en un selector, y dos clientes con el mismo nombre visible son
    justo la confusión que hace entrar a alguien al supermercado equivocado.
    """
    import unicodedata

    sin_tildes = "".join(
        c for c in unicodedata.normalize("NFKD", nombre or "") if not unicodedata.combining(c)
    )
    return "".join(c for c in sin_tildes.casefold() if c.isalnum())


def nombre_ocupado(reg: Session, nombre: str, excepto: str | None = None):
    """La fila de un cliente ACTIVO que ya se llama así (ver
    `nombre_normalizado`), o `None`.

    Sólo los activos: un cliente archivado no aparece en ningún selector, así
    que su nombre no confunde a nadie — y archivar el viejo es justamente cómo
    se libera un nombre para dárselo a otro.
    """
    from app.models.models import ClienteRow

    buscado = nombre_normalizado(nombre)
    if not buscado:
        return None
    for fila in reg.query(ClienteRow).filter(ClienteRow.activo == True).all():  # noqa: E712
        if fila.slug != excepto and nombre_normalizado(fila.nombre) == buscado:
            return fila
    return None


def registrar_el_de_siempre() -> Cliente:
    """Le pone nombre a la base que ya existe, sin mover un solo dato.

    La instalación que está viva hoy tiene siete tiendas adentro. Pasa a ser el
    cliente por defecto apuntando a la MISMA base: no se copia, no se migra, no
    se toca.

    **Y sigue a `DATABASE_URL` si la base se muda.** El cliente por defecto es,
    por definición, la base a la que apunta esa variable; si mañana el sistema
    cambia de proveedor —de Neon a Render, por decir— el nombre guardado deja de
    coincidir y el arranque lo corrige solo.

    Sin eso, mudar la base rompía todo en la primera petición: la fila seguiría
    diciendo el nombre viejo, `motor_de` no lo reconocería como el de siempre y
    abriría un motor aparte contra una base que en el destino no existe.
    """
    from app.models.models import ClienteRow

    db = sesion_registro()
    try:
        if db.query(ClienteRow).count() > 0:
            fila = db.query(ClienteRow).filter(ClienteRow.slug == SLUG_POR_DEFECTO).first()
            if fila is None:
                fila = db.query(ClienteRow).order_by(ClienteRow.slug).first()
            actual = _db_por_defecto()
            if fila.db_name == nombre_de_base(fila.slug) and fila.db_name != actual:
                # Ya se mudó a su base propia (P2-4, `services/mudanza.py`): es
                # un cliente como los demás y NO sigue a `DATABASE_URL`. Sin
                # esto, el primer arranque después de la mudanza lo devolvería
                # a la base principal, a la copia vieja de sus datos.
                return _fila_a_cliente(fila)
            if fila.db_name != actual:
                log.warning(
                    "La base del cliente %s se mudó: %s -> %s. Se actualiza el registro.",
                    fila.slug, fila.db_name, actual,
                )
                fila.db_name = actual
                db.commit()
            return _fila_a_cliente(fila)
        fila = ClienteRow(
            slug=SLUG_POR_DEFECTO, nombre=NOMBRE_POR_DEFECTO,
            db_name=_db_por_defecto(), activo=True,
        )
        db.add(fila)
        db.commit()
        log.info("Cliente por defecto registrado: %s -> base %s", fila.slug, fila.db_name)
        return _fila_a_cliente(fila)
    finally:
        db.close()


# ─── Dar de alta un cliente ───────────────────────────────────────────────────

class ErrorDeAlta(Exception):
    pass


def preparar_esquema(cliente: Cliente) -> None:
    """Las tablas que falten y la configuración por defecto, en la base del
    cliente: lo que hace el arranque con cada cliente ACTIVO.

    Lo usan el alta y la reactivación. Un cliente que estaba archivado cuando
    se desplegó una tabla nueva no la recibió (el arranque sólo recorre los
    activos): reactivado, cada pantalla que la tocaba —el catálogo con
    `supplier_asset_specs`— daba 500 hasta el próximo reinicio. `create_all`
    no toca lo que ya existe.

    Desde Alembic (auditoría P1-8) las tablas las pone `migraciones.preparar_base`:
    el mismo `create_all` de siempre, más el sello de la versión —una base nueva
    nace en la última— y las migraciones que le falten a una que ya existía.
    Si sale bien, el cliente deja de estar degradado (`marcar_degradado`) y
    queda anotado como preparado en este proceso (`_asegurar_preparado`).

    Usa `_motor` y `_sesion`, los que NO preparan: éste es quien prepara.
    """
    from app.auth import ensure_default_config
    from app.migraciones import preparar_base, url_de_motor

    preparar_base(url_de_motor(_motor(cliente)))
    sesion = _sesion(cliente)
    try:
        # `ensure_default_config` ya llama al arranque de las contraseñas.
        ensure_default_config(sesion)
    finally:
        sesion.close()
    with _candado:
        _preparados.add(cliente.slug)
    quitar_degradado(cliente.slug)


def crear_cliente(slug: str, nombre: str) -> Cliente:
    """Crea la base del supermercado nuevo y la deja lista para entrar.

    Arranca **vacía** a propósito. El arranque del sistema siembra los pasillos
    de GALERIAS cuando la base está en cero, y darle esos pasillos a otro
    supermercado sería peor que no darle nada: parece que el sistema ya sabe
    algo de su tienda cuando no sabe nada.
    """
    from app.models.models import ClienteRow

    slug = (slug or "").strip().lower()
    if not SLUG_VALIDO.match(slug):
        raise ErrorDeAlta(
            "El código del cliente va en minúsculas, sin espacios ni tildes, "
            "y arranca con una letra."
        )
    if buscar(slug) is not None:
        raise ErrorDeAlta(f"Ya hay un cliente con el código «{slug}».")

    db_name = nombre_de_base(slug)

    if not _es_sqlite():
        # CREATE DATABASE no corre adentro de una transacción, de ahí el
        # autocommit. Si el usuario de Postgres no tiene permiso para crear
        # bases, falla ACÁ —al dar de alta— y no al arrancar: el sistema sigue
        # andando para todos los demás.
        try:
            with motor_por_defecto.connect().execution_options(
                isolation_level="AUTOCOMMIT"
            ) as cx:
                cx.execute(text(f'CREATE DATABASE "{db_name}"'))
        except Exception as e:  # noqa: BLE001
            if "already exists" not in str(e).lower():
                raise ErrorDeAlta(
                    f"No se pudo crear la base del cliente: {e}. "
                    "Suele ser que el usuario de Postgres no tiene permiso para crear bases."
                ) from e

    cliente = Cliente(slug=slug, nombre=nombre.strip() or slug, db_name=db_name, activo=True)

    # Las tablas, la configuración y la contraseña inicial, adentro de la base
    # nueva. Es exactamente lo que hace el arranque, pero para un cliente.
    preparar_esquema(cliente)

    registro = sesion_registro()
    try:
        registro.add(ClienteRow(
            slug=cliente.slug, nombre=cliente.nombre,
            db_name=cliente.db_name, activo=True,
        ))
        registro.commit()
    finally:
        registro.close()

    log.warning("Cliente nuevo dado de alta: %s (base %s)", cliente.slug, cliente.db_name)
    return cliente


# ─── Borrar un cliente ────────────────────────────────────────────────────────

class ErrorDeBaja(Exception):
    pass


def soltar_motor(slug: str) -> None:
    """Cierra las conexiones de ese cliente y olvida su motor.

    Postgres no borra una base con alguien conectado, y el grupo de conexiones
    de este proceso deja algunas abiertas aunque nadie esté pidiendo nada.
    """
    with _candado:
        motor = _motores.pop(slug, None)
        _fabricas.pop(slug, None)
        _ultimo_uso.pop(slug, None)
    if motor is not None and motor is not motor_por_defecto:
        # Cierra las guardadas. La que un pedido tenga en la mano sigue
        # sirviendo y se cierra al devolverla (`_al_devolver`).
        motor.dispose()


def borrar_base(slug: str, db_name: str) -> None:
    """Borra la base de un supermercado. **No hay vuelta atrás.**

    Tres candados antes del paso irreversible, y ninguno confía en el llamador:

    · la base tiene que llamarse exactamente como la que `crear_cliente` le
      armó a ESE slug (`recabra_<slug>`) — una fila que apuntara a otra base,
      escrita a mano o corrida de lugar, no se lleva puesta una base ajena;
    · nunca la base por defecto: es la del cliente de siempre y también la del
      registro de todos los demás;
    · el slug pasa por `SLUG_VALIDO`, así que el nombre que va entre comillas
      en el `DROP` no puede traer nada más que minúsculas, dígitos y `_`.

    `WITH (FORCE)` (Postgres 13+) corta las conexiones que otro proceso tenga
    abiertas; en un Postgres más viejo se intenta sin él.
    """
    if not SLUG_VALIDO.match(slug or ""):
        raise ErrorDeBaja("El código del cliente no es válido.")
    if db_name != nombre_de_base(slug) or db_name == _db_por_defecto():
        raise ErrorDeBaja(
            "La base de este cliente no es una base propia: no se borra desde aquí."
        )

    soltar_motor(slug)
    olvidar_preparacion(slug)

    if _es_sqlite():
        ruta = url_para(db_name)[len("sqlite:///"):]
        if os.path.exists(ruta):
            os.remove(ruta)
        return

    # El texto del driver va al log y no a la respuesta: suele traer el nombre
    # del servidor y del usuario de Postgres.
    no_se_pudo = "No se pudo borrar la base del cliente. El detalle quedó en el log del servidor."
    with motor_por_defecto.connect().execution_options(isolation_level="AUTOCOMMIT") as cx:
        try:
            cx.execute(text(f'DROP DATABASE IF EXISTS "{db_name}" WITH (FORCE)'))
        except Exception as e:  # noqa: BLE001
            if "syntax" not in str(e).lower():
                log.exception("DROP DATABASE %s falló", db_name)
                raise ErrorDeBaja(no_se_pudo) from e
            try:
                cx.execute(text(f'DROP DATABASE IF EXISTS "{db_name}"'))
            except Exception as e2:  # noqa: BLE001
                log.exception("DROP DATABASE %s (sin FORCE) falló", db_name)
                raise ErrorDeBaja(no_se_pudo) from e2
    log.warning("Base del cliente %s borrada: %s", slug, db_name)


# ─── A qué base se conecta este pedido ────────────────────────────────────────

def _credencial(request: Request) -> str | None:
    """El token del pedido, venga por cabecera o por `?token=`.

    Por query también, porque la foto de montaje y la planometría se abren en un
    `<img>` o un `<iframe>`, que no mandan cabeceras.
    """
    cabecera = request.headers.get("authorization") or ""
    if cabecera.lower().startswith("bearer "):
        return cabecera[7:].strip() or None
    return (request.query_params.get("token") or "").strip() or None


# ─── El interruptor de estado de cuenta ───────────────────────────────────────

CUENTA_SOLO_LECTURA = "Cuenta en solo lectura por pago pendiente."
CUENTA_SUSPENDIDA = "La cuenta de este cliente está suspendida."

# La cabecera que le dice al navegador POR QUÉ es este 402.
#
# El corte del servidor ya funcionaba; lo que faltaba era que la pantalla se
# enterara. `aviso_cuenta` viaja UNA sola vez, en la respuesta del login, y se
# guarda en el store — así que una cuenta suspendida MIENTRAS alguien ya está
# adentro seguía viéndose entera: cada pedido daba 402, pero el interceptor de
# `api/client.ts` sólo miraba el 401, y la app quedaba dibujada con lo que ya
# tenía cargado. Reproducido por la pantalla real: barra de navegación
# completa, pestañas, botones — todo, con un chip de "Sin conexión" como único
# síntoma, que se lee como un problema de red y no como un corte de servicio.
#
# El estado va en una CABECERA y no adentro del `detail` porque el `detail` es
# el texto que la pantalla le muestra a la persona: meterle un código lo
# volvería un formato que alguien tiene que parsear, y todo lo que hoy lo
# muestra tal cual tendría que aprender a desarmarlo. La cabecera es el canal
# de la máquina; el `detail`, el de la persona. Los dos estados que cortan
# viajan distinto a propósito: `suspendido` reemplaza la app entera y
# `solo_lectura` sólo pone el banner, así que un 402 pelado no alcanza para
# saber cuál de los dos dibujar.
CABECERA_ESTADO_CUENTA = "X-Estado-Cuenta"

# Un pedido que sólo lee no mueve el negocio de nadie: en `solo_lectura` pasa.
_METODOS_DE_LECTURA = frozenset({"GET", "HEAD", "OPTIONS"})

# Spec, decisión 3: en `solo_lectura` el owner tiene que poder seguir entrando y
# administrando a su gente —justamente para poder pagar—, así que el login y la
# gestión de usuarios quedan exentos aunque muten.
_EXENTOS_EN_SOLO_LECTURA = ("/api/auth", "/api/usuarios")
_EXENTOS_POR_HABEAS_DATA = (
    "/api/clientes/mi-export",
    "/api/clientes/solicitar-supresion",
    "/api/auth/aceptar-politica",
    # Fase 7, Parte B: el reporte de transparencia es tan derecho del titular
    # como el export -- un cliente suspendido tiene que poder seguir auditando
    # qué le tomó la plataforma.
    "/api/clientes/mi-reporte-plataforma",
    # Auditoría pre-lanzamiento (P1-14, P0-2): «Descargar mis datos» de cada
    # persona y la aceptación de los términos.
    "/api/auth/mis-datos",
    "/api/auth/aceptar-terminos",
)

# Ponerse al día (C2, cobranza). Una cuenta en sólo lectura o suspendida tiene
# que poder ver QUÉ debe y cómo pagarlo, y su gente tiene que poder enterarse de
# que ya se pagó sin volver a entrar:
#   · `/api/clientes/mi-suscripcion` (y `/facturacion`): lo que debe, cómo
#     transferir y sus datos de facturación. Sólo la dueña: `require_owner`.
#   · `/api/auth/estado-cuenta`: el estado de cuenta en vivo, para cualquier
#     rol; el motivo, sólo para la dueña. Es lo que consultan `BloqueoCuenta` y
#     la franja cada pocos minutos.
# Nada de negocio: ni planos, ni contratos, ni proveedores.
_EXENTOS_PARA_PONERSE_AL_DIA = (
    "/api/clientes/mi-suscripcion",
    "/api/auth/estado-cuenta",
    # El chat de servicio al cliente (2026-11-25): en sólo lectura o
    # suspendida es justo cuando la dueña tiene que mandar el comprobante.
    # Sólo la dueña (`require_owner`) y sólo con el chat encendido.
    "/api/clientes/mi-chat",
)

# El panel del operador opera sobre el REGISTRO, no sobre datos de negocio de
# nadie. Si el estado lo cortara, un operador cuyo propio cliente quedó
# degradado no podría destrabar ninguna cuenta — incluida la suya.
_PREFIJO_PLATAFORMA = "/api/plataforma"


def _path_bajo(path: str, prefijos: tuple[str, ...]) -> bool:
    """¿`path` ES uno de esos prefijos, o cuelga de él, CON frontera de segmento?

    Un `startswith` suelto no distingue `/api/auth` de `/api/authorizaciones`:
    el router que alguien monte mañana con ese nombre heredaría la exención del
    interruptor de cobranza sin que nadie lo decida (hallazgos H-3 e
    ingresos-2). La comparación correcta es «igualdad o prefijo + barra», y
    vive en UN solo lugar para que no se pueda arreglar la mitad de las veces.
    """
    return any(path == p or path.startswith(p + "/") for p in prefijos)


def _es_path_de_plataforma(path: str) -> bool:
    """Con frontera de segmento (hallazgo H-3): ``startswith`` a secas también
    aceptaba ``/api/plataformazo`` — un router futuro con ese prefijo heredaría
    la resolución de consola sin que nadie lo decidiera."""
    return _path_bajo(path, (_PREFIJO_PLATAFORMA,))


def _aplicar_estado(cliente: Cliente, request: Request) -> Cliente:
    """El corte por estado de cuenta, en el ÚNICO lugar donde se aplica.

    Todo pedido que toca una base de cliente pasa por `cliente_del_pedido`, así
    que acá alcanza: ningún router repite el chequeo y por lo tanto ninguno
    puede olvidárselo.

    **El corte es al pedido HTTP, no a la sesión de base.** Es la diferencia que
    decide el caso raro: `expire_leases()` ESCRIBE adentro de
    `GET /api/spaces/map`. Si el bloqueo viviera en la sesión —una sesión de
    sólo lectura, digamos—, ese GET permitido se caería al intentar vencer un
    contrato. Bloqueando el pedido, un GET que pasó sigue pudiendo escribir todo
    lo que la mecánica interna necesite.

    Un estado desconocido (una fila escrita a mano fuera del PATCH, que valida
    contra `ESTADOS_CUENTA`) se deja pasar a propósito: el interruptor corta
    servicio, y ante una fila que no entiende prefiere no cortarle el suyo a un
    cliente que paga.
    """
    estado, _motivo = plataforma_estado.estado_de(cliente.slug)
    if estado in ("activo", "gracia"):
        return cliente

    path = request.url.path or ""
    if _es_path_de_plataforma(path):
        return cliente

    # Los DERECHOS DEL TITULAR (Ley 1581) no dependen del estado comercial:
    # exportar sus datos, solicitar la supresión y aceptar la política tienen
    # que funcionar aunque la cuenta esté suspendida — cortarlos convertiría
    # el interruptor de cobranza en un bloqueo de habeas data (hallazgo m-3
    # de la verificación de Fase 3). Son owner-only/authenticados por sus
    # propios routers; acá solo se los exime del 402.
    if _path_bajo(path, _EXENTOS_POR_HABEAS_DATA):
        return cliente

    # Saber qué se debe y enterarse de que ya se pagó tampoco: cortarlo dejaría
    # a la dueña sin forma de ponerse al día (C2). Con frontera de segmento,
    # como todas: `/api/clientes/mi-suscripcionX` no se cuela.
    if _path_bajo(path, _EXENTOS_PARA_PONERSE_AL_DIA):
        return cliente

    if estado == "solo_lectura":
        if (request.method or "").upper() in _METODOS_DE_LECTURA:
            return cliente
        if _path_bajo(path, _EXENTOS_EN_SOLO_LECTURA):
            return cliente
        raise HTTPException(
            status_code=402,
            detail=CUENTA_SOLO_LECTURA,
            headers={CABECERA_ESTADO_CUENTA: "solo_lectura"},
        )

    if estado == "suspendido":
        # Todo método, GET incluido. Los datos no se borran; se dejan de servir.
        raise HTTPException(
            status_code=402,
            detail=CUENTA_SUSPENDIDA,
            headers={CABECERA_ESTADO_CUENTA: "suspendido"},
        )

    return cliente


def _cliente_de_la_consola(request: Request) -> Cliente:
    """El "cliente" sintético del token de plataforma. **No es un supermercado.**

    Un operador que entra sin membresías se lleva un token con
    ``cliente == "plataforma"`` (Fase 4). Ese slug no tiene fila en
    ``clientes`` y no puede tenerla —está reservado en el alta—, así que
    `buscar` daría `None` y el token moriría en el primer pedido. Acá se le
    devuelve un cliente armado a mano que apunta a la BASE POR DEFECTO, que es
    la del registro: es la única base que ese token necesita, porque
    ``require_auth`` la usa para comprobar la época y porque los endpoints de
    ``/api/plataforma`` leen el registro.

    **Y sólo resuelve adentro de ``/api/plataforma``.** En cualquier otro path
    esto contesta 401 -- el mismo 401 que un token que nombra un cliente que no
    existe, que es exactamente lo que este token es para el resto del sistema.
    Así el token de la consola no puede abrir la base de negocio de nadie POR
    CONSTRUCCIÓN, y no por acordarse de poner un guard en cada router: aunque
    mañana alguien monte un endpoint nuevo sin pensar en esto, el pedido no
    llega a tener sesión de base.

    Ojo con lo que NO hace: no pasa por `_aplicar_estado`. Daría el mismo
    resultado —`plataforma` no tiene fila de estado, y además `/api/plataforma`
    está exento del interruptor— pero preguntarlo sugeriría que este slug es
    una cuenta que se puede cortar, y no lo es.
    """
    if not _es_path_de_plataforma(request.url.path or ""):
        raise HTTPException(status_code=401, detail="Token inválido o expirado")
    return Cliente(
        slug=plataforma_estado.SLUG_PLATAFORMA,
        nombre=plataforma_estado.NOMBRE_PLATAFORMA,
        db_name=_db_por_defecto(),
        activo=True,
    )


def cliente_del_pedido(request: Request) -> Cliente:
    """Qué supermercado está pidiendo. **Nunca se deduce de la contraseña.**

    Sale del token, que está firmado, o del único cliente que haya. Un
    parámetro suelto en la URL no sirve: el navegador lo elige, y con eso
    cualquiera se pararía adelante de la base de otro.

    Los DOS caminos que devuelven un cliente pasan por `_aplicar_estado`: el del
    token y el del cliente único. Con uno solo alcanzaría para que una
    instalación de un cliente se saltee el interruptor entero.
    """
    from app.auth import cliente_del_token, token_verifica

    raw = _credencial(request)
    if raw:
        slug = cliente_del_token(raw)
        if slug:
            if slug == plataforma_estado.SLUG_PLATAFORMA:
                return _cliente_de_la_consola(request)
            cliente = buscar(slug)
            if cliente is None:
                # El token está bien firmado pero nombra un cliente que ya no
                # existe o quedó inactivo. Se cierra, no se cae a otro.
                raise HTTPException(status_code=401, detail="Token inválido o expirado")
            return _aplicar_estado(cliente, request)

        # Token viejo, de antes de que hubiera más de un cliente.

    solo = unico()
    if solo is not None:
        # Tres situaciones distintas, y el estado de cuenta sólo se aplica en
        # una (hallazgos R-1 e ingresos-1). Con UN solo cliente en la
        # instalación el 402 es un oráculo: contestarlo antes de que nadie
        # valide la credencial le cuenta a cualquiera si ese supermercado dejó
        # de pagar, que es justo lo que la pantalla de ingreso se cuidó de no
        # construir.
        #
        # 1. SIN credencial: no se aplica nada. `require_auth` contesta su 401
        #    de siempre.
        # 2. Credencial BASURA (texto que no firmamos nosotros, o vencido):
        #    tampoco. Para el sistema es tan anónimo como el caso 1 — sólo que
        #    escribió algo en el header. Mismo 401.
        # 3. Token NUESTRO, válido, pero sin claim `cliente` (emitido antes del
        #    multi-tenant): ahí sí. Es un usuario legítimo de este único
        #    cliente y le corresponde el 402 si la cuenta está degradada.
        if raw is not None and token_verifica(raw):
            return _aplicar_estado(solo, request)
        return solo
    # Con dos o más clientes, una credencial que no dice de quién es no abre
    # ninguna base. Es a propósito (ver `unico`): se cierra, no se adivina.
    raise HTTPException(status_code=401, detail="No autenticado")


def sesion_para_pedido(request: Request) -> Session:
    """La sesión del supermercado que pide, con su base ya preparada. Si no se
    pudo preparar (`marcar_degradado`), `sesion_de` contesta 503 y no 500: no
    es un error del pedido, y se puede reintentar."""
    cliente = cliente_del_pedido(request)
    with _candado:
        _tocados.add(cliente.slug)
    return sesion_de(cliente)


def reintentar_degradados() -> list[str]:
    """Vuelve a preparar la base de cada cliente degradado. Devuelve los que se
    recuperaron. Lo llama el ciclo de mantenimiento."""
    recuperados = []
    for slug in list(degradados()):
        cliente = buscar(slug)
        if cliente is None:
            quitar_degradado(slug)  # archivado o borrado mientras tanto
            continue
        try:
            preparar_esquema(cliente)
        except Exception as e:  # noqa: BLE001
            log.warning("La base del cliente %s sigue sin poder prepararse", slug, exc_info=True)
            marcar_degradado(slug, f"{type(e).__name__}: {e}")  # corre de nuevo el reloj del reintento
            continue
        recuperados.append(slug)
    return recuperados
