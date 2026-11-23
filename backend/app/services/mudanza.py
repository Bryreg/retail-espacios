"""Mudar al cliente de la base principal a una base propia (auditoría P2-4).

**El problema.** El primer supermercado —Galerías— vive en la base de
`DATABASE_URL`, que es también la del REGISTRO de toda la plataforma (la lista
de supermercados, las cuentas de las personas, los planes, la cobranza). Los que
se fundaron después nacieron cada uno en su base (`recabra_<slug>`). Mientras
Galerías comparta base con el registro, restaurar una copia de seguridad de uno
pisa al otro, y lo que los separa adentro de esa base son listas escritas a mano
(`traspaso.TABLAS_DEL_CLIENTE`).

**Qué hace `mudar_a_base_propia`.** Copia las tablas de negocio de ese cliente
—con sus `id`, sus archivos y su configuración— a una base nueva
`recabra_<slug>` y recién entonces apunta su fila de `clientes` a ella. Desde
ese pedido es un cliente como los demás. El criterio de la auditoría queda
cumplido: `_db_por_defecto()` no coincide con el `db_name` de ningún cliente.

**Qué NO cambia.** El código del cliente, su nombre, sus personas, sus
invitaciones, su estado de cuenta, su suscripción, su bitácora de plataforma:
todo eso cuelga del slug en el registro y el slug es el mismo. Tampoco cambia
el contenido —es una copia fiel—, así que NO se sube la época de las sesiones
ni la generación del caché de planos (lo que sí hace el traspaso inverso,
`traspaso.traspasar_al_principal`, que reemplaza datos): quien estaba adentro
vuelve a entrar con su cuenta y encuentra lo mismo. Y sigue siendo «el de
siempre» (`clientes.es_el_de_siempre`): eso ya no se decide sólo por la base.

**Todo o nada, en este orden.**

1. Se archiva el cliente, en su propio commit: nadie entra ni escribe mientras
   se copia. Se espera un momento a los pedidos que ya estaban en vuelo.
2. Se crea la base nueva con el esquema de hoy y se copia, en UNA transacción
   sobre el destino. La base principal sólo se lee.
3. Se comprueba: cada tabla tiene en el destino las mismas filas que en el
   origen, contadas otra vez DESPUÉS de copiar (si alguien escribió en el
   medio, las cuentas no dan y no se sigue).
4. Recién ahí, un solo cambio en el registro: `db_name` y `activo`.

Si algo falla antes del paso 4 no cambió nada: se borra la base nueva y el
cliente vuelve a quedar activo en la principal.

**El respaldo.** Las tablas de negocio de la base principal NO se tocan: quedan
como estaban el día de la mudanza, congeladas. Son el respaldo (y ahí sigue la
configuración que usa la consola para sus sesiones). Vaciarlas es un paso
aparte, que no está programado: se hace cuando se confirme que todo quedó bien.
Mientras tanto ocupan lugar, así que antes de empezar se comprueba que la copia
entra en la cuota de la instancia (`services/tamano_de_base.py`).

**Con un solo proceso y fuera de un despliegue.** El cambio de base se entera
este proceso (suelta el motor y las cachés). Durante un despliegue hay dos
instancias a la vez y la otra seguiría unos segundos con la base de antes.
"""
from __future__ import annotations

import logging
import os
import time

from sqlalchemy import create_engine, func, select, text

from app.database import Base, engine as motor_por_defecto

log = logging.getLogger("recabra.mudanza")

#: Cuánto de la cuota puede quedar ocupado después de copiar. Con menos margen
#: la mudanza no empieza: quedarse sin disco a mitad de la copia frena a todos.
TOPE_DE_USO = 0.9


class ErrorDeMudanza(Exception):
    pass


def _espera_por_defecto() -> float:
    """`MUDANZA_ESPERA_S` (3): lo que se espera, con el cliente ya archivado,
    a que terminen los pedidos que estaban en vuelo."""
    try:
        return max(0.0, float((os.getenv("MUDANZA_ESPERA_S") or "3").strip()))
    except ValueError:
        return 3.0


def _contar(cx, tablas) -> dict[str, tuple]:
    """Por tabla: cuántas filas y, donde la clave es un entero, su suma y su
    máximo. Con eso, dos tablas con las mismas filas dan lo mismo y una fila de
    más, de menos o con otro `id` no."""
    from sqlalchemy import Integer

    fuera = {}
    for t in tablas:
        pk = list(t.primary_key.columns)
        if len(pk) == 1 and isinstance(pk[0].type, Integer):
            fila = cx.execute(select(func.count(), func.coalesce(func.sum(pk[0]), 0), func.coalesce(func.max(pk[0]), 0)).select_from(t)).one()
            fuera[t.name] = (int(fila[0]), int(fila[1]), int(fila[2]))
        else:
            fuera[t.name] = (int(cx.execute(select(func.count()).select_from(t)).scalar() or 0),)
    return fuera


#: Lo primero que se escribe en la base nueva y lo último que se va (la copia
#: de `app_config` lo reemplaza en la misma transacción). Mientras esté, esa
#: base es de un intento que no terminó.
MARCA_EN_CURSO = "mudanza_en_curso"


def _base_existe(db_name: str) -> bool:
    from app.clientes import _es_sqlite, url_para

    if _es_sqlite():
        return os.path.exists(url_para(db_name)[len("sqlite:///"):])
    with motor_por_defecto.connect() as cx:
        return bool(cx.execute(text("SELECT 1 FROM pg_database WHERE datname = :n"), {"n": db_name}).scalar())


def _es_un_resto(db_name: str) -> bool:
    """¿Esa base, que ninguna fila de `clientes` usa, es de un intento de
    mudanza que no terminó? Sólo entonces se descarta sola. Lo es si lleva la
    marca o si no tiene nada adentro. Una base con datos y SIN la marca es una
    mudanza que terminó y que alguien desenganchó a mano: ésa no se borra
    nunca desde acá (tendría lo trabajado después de mudar)."""
    from sqlalchemy import inspect

    from app.clientes import url_para

    url = url_para(db_name)
    motor = create_engine(url, **({"connect_args": {"check_same_thread": False}} if url.startswith("sqlite") else {}))
    try:
        tablas = set(inspect(motor).get_table_names())
        with motor.connect() as cx:
            if "app_config" in tablas and cx.execute(
                text("SELECT 1 FROM app_config WHERE key = :k"), {"k": MARCA_EN_CURSO}
            ).scalar():
                return True
            for tabla in ("spaces", "suppliers", "space_leases", "layout_snapshots", "audit_log"):
                if tabla in tablas and cx.execute(text(f"SELECT 1 FROM {tabla} LIMIT 1")).scalar():
                    return False
        return True
    finally:
        motor.dispose()


def _hay_lugar() -> tuple[bool, dict]:
    """¿La copia entra en la cuota? Sólo en Postgres, donde todas las bases
    comparten el disco de la instancia. Lo que ocupa la base principal es el
    techo de lo que va a ocupar la copia (ahí están además las del registro)."""
    if motor_por_defecto.dialect.name != "postgresql":
        return True, {}
    from app.services import tamano_de_base

    medido = tamano_de_base.medir(motor_por_defecto)
    with motor_por_defecto.connect() as cx:
        principal = int(cx.execute(text("SELECT pg_database_size(current_database())")).scalar() or 0)
    cuota = medido["cuota_mb"] * 1024 * 1024
    dato = {
        "ocupado_mb": medido["mb"], "cuota_mb": medido["cuota_mb"],
        "principal_mb": round(principal / (1024 * 1024), 1),
    }
    return (medido["bytes"] + principal) <= cuota * TOPE_DE_USO, dato


def _crear_base(db_name: str) -> None:
    from app.clientes import _es_sqlite

    if _es_sqlite():
        return
    with motor_por_defecto.connect().execution_options(isolation_level="AUTOCOMMIT") as cx:
        cx.execute(text(f'CREATE DATABASE "{db_name}"'))


def _borrar_base_nueva(db_name: str) -> None:
    """Borra la base de destino de un intento que no terminó. Sólo se llama con
    un nombre que NINGUNA fila de `clientes` usa (lo comprueba quien llama) y
    que no es la base principal."""
    from app.clientes import _db_por_defecto, _es_sqlite, url_para

    if not db_name or db_name == _db_por_defecto():
        return
    if _es_sqlite():
        ruta = url_para(db_name)[len("sqlite:///"):]
        for resto in (ruta, ruta + "-wal", ruta + "-shm"):
            if os.path.exists(resto):
                os.remove(resto)
        return
    with motor_por_defecto.connect().execution_options(isolation_level="AUTOCOMMIT") as cx:
        try:
            cx.execute(text(f'DROP DATABASE IF EXISTS "{db_name}" WITH (FORCE)'))
        except Exception as e:  # noqa: BLE001
            if "syntax" not in str(e).lower():
                raise
            cx.execute(text(f'DROP DATABASE IF EXISTS "{db_name}"'))


def estado() -> dict:
    """Para la consola: si hay un cliente viviendo en la base principal (y por
    lo tanto algo que mudar) y cuánto ocupa."""
    from app.clientes import sesion_registro, vive_en_la_base_principal
    from app.models.models import ClienteRow

    reg = sesion_registro()
    try:
        en_principal = [f.slug for f in reg.query(ClienteRow).all() if vive_en_la_base_principal(f)]
    finally:
        reg.close()
    hay_lugar, medidas = _hay_lugar()
    return {"en_la_base_principal": en_principal, "hay_lugar": hay_lugar, **medidas}


def mudar_a_base_propia(slug: str, espera_s: float | None = None) -> dict:
    """Muda al cliente `slug`, que vive en la base principal, a `recabra_<slug>`.
    Ver el docstring del módulo. Devuelve ``{"slug", "base", "filas"}``."""
    from app.auth import invalidar_cache_membresia
    from app.clientes import (
        SLUG_POR_DEFECTO, SLUG_VALIDO, Cliente, nombre_de_base, olvidar_cache_de_clientes,
        olvidar_preparacion, preparar_esquema, sesion_registro, soltar_motor, url_para,
        vive_en_la_base_principal,
    )
    from app.migraciones import preparar_base
    from app.models.identidad import Membresia
    from app.models.models import ClienteRow
    from app.services.traspaso import (
        _copiar, _faltan_columnas, _reiniciar_secuencias, _tablas_del_cliente, tablas_sin_clasificar,
    )

    sin_clasificar = tablas_sin_clasificar()
    if sin_clasificar:
        raise ErrorDeMudanza(
            "Hay tablas que nadie clasificó como de negocio o de registro "
            f"({', '.join(sorted(sin_clasificar))}): la mudanza no corre hasta que se clasifiquen."
        )

    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        fila = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if fila is None:
            raise LookupError("No hay un cliente con ese código.")
        if not vive_en_la_base_principal(fila):
            raise ErrorDeMudanza("Ese cliente ya tiene su base propia: no hay nada que mudar.")
        if not SLUG_VALIDO.match(fila.slug):
            raise ErrorDeMudanza("El código de ese cliente no sirve para nombrar una base.")
        if fila.slug != SLUG_POR_DEFECTO:
            # Después de la mudanza, «el de siempre» se reconoce por su código
            # (`clientes.es_el_de_siempre`). Si no coincide, perdería lo que
            # tiene por serlo sin que nadie lo haya decidido.
            raise ErrorDeMudanza(
                f"El cliente de la base principal se llama «{fila.slug}» y el código de siempre "
                f"configurado es «{SLUG_POR_DEFECTO}» (CLIENTE_POR_DEFECTO): tienen que coincidir "
                "antes de mudarlo."
            )
        if not fila.activo:
            raise ErrorDeMudanza("Ese cliente está archivado: reactívalo antes de mudarlo.")
        destino = nombre_de_base(fila.slug)
        if reg.query(ClienteRow).filter(ClienteRow.db_name == destino).count():
            raise ErrorDeMudanza(f"Ya hay un cliente usando la base «{destino}».")
        nombre = fila.nombre
        miembros = [m.usuario_id for m in reg.query(Membresia).filter(Membresia.cliente_slug == slug).all()]
    finally:
        reg.close()

    hay_lugar, medidas = _hay_lugar()
    if not hay_lugar:
        raise ErrorDeMudanza(
            f"No hay lugar para la copia: la instancia ocupa {medidas['ocupado_mb']} MB de "
            f"{medidas['cuota_mb']} MB y la base principal pesa {medidas['principal_mb']} MB. "
            "Hay que ampliar el disco de Postgres (y CUOTA_BASE_MB) antes de mudar."
        )

    # Lo que haya quedado de un intento anterior que no terminó: ninguna fila
    # de `clientes` usa ese nombre (se comprobó arriba). Pero sólo se descarta
    # si de verdad es un resto: una base con datos y sin la marca no se toca.
    if _base_existe(destino):
        if not _es_un_resto(destino):
            raise ErrorDeMudanza(
                f"Ya existe una base «{destino}» con datos, que no es de un intento a medias y que ningún "
                "cliente usa. No se borra sola: hay que mirar qué tiene antes de mudar."
            )
        _borrar_base_nueva(destino)

    def _activo(valor: bool) -> None:
        r = sesion_registro()
        try:
            f = r.query(ClienteRow).filter(ClienteRow.slug == slug).first()
            if f is not None:
                f.activo = valor
                r.commit()
        finally:
            r.close()
        for usuario_id in miembros:
            invalidar_cache_membresia(usuario_id, slug)

    # 1 · Nadie entra ni escribe mientras se copia.
    _activo(False)
    motor_destino = None
    try:
        time.sleep(_espera_por_defecto() if espera_s is None else max(0.0, espera_s))

        # 2 · La base nueva, con el esquema de hoy (tablas + sello de migraciones).
        _crear_base(destino)
        url_destino = url_para(destino)
        preparar_base(url_destino)
        motor_destino = create_engine(
            url_destino,
            **({"connect_args": {"check_same_thread": False}} if url_destino.startswith("sqlite") else {}),
        )
        with motor_destino.begin() as cx:
            cx.execute(text("INSERT INTO app_config (key, value) VALUES (:k, :v)"), {"k": MARCA_EN_CURSO, "v": "1"})
        tablas = _tablas_del_cliente()
        faltan = _faltan_columnas(motor_por_defecto, tablas) + _faltan_columnas(motor_destino, tablas)
        if faltan:
            raise ErrorDeMudanza(
                "Las dos bases no tienen las mismas columnas (" + ", ".join(sorted(set(faltan)))
                + "): copiar perdería datos, así que no se copia nada."
            )

        copiadas: dict[str, int] = {}
        with motor_por_defecto.connect() as origen, motor_destino.begin() as cx:
            for tabla in reversed(tablas):
                cx.execute(tabla.delete())  # nace vacía; acá se va también la marca de «en curso»
            for tabla in tablas:
                copiadas[tabla.name] = _copiar(origen, cx, tabla)
            _reiniciar_secuencias(cx, tablas)
            # 3 · La comprobación, con el origen contado OTRA vez.
            en_origen = _contar(origen, tablas)
            en_destino = _contar(cx, tablas)
            distintas = sorted(
                t for t in en_origen if en_origen[t] != en_destino[t] or en_origen[t][0] != copiadas[t]
            )
            if distintas:
                raise ErrorDeMudanza(
                    "La copia no coincide con el origen en " + ", ".join(distintas)
                    + ": alguien escribió mientras se copiaba. No se cambió nada; se puede intentar de nuevo."
                )
        motor_destino.dispose()
        motor_destino = None

        # 4 · El único cambio del registro. Por el ORM: es el que vacía las
        # cachés de `buscar` al confirmar.
        reg = sesion_registro()
        try:
            fila = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
            fila.db_name = destino
            fila.activo = True
            reg.commit()
        finally:
            reg.close()
    except Exception:
        if motor_destino is not None:
            motor_destino.dispose()
        try:
            _borrar_base_nueva(destino)
        except Exception:  # noqa: BLE001 — la base a medias no es de nadie: la limpia el próximo intento
            log.exception("No se pudo borrar la base a medio mudar %s", destino)
        _activo(True)
        raise

    # Este proceso tenía a ese slug atado al motor de la base principal.
    soltar_motor(slug)
    olvidar_preparacion(slug)
    olvidar_cache_de_clientes()
    for usuario_id in miembros:
        invalidar_cache_membresia(usuario_id, slug)
    try:
        preparar_esquema(Cliente(slug=slug, nombre=nombre, db_name=destino, activo=True))
    except Exception:  # noqa: BLE001 — se prepara sola en su primer pedido
        log.exception("La base nueva de %s quedó mudada pero no se pudo preparar ahora", slug)

    log.warning("Mudanza: %s pasó de la base principal a %s. Filas: %s", slug, destino, copiadas)
    return {"slug": slug, "base": destino, "filas": copiadas, **medidas}
