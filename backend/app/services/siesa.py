"""El conector Siesa (decisión del dueño, 2026-11-30): RECABRA LEE de Siesa Hub.

Siesa no llama sola a otras APIs. Entonces el dueño del supermercado escribe
sus credenciales de Siesa Hub en Ajustes › Cuenta › Integraciones y RECABRA lee
de ahí los productos y las ventas y los deja en las MISMAS tablas de la API de
integración (``productos_del_erp``, ``ventas_del_erp``, con ``origen="siesa"``):
el buscador de productos del planograma y el corte propuesto los usan como ya
lo hacían. **Fase 1: sólo lectura.** Registrar cobros en Siesa no existe.

── El interruptor ─────────────────────────────────────────────────────────────

``CONECTOR_SIESA`` en ``1``, ``true``, ``si``, ``sí`` u ``on``, y además la
integración encendida (``INTEGRACION_ERP``: el conector vive detrás de ella y es
del plan pago, como ella). Apagado, sus rutas contestan 404, la vuelta de
mantenimiento no lee nada y la pantalla queda como antes, aunque haya una
conexión guardada.

── Un solo camino por supermercado ────────────────────────────────────────────

Siesa u «otro sistema por API», no los dos: con Siesa conectado no se generan
llaves y la API no acepta productos ni ventas; con llaves vivas, conectar Siesa
pide revocarlas expresamente (``revocar_llaves``). Lo que llegó por el otro
camino NO se borra: queda con su ``origen`` y no se mezcla (el corte de Siesa
sólo suma ``origen="siesa"``; el de la API, sólo lo que llegó por la API).

── Las credenciales ───────────────────────────────────────────────────────────

Id de la compañía (el NIT: va en claro y se muestra entero), client_id,
ConniKey y ConniToken: estas tres van CIFRADAS con Fernet usando
``LLAVE_DE_CREDENCIALES`` (sin esa variable, conectar se rechaza: nunca se
guardan en claro). Viven en el REGISTRO (``conexiones_siesa``: ver
``models/siesa.py`` por qué) y al navegador sólo vuelven los últimos 4
caracteres. No van a logs, bitácoras, respaldos ni mensajes de error: los
errores se traducen a palabras de persona y el detalle técnico que va al log
del servidor no las lleva (y ``observabilidad._limpiar`` tapa cualquier
credencial viva que se cuele en un evento de Sentry).

── Sólo GET ───────────────────────────────────────────────────────────────────

Una sola ruta de Siesa: ``/siesahub/siesa/estandar/consulta/v3`` (lectura). No
existe código que llame al «conector» de Siesa (escritura); una prueba lo vigila.

── Nunca ventas de otro proveedor ─────────────────────────────────────────────

Un producto cuenta para un proveedor sólo si es de UNO solo: su proveedor
habitual en Siesa (``f200_nit_prov`` de ``API_v2_Items``) y sin compras a otro
en los últimos 12 meses (``enterprise_c_acum_compras_v1``). Si no, es un
**producto compartido**: queda fuera de todo contrato por % hasta que una
persona decida «cuenta para <proveedor>» o «no cuenta». Si la consulta de
compras no se pudo leer completa, el corte NO se propone.
"""
from __future__ import annotations

import base64
import json
import logging
import os
import socket
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta, timezone
from typing import Any, Iterable, Optional

log = logging.getLogger("recabra.siesa")

VALORES_ENCENDIDO = frozenset({"1", "true", "si", "sí", "on"})

#: La dirección de Siesa Hub por ambiente: del SERVIDOR, nunca del usuario.
URL_PRUEBAS_POR_DEFECTO = "https://apiqa.siesacloud.com"
#: La única ruta de Siesa que existe en RECABRA: la de LECTURA.
RUTA_CONSULTA = "/siesahub/siesa/estandar/consulta/v3"
AMBIENTES = ("pruebas", "produccion")
TAM_PAGINA = 100

#: Las consultas que lee RECABRA, con el nombre que se le dice a una persona.
CONSULTAS = {
    "centros": ("API_v2_CentrosOperacion", "la consulta de centros de operación"),
    "terceros": ("API_v2_Terceros", "la consulta de terceros (proveedores)"),
    "items": ("API_v2_Items", "la consulta de productos"),
    "extensiones": ("enterprise_mc_items_extensiones_v1", "la consulta de extensiones de productos"),
    "compras": ("enterprise_c_acum_compras_v1", "la consulta de compras"),
    "ventas": ("enterprise_vts_acum_ventas_fecha_v1", "la consulta de ventas"),
}
#: El orden de una lectura (y de «Probar la conexión»).
ORDEN = ("centros", "terceros", "items", "extensiones", "compras", "ventas")

#: Topes de una vuelta, para no trabar el mantenimiento: lo que no alcanza se
#: reanuda en la siguiente (o con «Leer ahora»).
SEGUNDOS_POR_VUELTA = 240
PAGINAS_POR_VUELTA = 600
SEGUNDOS_POR_PEDIDO = 40
#: Los días del final que se vuelven a leer cada noche por si Siesa corrige.
DIAS_DE_REPASO = 3
#: La primera vez no se leen años: a lo sumo esto hacia atrás.
DIAS_MAXIMOS_HACIA_ATRAS = 366
#: Un tramo de ventas por tarea (la unidad que se reanuda).
DIAS_POR_TRAMO = 31
#: «Comprado a otro proveedor» mira este tanto hacia atrás.
DIAS_DE_COMPRAS = 365

TOPE_RESPUESTA = 20 * 1024 * 1024

MESES_LARGOS = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre",
                "octubre", "noviembre", "diciembre")


# ─── El interruptor y las variables ──────────────────────────────────────────

def encendido() -> bool:
    from app.services import integracion_erp

    propio = (os.getenv("CONECTOR_SIESA") or "").strip().lower() in VALORES_ENCENDIDO
    return propio and integracion_erp.encendido()


def _direccion_segura(url: str) -> str | None:
    """Las credenciales sólo viajan por ``https``. La única excepción es la
    propia máquina (``http://127.0.0.1``…), que es como corren las pruebas. Una
    dirección mal cargada en el servidor cuenta como «no hay»: no se le manda
    nada."""
    url = (url or "").strip().rstrip("/")
    if not url:
        return None
    try:
        partes = urllib.parse.urlsplit(url)
    except ValueError:
        return None
    if not partes.hostname or partes.username or partes.password:
        return None
    if partes.scheme == "https":
        return url
    if partes.scheme == "http" and partes.hostname in ("127.0.0.1", "localhost", "::1"):
        return url
    return None


def url_de(ambiente: str) -> str | None:
    """La dirección base de Siesa Hub para ese ambiente, o ``None`` si el
    servidor no la tiene (producción, mientras no se cargue) o no es segura."""
    if ambiente == "pruebas":
        return _direccion_segura(os.getenv("SIESA_URL_PRUEBAS") or URL_PRUEBAS_POR_DEFECTO)
    if ambiente == "produccion":
        return _direccion_segura(os.getenv("SIESA_URL_PRODUCCION") or "")
    return None


# ─── El cifrado ──────────────────────────────────────────────────────────────

class SinLlaveDeCredenciales(Exception):
    pass


class CredencialesIlegibles(Exception):
    pass


def _fernet():
    """El cifrador de ``LLAVE_DE_CREDENCIALES``: una llave Fernet tal cual o,
    si no lo es, cualquier texto de 32 caracteres o más (se deriva con HKDF).
    Sin la variable (o muy corta), ``None``: no se guarda nada."""
    from cryptography.fernet import Fernet
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.kdf.hkdf import HKDF

    crudo = (os.getenv("LLAVE_DE_CREDENCIALES") or "").strip()
    if not crudo:
        return None
    try:
        return Fernet(crudo.encode())
    except (ValueError, TypeError):
        pass
    if len(crudo) < 32:
        return None
    derivada = HKDF(algorithm=hashes.SHA256(), length=32, salt=None,
                    info=b"recabra:credenciales-de-siesa").derive(crudo.encode())
    return Fernet(base64.urlsafe_b64encode(derivada))


def llave_lista() -> bool:
    return _fernet() is not None


def cifrar(datos: dict) -> str:
    f = _fernet()
    if f is None:
        raise SinLlaveDeCredenciales()
    return f.encrypt(json.dumps(datos).encode()).decode()


def descifrar(texto: str) -> dict:
    from cryptography.fernet import InvalidToken

    f = _fernet()
    if f is None:
        raise CredencialesIlegibles()
    try:
        return json.loads(f.decrypt(texto.encode()).decode())
    except (InvalidToken, ValueError):
        raise CredencialesIlegibles() from None


# Las credenciales que este proceso tiene descifradas AHORA, para que el filtro
# de Sentry (`observabilidad._limpiar`) las tape si alguna se cuela en un evento.
_vivas: dict[int, tuple[str, ...]] = {}
_vivas_candado = threading.Lock()


def tapar(texto: str) -> str:
    """El texto con toda credencial viva reemplazada por «[credencial]»."""
    with _vivas_candado:
        valores = [v for tupla in _vivas.values() for v in tupla if v and len(v) >= 4]
    for v in valores:
        if v in texto:
            texto = texto.replace(v, "[credencial]")
    return texto


class Secreto:
    """Un valor secreto que no se deja ver en un ``repr`` (ni en un log, ni en
    las variables de un error)."""

    __slots__ = ("_v",)

    def __init__(self, valor: str):
        self._v = valor

    def __repr__(self) -> str:
        return "Secreto(••••)"

    __str__ = __repr__

    def valor(self) -> str:
        return self._v


def pista(valor: str) -> str:
    return (valor or "")[-4:]


# ─── Los errores, con palabras de persona ────────────────────────────────────

class ErrorDeSiesa(Exception):
    """Un error al leer de Siesa. ``tipo`` dice qué pasó; ``consulta``, cuál
    (la clave de ``CONSULTAS``). El texto para la persona lo arma
    ``para_persona``; el detalle técnico (``tecnico``) va SÓLO al log del
    servidor y nunca lleva credenciales."""

    def __init__(self, tipo: str, consulta: str | None = None, http: int | None = None, tecnico: str = ""):
        super().__init__(tipo)
        self.tipo = tipo
        self.consulta = consulta
        self.http = http
        # Va al log: si Siesa repitiera una credencial en su respuesta, se tapa.
        self.tecnico = tapar(tecnico)

    def para_persona(self, ambiente: str | None = None) -> dict:
        return explicar(self.tipo, self.consulta, ambiente)


def _nombre_de(consulta: str | None) -> tuple[str, str]:
    if consulta in CONSULTAS:
        return CONSULTAS[consulta]
    return ("", "una consulta")


def explicar(tipo: str, consulta: str | None = None, ambiente: str | None = None) -> dict:
    codigo, nombre = _nombre_de(consulta)
    amb = "de producción" if ambiente == "produccion" else "de pruebas"
    if tipo == "base":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": "Siesa no pudo abrir su base de datos.",
                "detalle": "Las credenciales llegaron bien, pero Siesa no logró entrar a la base de datos de tu empresa.",
                "que_hacer": "No es de tus credenciales. Suele ser un mantenimiento de Siesa: prueba en un rato. Si "
                             "sigue igual, escríbele a tu asesor de Siesa: «la conexión de Siesa Hub con la base de "
                             f"datos del ambiente {amb} está fallando»."}
    if tipo == "permiso":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": f"El usuario de Siesa no tiene permiso para {nombre}.",
                "detalle": "Siesa contestó «No autorizado» sólo para esa consulta: las demás sí se leyeron.",
                "que_hacer": "En Siesa Hub › Administración › Permisos servicios, dale a ese usuario permiso a "
                             f"{codigo} y vuelve a probar."}
    if tipo == "credenciales":
        return {"tipo": tipo, "consulta": None,
                "titulo": "Siesa no aceptó las credenciales.",
                "detalle": "Siesa contestó «No autorizado» a todas las consultas.",
                "que_hacer": "Revisa el Id de la compañía, el client_id, la ConniKey y la ConniToken (que no sobren "
                             "espacios) y el ambiente. Si están bien, revisa en Siesa Hub › Administración › Permisos "
                             "servicios que el usuario tenga permiso a las consultas de la lista."}
    if tipo == "inhabilitada":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": f"Siesa dice que {nombre} no existe o está inhabilitada.",
                "detalle": f"La consulta {codigo} no está disponible para tu compañía en Siesa Hub.",
                "que_hacer": "Pídele a tu asesor de Siesa que la habilite y vuelve a probar."}
    if tipo == "filtros":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": f"Siesa no entendió el pedido de {nombre}.",
                "detalle": "Siesa contestó que revisemos los filtros del pedido.",
                "que_hacer": "No es de tus credenciales: escríbele a RECABRA por el chat de ayuda."}
    if tipo == "tiempo":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": "Siesa no contestó a tiempo.",
                "detalle": "RECABRA esperó y Siesa no respondió.",
                "que_hacer": "Prueba en un rato. Si sigue igual, escríbele a tu asesor de Siesa."}
    if tipo == "red":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": "No se pudo llegar a Siesa.",
                "detalle": "La dirección de Siesa Hub no contestó.",
                "que_hacer": "Prueba en un rato. Si sigue igual, escríbele a RECABRA por el chat de ayuda."}
    if tipo == "sin_produccion":
        return {"tipo": tipo, "consulta": None,
                "titulo": "El ambiente de producción de Siesa todavía no está disponible en RECABRA.",
                "detalle": "Por ahora RECABRA sólo se conecta con el ambiente de pruebas de Siesa.",
                "que_hacer": "Elige «Pruebas». Te avisamos cuando producción esté lista."}
    if tipo == "ilegibles":
        return {"tipo": tipo, "consulta": None,
                "titulo": "RECABRA no puede leer las credenciales guardadas.",
                "detalle": "Las credenciales se guardaron con otra llave del servidor.",
                "que_hacer": "Vuelve a escribirlas con «Cambiar credenciales»."}
    if tipo == "no_disponible":
        return {"tipo": tipo, "consulta": codigo or None,
                "titulo": "Siesa no está disponible en este momento.",
                "detalle": "Siesa Hub contestó que el servicio no está disponible.",
                "que_hacer": "Prueba en un rato. Si sigue igual, escríbele a tu asesor de Siesa."}
    return {"tipo": "respuesta", "consulta": codigo or None,
            "titulo": "Siesa contestó algo que RECABRA no entiende.",
            "detalle": f"Pasó al leer {nombre}.",
            "que_hacer": "Prueba en un rato. Si sigue igual, escríbele a RECABRA por el chat de ayuda."}


# ─── El pedido HTTP (sólo GET) ───────────────────────────────────────────────

class _SinRedireccion(urllib.request.HTTPRedirectHandler):
    """Siesa Hub contesta en la dirección que se le pide. Una redirección no se
    sigue: ``urllib`` llevaría las credenciales (van en cabeceras) a la
    dirección nueva, que no eligió el servidor de RECABRA. Sale como un 3xx,
    que la pantalla cuenta como «Siesa contestó algo que RECABRA no entiende»."""

    def redirect_request(self, *_a, **_k):
        return None


_abridor = urllib.request.build_opener(_SinRedireccion)


def _pedir(url: str, cabeceras: Iterable[tuple[str, Secreto | str]], timeout: float) -> tuple[int, bytes]:
    """UN GET a Siesa Hub. Devuelve ``(estado HTTP, cuerpo)``; un problema de
    red o de tiempo sale como ``ErrorDeSiesa``. Las pruebas reemplazan esta
    función por el Siesa simulado (``tests/siesa_simulado.py``).

    Se usa ``urllib`` como en ``mailer.py``: ``httpx`` es sólo de las pruebas."""
    pedido = urllib.request.Request(url, method="GET")
    for nombre, valor in cabeceras:
        pedido.add_header(nombre, valor.valor() if isinstance(valor, Secreto) else valor)
    pedido.add_header("Accept", "application/json")
    try:
        with _abridor.open(pedido, timeout=timeout) as r:  # noqa: S310 (https fijo del servidor)
            return r.status, r.read(TOPE_RESPUESTA)
    except urllib.error.HTTPError as e:
        try:
            cuerpo = e.read(TOPE_RESPUESTA)
        except Exception:  # noqa: BLE001
            cuerpo = b""
        return e.code, cuerpo
    except (socket.timeout, TimeoutError):
        raise ErrorDeSiesa("tiempo", tecnico="timeout") from None
    except urllib.error.URLError as e:
        if isinstance(getattr(e, "reason", None), (socket.timeout, TimeoutError)):
            raise ErrorDeSiesa("tiempo", tecnico="timeout") from None
        raise ErrorDeSiesa("red", tecnico=type(getattr(e, "reason", e)).__name__) from None
    except (OSError, ValueError) as e:
        raise ErrorDeSiesa("red", tecnico=type(e).__name__) from None


def _clasificar(status: int, datos: Any, consulta: str) -> ErrorDeSiesa | None | str:
    """``None`` si es una página buena; ``"vacio"`` si Siesa dice que no hay
    registros (o que la página no existe: fin de los datos); si no, el error."""
    mensaje = ""
    detalle = ""
    codigo = None
    if isinstance(datos, dict):
        mensaje = str(datos.get("mensaje") or datos.get("message") or "")
        detalle = json.dumps(datos.get("detalle"), ensure_ascii=False, default=str)[:400] if datos.get("detalle") else ""
        codigo = datos.get("codigo")
    bajo = (mensaje + " " + detalle).lower()
    tecnico = f"HTTP {status} codigo={codigo} mensaje={mensaje[:160]!r} detalle={detalle[:300]!r}"
    if "sin registros" in bajo or "la pagina a consultar no existe" in bajo or "la página a consultar no existe" in bajo:
        return "vacio"
    if status == 200 and str(codigo) == "0":
        return None
    if status == 401 or "no autorizado" in bajo:
        return ErrorDeSiesa("permiso", consulta, status, tecnico)
    if "no existe o est" in bajo and "inhabilitad" in bajo:
        return ErrorDeSiesa("inhabilitada", consulta, status, tecnico)
    if "verifique los filtros" in bajo or "excede" in bajo:
        return ErrorDeSiesa("filtros", consulta, status, tecnico)
    if status >= 500:
        if any(p in bajo for p in ("sql", "network", "server", "base de datos", "database", "conexi", "timeout")):
            return ErrorDeSiesa("base", consulta, status, tecnico)
        if status in (502, 503, 504):
            return ErrorDeSiesa("no_disponible", consulta, status, tecnico)
        return ErrorDeSiesa("base" if str(codigo) == "10" else "respuesta", consulta, status, tecnico)
    if status in (429, 503):
        return ErrorDeSiesa("no_disponible", consulta, status, tecnico)
    return ErrorDeSiesa("respuesta", consulta, status, tecnico)


def _comillas(texto: str) -> str:
    """Un texto para ``parametros``: entre comillas simples dobles, sin
    comillas propias adentro (lo que manda RECABRA son fechas y códigos)."""
    limpio = "".join(c for c in str(texto) if c.isalnum() or c in "-_:. ")
    return f"''{limpio}''"


class ClienteSiesa:
    """Lo que habla con Siesa Hub, con las credenciales de UN supermercado."""

    def __init__(self, base: str, id_compania: str, client_id: str, conni_key: str, conni_token: str,
                 *, timeout: float = SEGUNDOS_POR_PEDIDO, etiqueta: str = ""):
        self.base = base.rstrip("/")
        self.id_compania = id_compania
        self._client_id = Secreto(client_id)
        self._conni_key = Secreto(conni_key)
        self._conni_token = Secreto(conni_token)
        self.timeout = timeout
        self.etiqueta = etiqueta
        self.pedidos = 0
        with _vivas_candado:
            _vivas[id(self)] = (client_id, conni_key, conni_token)

    def cerrar(self) -> None:
        with _vivas_candado:
            _vivas.pop(id(self), None)

    def __enter__(self):
        return self

    def __exit__(self, *_):
        self.cerrar()

    def __repr__(self) -> str:
        return f"ClienteSiesa({self.etiqueta or self.id_compania})"

    def url(self, consulta: str, pagina: int, parametros: str) -> str:
        descripcion = CONSULTAS[consulta][0]
        query = "&".join(f"{k}={urllib.parse.quote(v, safe='=|')}" for k, v in (
            ("idCompania", self.id_compania), ("descripcion", descripcion),
            ("paginacion", f"numPag={pagina}|tamPag={TAM_PAGINA}"), ("metadatosPaginacion", "true"),
            ("parametros", parametros or ""),
        ))
        return f"{self.base}{RUTA_CONSULTA}?{query}"

    def pagina(self, consulta: str, numero: int, parametros: str = "") -> tuple[list[dict], bool]:
        """Una página: ``(filas, hay_mas)``."""
        self.pedidos += 1
        try:
            status, cuerpo = _pedir(self.url(consulta, numero, parametros),
                                    (("ConniKey", self._conni_key), ("ConniToken", self._conni_token),
                                     ("client_id", self._client_id)), self.timeout)
        except ErrorDeSiesa as e:
            e.consulta = consulta
            raise
        try:
            datos = json.loads(cuerpo.decode("utf-8-sig")) if cuerpo else None
        except (ValueError, UnicodeDecodeError):
            datos = None
        if datos is None:
            if status == 401:
                raise ErrorDeSiesa("permiso", consulta, status, f"HTTP {status} sin JSON")
            if status >= 500:
                raise ErrorDeSiesa("no_disponible" if status in (502, 503, 504) else "base", consulta, status,
                                   f"HTTP {status} sin JSON")
            raise ErrorDeSiesa("respuesta", consulta, status, f"HTTP {status} sin JSON")
        que = _clasificar(status, datos, consulta)
        if que == "vacio":
            return [], False
        if isinstance(que, ErrorDeSiesa):
            raise que
        detalle = datos.get("detalle") if isinstance(datos, dict) else None
        if not isinstance(detalle, dict):
            raise ErrorDeSiesa("respuesta", consulta, status, "detalle sin forma")
        tabla = detalle.get("Table")
        if tabla is None:
            tabla = []
        if not isinstance(tabla, list):
            raise ErrorDeSiesa("respuesta", consulta, status, "Table sin forma")
        pag = detalle.get("paginacion")
        if isinstance(pag, dict) and "hay_mas_paginas" in pag:
            hay_mas = bool(pag.get("hay_mas_paginas"))
        else:
            hay_mas = len(tabla) >= TAM_PAGINA
        return [f for f in tabla if isinstance(f, dict)], hay_mas


def cliente_para(conexion, etiqueta: str = "") -> ClienteSiesa:
    """El cliente HTTP de una conexión guardada (descifra las credenciales)."""
    base = url_de(conexion.ambiente)
    if not base:
        raise ErrorDeSiesa("sin_produccion")
    try:
        c = descifrar(conexion.credenciales)
    except CredencialesIlegibles:
        raise ErrorDeSiesa("ilegibles") from None
    return ClienteSiesa(base, conexion.id_compania, c.get("client_id", ""), c.get("conni_key", ""),
                        c.get("conni_token", ""), etiqueta=etiqueta)


# ─── Utilidades ──────────────────────────────────────────────────────────────

def _ahora() -> datetime:
    return datetime.now(timezone.utc)


def _como_utc(instante):
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def _iso(instante) -> str | None:
    u = _como_utc(instante)
    return u.isoformat() if u is not None else None


def _hoy() -> date:
    from app.fechas import hoy

    return hoy()


def _fecha_de(valor: Any) -> date | None:
    if valor is None:
        return None
    try:
        return date.fromisoformat(str(valor).strip()[:10])
    except ValueError:
        return None


def _entero(valor: Any) -> int | None:
    try:
        if valor is None or isinstance(valor, bool):
            return None
        return int(float(valor))
    except (TypeError, ValueError):
        return None


def _numero(valor: Any) -> float:
    try:
        if valor is None or isinstance(valor, bool):
            return 0.0
        n = float(valor)
        return n if n == n else 0.0
    except (TypeError, ValueError):
        return 0.0


def _id_item(valor: Any) -> str | None:
    """El Id del ítem como texto (``f120_id`` es un número: «1001234»)."""
    if valor is None:
        return None
    if isinstance(valor, float) and valor.is_integer():
        valor = int(valor)
    texto = str(valor).strip()
    return texto or None


def _texto(valor: Any, tope: int = 200) -> str | None:
    if valor is None:
        return None
    limpio = " ".join("".join(c for c in str(valor) if c.isprintable()).split())
    return limpio[:tope] or None


def _nit(valor: Any) -> str:
    from app.services.integracion_erp import nit_normalizado

    return nit_normalizado(str(valor)) if valor not in (None, "") else ""


# ─── La conexión (registro) ──────────────────────────────────────────────────

def _misma_fundacion(a, b) -> bool:
    from app.services.integracion_erp import _misma_fundacion as misma

    return misma(a, b)


def conexion_de(reg, cliente_row):
    """La conexión viva de ese supermercado (de ESTA fundación), o ``None``."""
    from app.models.siesa import ConexionSiesa

    if cliente_row is None:
        return None
    fila = reg.query(ConexionSiesa).filter(ConexionSiesa.cliente_slug == cliente_row.slug).first()
    if fila is None or not _misma_fundacion(fila.cliente_creado, cliente_row.creado):
        return None
    return fila


def conectado(slug: str) -> bool:
    """¿Este supermercado lee de Siesa? Apagado el interruptor, nunca."""
    if not encendido():
        return False
    from app.clientes import sesion_registro
    from app.services.integracion_erp import _fila_del_cliente

    reg = sesion_registro()
    try:
        return conexion_de(reg, _fila_del_cliente(reg, slug)) is not None
    finally:
        reg.close()


def olvidar_cliente(reg, slug: str) -> None:
    """En la transacción del borrado de un supermercado: su conexión (de todas
    sus fundaciones), con las credenciales cifradas."""
    from app.models.siesa import ConexionSiesa

    reg.query(ConexionSiesa).filter(ConexionSiesa.cliente_slug == slug).delete(synchronize_session=False)


class ErrorDeConexion(Exception):
    """El texto va tal cual al ``detail``."""

    status = 422


class ChocaConexion(ErrorDeConexion):
    status = 409


def validar_credenciales(cuerpo: Any) -> dict:
    """Las cinco cosas del formulario, limpias, o un error que se lee."""
    if not isinstance(cuerpo, dict):
        raise ErrorDeConexion("Escribe el Id de la compañía, el client_id, la ConniKey, la ConniToken y el ambiente.")
    ambiente = cuerpo.get("ambiente")
    if ambiente not in AMBIENTES:
        raise ErrorDeConexion("Elige el ambiente de Siesa: pruebas o producción.")
    compania = "".join(str(cuerpo.get("id_compania") or "").split())
    if not compania.isdigit() or not 3 <= len(compania) <= 15:
        raise ErrorDeConexion("El Id de la compañía va sólo con números (el NIT, sin el dígito de verificación), "
                              "tal como sale en Siesa Hub › Administración › Compañías.")
    fuera = {"ambiente": ambiente, "id_compania": compania}
    for campo, nombre in (("client_id", "el client_id"), ("conni_key", "la ConniKey"), ("conni_token", "la ConniToken")):
        valor = cuerpo.get(campo)
        if not isinstance(valor, str) or not valor.strip():
            raise ErrorDeConexion(f"Falta {nombre}.")
        valor = valor.strip()
        if len(valor) > 400 or any(c.isspace() or not c.isprintable() for c in valor):
            raise ErrorDeConexion(f"Revisa {nombre}: no lleva espacios ni saltos de línea.")
        fuera[campo] = valor
    return fuera


# ─── «Probar la conexión» ────────────────────────────────────────────────────

def _filtro_de_prueba(consulta: str, hoy: date) -> str:
    ayer = hoy - timedelta(days=1)
    if consulta == "terceros":
        return "f200_ind_proveedor = 1"
    if consulta == "compras":
        return f"fechaCubo >= {_comillas((hoy.replace(day=1) - timedelta(days=1)).replace(day=1).isoformat())}"
    if consulta == "ventas":
        return f"idFecha >= {_comillas(ayer.isoformat())} AND idFecha < {_comillas(hoy.isoformat())}"
    return ""


def probar(cliente: ClienteSiesa, ambiente: str) -> dict:
    """Prueba cada consulta que hace falta (una página) y dice cuál falla.
    Nunca lanza: devuelve el resultado para la pantalla."""
    hoy = _hoy()
    resultados = []
    centros = None
    errores: list[ErrorDeSiesa] = []
    for clave in ORDEN:
        try:
            filas, _mas = cliente.pagina(clave, 1, _filtro_de_prueba(clave, hoy))
            if clave == "centros":
                centros = sum(1 for f in filas if _entero(f.get("f285_ind_estado")) != 0)
            resultados.append({"consulta": CONSULTAS[clave][0], "nombre": CONSULTAS[clave][1], "ok": True})
        except ErrorDeSiesa as e:
            log.warning("Siesa (probar %s): %s %s", cliente.etiqueta, CONSULTAS[clave][0], e.tecnico or e.tipo)
            errores.append(e)
            resultados.append({"consulta": CONSULTAS[clave][0], "nombre": CONSULTAS[clave][1], "ok": False,
                               "error": e.para_persona(ambiente)})
    razon = None
    if not errores or all(e.consulta != "terceros" for e in errores):
        try:
            filas, _ = cliente.pagina("terceros", 1, f"f200_nit = {_comillas(cliente.id_compania)}")
            if filas:
                razon = _razon_social(filas[0])
        except ErrorDeSiesa:
            razon = None
    error = None
    if errores:
        if len(errores) == len(ORDEN) and all(e.tipo == "permiso" for e in errores):
            error = explicar("credenciales", None, ambiente)
        else:
            base = next((e for e in errores if e.tipo in ("base", "tiempo", "red", "no_disponible")), None)
            error = (base or errores[0]).para_persona(ambiente)
    return {"ok": not errores, "ambiente": ambiente, "razon_social": razon, "id_compania": cliente.id_compania,
            "centros": centros, "consultas": resultados, "error": error}


def _razon_social(fila: dict) -> str | None:
    razon = _texto(fila.get("f200_razon_social"))
    if razon:
        return razon
    partes = [_texto(fila.get(k)) for k in ("f200_nombres", "f200_apellido1", "f200_apellido2")]
    return " ".join(p for p in partes if p) or None


# ─── Conectar, cambiar y desconectar (sólo el dueño) ─────────────────────────

def _publica(fila, *, duenio: bool) -> dict:
    base = {"ambiente": fila.ambiente, "razon_social": fila.razon_social, "conectada_en": _iso(fila.conectada_en),
            "cambiada_en": _iso(fila.cambiada_en)}
    if duenio:
        base.update({"id_compania": fila.id_compania, "client_id": "••••" + fila.pista_client_id,
                     "conni_key": "••••" + fila.pista_conni_key, "conni_token": "••••" + fila.pista_conni_token})
    return base


def guardar_conexion(slug: str, datos: dict, razon_social: str | None, usuario_id: int | None) -> tuple[dict, bool]:
    """Crea o reemplaza la conexión (cifrada). Devuelve ``(lo público,
    era_nueva)``. Sin ``LLAVE_DE_CREDENCIALES``, ``SinLlaveDeCredenciales``."""
    from app.clientes import sesion_registro
    from app.models.siesa import ConexionSiesa
    from app.services.integracion_erp import _fila_del_cliente

    cifradas = cifrar({k: datos[k] for k in ("client_id", "conni_key", "conni_token")})
    reg = sesion_registro()
    try:
        cliente = _fila_del_cliente(reg, slug)
        if cliente is None:
            raise ErrorDeConexion("Not Found")
        fila = reg.query(ConexionSiesa).filter(ConexionSiesa.cliente_slug == slug).first()
        nueva = fila is None or not _misma_fundacion(fila.cliente_creado, cliente.creado)
        if fila is None:
            fila = ConexionSiesa(cliente_slug=slug)
            reg.add(fila)
        fila.cliente_creado = cliente.creado
        fila.ambiente = datos["ambiente"]
        fila.id_compania = datos["id_compania"]
        fila.credenciales = cifradas
        fila.pista_client_id = pista(datos["client_id"])
        fila.pista_conni_key = pista(datos["conni_key"])
        fila.pista_conni_token = pista(datos["conni_token"])
        fila.razon_social = razon_social
        if nueva:
            fila.conectada_en = _ahora()
            fila.conectada_por = usuario_id
            fila.cambiada_en = None
        else:
            fila.cambiada_en = _ahora()
        reg.commit()
        return _publica(fila, duenio=True), nueva
    finally:
        reg.close()


def desconectar(slug: str) -> bool:
    from app.clientes import sesion_registro
    from app.models.siesa import ConexionSiesa

    reg = sesion_registro()
    try:
        n = reg.query(ConexionSiesa).filter(ConexionSiesa.cliente_slug == slug).delete(synchronize_session=False)
        reg.commit()
        return bool(n)
    finally:
        reg.close()


def conexion_publica(slug: str, *, duenio: bool) -> dict | None:
    from app.clientes import sesion_registro
    from app.services.integracion_erp import _fila_del_cliente

    reg = sesion_registro()
    try:
        fila = conexion_de(reg, _fila_del_cliente(reg, slug))
        return _publica(fila, duenio=duenio) if fila is not None else None
    finally:
        reg.close()


def abrir_cliente(slug: str) -> ClienteSiesa:
    """El cliente HTTP de la conexión guardada de ese supermercado."""
    from app.clientes import sesion_registro
    from app.services.integracion_erp import _fila_del_cliente

    reg = sesion_registro()
    try:
        fila = conexion_de(reg, _fila_del_cliente(reg, slug))
        if fila is None:
            raise ErrorDeConexion("Tu supermercado no está conectado con Siesa.")
        return cliente_para(fila, etiqueta=slug)
    finally:
        reg.close()


def credenciales_guardadas(slug: str) -> dict | None:
    """Las credenciales guardadas, descifradas, SÓLO para completar un cambio
    en el que el dueño dejó alguna vacía. Nunca salen del servidor."""
    from app.clientes import sesion_registro
    from app.services.integracion_erp import _fila_del_cliente

    reg = sesion_registro()
    try:
        fila = conexion_de(reg, _fila_del_cliente(reg, slug))
        if fila is None:
            return None
        try:
            return descifrar(fila.credenciales)
        except CredencialesIlegibles:
            return None
    finally:
        reg.close()


# ─── El estado de la lectura (base del cliente) ──────────────────────────────

def _lectura(db):
    from app.models.siesa import LecturaSiesa

    fila = db.query(LecturaSiesa).order_by(LecturaSiesa.id).first()
    if fila is None:
        fila = LecturaSiesa(marcas="{}", compras_ok=0)
        db.add(fila)
        db.flush()
    return fila


def _marcas(fila) -> dict:
    try:
        m = json.loads(fila.marcas or "{}")
        return m if isinstance(m, dict) else {}
    except ValueError:
        return {}


# ─── Las sedes y los centros de operación ────────────────────────────────────

def _sedes_de_recabra(db) -> list[dict]:
    from app.services.integracion_erp import sedes

    return [s for s in sedes(db) if not s.get("de_ejemplo")]


def sedes_y_centros(db) -> dict:
    from app.models.siesa import CentroDeOperacionSiesa, SedeSiesa

    parejas = {p.sede: p.id_co for p in db.query(SedeSiesa).all()}
    centros = db.query(CentroDeOperacionSiesa).order_by(CentroDeOperacionSiesa.id_co).all()
    descripcion = {c.id_co: c.descripcion for c in centros}
    de_quien = {co: sede for sede, co in parejas.items()}
    sedes = [{"sede": s["codigo"], "id_co": parejas.get(s["codigo"]),
              "descripcion": descripcion.get(parejas.get(s["codigo"])) if parejas.get(s["codigo"]) else None}
             for s in _sedes_de_recabra(db)]
    return {"sedes": sedes, "centros": [{"id_co": c.id_co, "descripcion": c.descripcion, "activo": bool(c.activo),
                                         "de": de_quien.get(c.id_co)} for c in centros]}


def emparejar(db, sede: str, id_co: str | None) -> dict:
    """Empareja (o suelta, con ``id_co`` vacío) una sede con un centro de
    operación. Un centro no se usa en dos sedes. No hace commit."""
    from app.models.siesa import CentroDeOperacionSiesa, SedeSiesa
    from app.services.layout_lookup import normalizar

    codigo = normalizar(sede or "")
    if codigo not in {s["codigo"] for s in _sedes_de_recabra(db)}:
        raise ErrorDeConexion("Esa sede no existe en RECABRA.")
    actual = db.query(SedeSiesa).filter(SedeSiesa.sede == codigo).first()
    co = (id_co or "").strip()
    if not co:
        if actual is not None:
            db.delete(actual)
            db.flush()
        return {"sede": codigo, "id_co": None}
    centro = db.query(CentroDeOperacionSiesa).filter(CentroDeOperacionSiesa.id_co == co).first()
    if centro is None:
        raise ErrorDeConexion("Ese centro de operación no está en Siesa (o todavía no se ha leído): pulsa «Leer ahora».")
    otra = db.query(SedeSiesa).filter(SedeSiesa.id_co == co, SedeSiesa.sede != codigo).first()
    if otra is not None:
        raise ChocaConexion(f"El centro de operación {co} ya es de {otra.sede}: un centro no se usa en dos sedes.")
    if actual is None:
        actual = SedeSiesa(sede=codigo, id_co=co, emparejada_en=_ahora())
        db.add(actual)
    else:
        actual.id_co = co
        actual.emparejada_en = _ahora()
    db.flush()
    return {"sede": codigo, "id_co": co, "descripcion": centro.descripcion}


# ─── La clasificación de los productos (regla del proveedor) ─────────────────

class Clase:
    """Lo que se sabe de un producto para los contratos por %:

    ``estado``: ``propio`` (de un solo proveedor: ``nit``), ``cuenta``
    (compartido y una persona decidió que es de ``nit``), ``no_cuenta``,
    ``por_revisar`` (compartido sin decidir), ``sin_proveedor`` o
    ``desconocido`` (Siesa vendió un ítem que RECABRA no tiene)."""

    __slots__ = ("id_item", "estado", "nit", "habitual", "proveedores")

    def __init__(self, id_item, estado, nit=None, habitual="", proveedores=()):
        self.id_item = id_item
        self.estado = estado
        self.nit = nit
        self.habitual = habitual
        self.proveedores = tuple(proveedores)

    @property
    def atribuido(self) -> str | None:
        return self.nit if self.estado in ("propio", "cuenta") else None


def _compras_recientes(db, ids: Optional[set] = None) -> dict[str, set[str]]:
    from app.models.siesa import CompraSiesa

    desde = _hoy() - timedelta(days=DIAS_DE_COMPRAS)
    q = db.query(CompraSiesa.id_item, CompraSiesa.nit).filter(CompraSiesa.ultima_compra >= desde)
    if ids is not None:
        if not ids:
            return {}
        q = q.filter(CompraSiesa.id_item.in_(list(ids)))
    fuera: dict[str, set[str]] = {}
    for id_item, nit in q.all():
        if nit:
            fuera.setdefault(id_item, set()).add(nit)
    return fuera


def clasificar(db, ids: Optional[set] = None) -> dict[str, Clase]:
    """La clase de cada producto de Siesa (de ``ids`` o de todos)."""
    from app.models.integracion import ProductoDelErp
    from app.models.siesa import ProductoCompartido

    q = db.query(ProductoDelErp.id_externo, ProductoDelErp.nit_normalizado).filter(ProductoDelErp.origen == "siesa")
    if ids is not None:
        if not ids:
            return {}
        q = q.filter(ProductoDelErp.id_externo.in_(list(ids)))
    habituales = {i: (n or "") for i, n in q.all()}
    compras = _compras_recientes(db, ids if ids is not None else None)
    dq = db.query(ProductoCompartido)
    if ids is not None:
        dq = dq.filter(ProductoCompartido.id_item.in_(list(ids)))
    decisiones = {d.id_item: d for d in dq.all()}
    fuera: dict[str, Clase] = {}
    for id_item in (ids if ids is not None else set(habituales)):
        if id_item not in habituales:
            fuera[id_item] = Clase(id_item, "desconocido")
            continue
        h = habituales[id_item]
        if not h:
            fuera[id_item] = Clase(id_item, "sin_proveedor", proveedores=sorted(compras.get(id_item, ())))
            continue
        provs = {h} | compras.get(id_item, set())
        if provs == {h}:
            fuera[id_item] = Clase(id_item, "propio", h, h, [h])
            continue
        orden = [h] + sorted(provs - {h})
        d = decisiones.get(id_item)
        if d is not None and provs <= set(filter(None, (d.proveedores or "").split(","))):
            if d.decision == "cuenta" and d.nit in provs:
                fuera[id_item] = Clase(id_item, "cuenta", d.nit, h, orden)
            else:
                fuera[id_item] = Clase(id_item, "no_cuenta", None, h, orden)
            continue
        fuera[id_item] = Clase(id_item, "por_revisar", None, h, orden)
    return fuera


def _nombres_de_proveedores(db, nits: Iterable[str]) -> dict[str, str]:
    """El nombre con que el supermercado conoce a cada proveedor (el de
    RECABRA, si el NIT coincide; si no, la razón social de Siesa)."""
    from app.models.models import Supplier
    from app.models.siesa import TerceroSiesa
    from app.services.integracion_erp import nit_normalizado

    nits = {n for n in nits if n}
    fuera: dict[str, str] = {}
    for s in db.query(Supplier).filter(Supplier.nit.isnot(None)).all():
        n = nit_normalizado(s.nit)
        if n in nits and n not in fuera:
            fuera[n] = s.name
    faltan = [n for n in nits if n not in fuera and not n.startswith("?")]
    if faltan:
        for t in db.query(TerceroSiesa).filter(TerceroSiesa.nit_normalizado.in_(faltan)).all():
            fuera.setdefault(t.nit_normalizado, t.razon_social or f"NIT {t.nit_normalizado}")
    for n in nits:
        if n.startswith("?"):
            fuera[n] = "un proveedor que Siesa no identifica"
        fuera.setdefault(n, f"NIT {n}")
    return fuera


def _mes_pasado(hoy: date) -> tuple[date, date, str]:
    fin = hoy.replace(day=1) - timedelta(days=1)
    return fin.replace(day=1), fin, MESES_LARGOS[fin.month - 1]


def compartidos(db) -> dict:
    """Los productos comprados a más de un proveedor: por revisar y decididos."""
    from sqlalchemy import func

    from app.models.integracion import ProductoDelErp, VentaDelErp
    from app.models.siesa import ProductoCompartido

    compras = _compras_recientes(db)
    candidatos = set(compras) | {d.id_item for d in db.query(ProductoCompartido).all()}
    clases = clasificar(db, candidatos)
    lista = [c for c in clases.values() if c.estado in ("por_revisar", "cuenta", "no_cuenta")]
    ids = [c.id_item for c in lista]
    nombres = dict(db.query(ProductoDelErp.id_externo, ProductoDelErp.nombre)
                   .filter(ProductoDelErp.origen == "siesa", ProductoDelErp.id_externo.in_(ids)).all()) if ids else {}
    desde, hasta, mes = _mes_pasado(_hoy())
    vendido = dict(db.query(VentaDelErp.id_producto, func.sum(VentaDelErp.valor_cop))
                   .filter(VentaDelErp.origen == "siesa", VentaDelErp.id_producto.in_(ids),
                           VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta)
                   .group_by(VentaDelErp.id_producto).all()) if ids else {}
    prov = _nombres_de_proveedores(db, {n for c in lista for n in c.proveedores})
    decisiones = {d.id_item: d for d in db.query(ProductoCompartido).filter(ProductoCompartido.id_item.in_(ids)).all()} if ids else {}
    filas = []
    for c in lista:
        d = decisiones.get(c.id_item)
        filas.append({
            "id": c.id_item, "nombre": nombres.get(c.id_item) or c.id_item, "estado": c.estado,
            "habitual": {"nit": c.habitual, "nombre": prov.get(c.habitual)},
            "otros": [{"nit": n, "nombre": prov.get(n)} for n in c.proveedores if n != c.habitual],
            "opciones": [{"nit": n, "nombre": prov.get(n)} for n in c.proveedores if not n.startswith("?")],
            "vendio_el_mes_pasado": int(round(float(vendido.get(c.id_item) or 0))),
            "cuenta_para": ({"nit": c.nit, "nombre": prov.get(c.nit)} if c.estado == "cuenta" else None),
            "decidido_en": _iso(d.decidido_en) if d is not None and c.estado != "por_revisar" else None,
        })
    filas.sort(key=lambda f: (-f["vendio_el_mes_pasado"], f["nombre"]))
    return {"mes": mes, "por_revisar": [f for f in filas if f["estado"] == "por_revisar"],
            "decididos": [f for f in filas if f["estado"] != "por_revisar"]}


def decidir(db, id_item: str, decision: str, nit: str | None, rol: str) -> dict:
    """«Cuenta para <proveedor>» o «No cuenta», producto por producto. No hace
    commit. Devuelve lo que se decidió, para la bitácora."""
    from app.models.integracion import ProductoDelErp
    from app.models.siesa import ProductoCompartido

    if decision not in ("cuenta", "no_cuenta"):
        raise ErrorDeConexion("La decisión va como «cuenta» o «no_cuenta».")
    clase = clasificar(db, {id_item}).get(id_item)
    if clase is None or clase.estado not in ("por_revisar", "cuenta", "no_cuenta"):
        raise ErrorDeConexion("Ese producto no está entre los comprados a más de un proveedor.")
    elegido = None
    if decision == "cuenta":
        elegido = _nit(nit)
        if not elegido or elegido not in clase.proveedores or elegido.startswith("?"):
            raise ErrorDeConexion("Elige uno de los proveedores a los que se le compró este producto.")
    fila = db.query(ProductoCompartido).filter(ProductoCompartido.id_item == id_item).first()
    if fila is None:
        fila = ProductoCompartido(id_item=id_item)
        db.add(fila)
    fila.decision = decision
    fila.nit = elegido
    fila.proveedores = ",".join(sorted(clase.proveedores))
    fila.decidido_en = _ahora()
    fila.decidido_por = rol
    db.flush()
    nombre = db.query(ProductoDelErp.nombre).filter(ProductoDelErp.origen == "siesa",
                                                    ProductoDelErp.id_externo == id_item).scalar() or id_item
    prov = _nombres_de_proveedores(db, [elegido] if elegido else []).get(elegido) if elegido else None
    return {"id": id_item, "nombre": nombre, "decision": decision, "proveedor": prov}


# ─── El corte propuesto, según Siesa ─────────────────────────────────────────

def _tercero_existe(db, nit: str) -> bool:
    from app.models.siesa import TerceroSiesa

    return db.query(TerceroSiesa.id).filter(TerceroSiesa.nit_normalizado == nit).first() is not None


def propuesta(db, lease, desde: date, hasta: date) -> dict:
    """Lo que vendió el proveedor del contrato en la sede del espacio, del
    ``desde`` al ``hasta``, según lo leído de Siesa. Nunca se carga sola.

    ``motivo`` (sin propuesta): ``sin_nit``, ``nit_no_existe``, ``sin_sede``,
    ``sede_sin_emparejar``, ``compras_sin_leer`` (la consulta de compras no se
    leyó completa: no se puede saber qué productos son de un solo proveedor) o
    ``sin_lectura`` (ningún día del período leído)."""
    from app.models.integracion import VentaDelErp
    from app.models.models import Space
    from app.models.siesa import CentroDeOperacionSiesa, DiaLeidoSiesa, SedeSiesa
    from app.services.layout_lookup import normalizar

    space = db.get(Space, lease.space_id)
    sede = normalizar(space.sede) if space is not None and space.sede else None
    nit = _nit(lease.supplier.nit if lease.supplier else None)
    base = {"fuente": "siesa", "supplier_id": lease.supplier_id, "sede": sede}
    if not nit:
        return {**base, "propuesta": None, "motivo": "sin_nit"}
    if not sede:
        return {**base, "propuesta": None, "motivo": "sin_sede"}
    pareja = db.query(SedeSiesa).filter(SedeSiesa.sede == sede).first()
    if pareja is None:
        return {**base, "propuesta": None, "motivo": "sede_sin_emparejar"}
    if not _tercero_existe(db, nit):
        return {**base, "propuesta": None, "motivo": "nit_no_existe"}
    lectura = _lectura(db)
    if not lectura.compras_ok:
        return {**base, "propuesta": None, "motivo": "compras_sin_leer",
                "explicacion": json.loads(lectura.compras_error) if lectura.compras_error else None}
    leidos = {d for (d,) in db.query(DiaLeidoSiesa.fecha).filter(
        DiaLeidoSiesa.id_co == pareja.id_co, DiaLeidoSiesa.fecha >= desde, DiaLeidoSiesa.fecha <= hasta).all()}
    if not leidos:
        return {**base, "propuesta": None, "motivo": "sin_lectura"}
    filas = (db.query(VentaDelErp).filter(VentaDelErp.origen == "siesa", VentaDelErp.sede == sede,
                                          VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta).all())
    clases = clasificar(db, {v.id_producto for v in filas if v.id_producto})
    bruta = descuentos = devoluciones = 0.0
    fuera_ids: set[str] = set()
    fuera_valor = 0.0
    for v in filas:
        c = clases.get(v.id_producto)
        if c is None:
            continue
        if c.atribuido == nit:
            bruta += float(v.venta_bruta or 0)
            descuentos += float(v.descuentos or 0)
            devoluciones += float(v.devoluciones or 0)
        elif c.estado == "por_revisar" and nit in c.proveedores:
            fuera_ids.add(c.id_item)
            fuera_valor += float(v.valor_cop or 0)
    valor = int(round(bruta - descuentos - devoluciones))
    dias = (hasta - desde).days + 1
    sin = [(desde + timedelta(days=i)).isoformat() for i in range(dias) if (desde + timedelta(days=i)) not in leidos]
    centro = db.query(CentroDeOperacionSiesa).filter(CentroDeOperacionSiesa.id_co == pareja.id_co).first()
    return {**base, "motivo": None, "propuesta": {
        "valor": valor, "venta_bruta": int(round(bruta)), "descuentos": int(round(descuentos)),
        "devoluciones": int(round(devoluciones)),
        "dias_con_datos": len(leidos), "dias_del_periodo": dias, "dias_sin_datos": sin[:62],
        # Los nombres de la propuesta de la API, para la pantalla de siempre.
        "dias_con_ventas": len(leidos), "dias_sin_ventas": sin[:62],
        "recibidas_en": _iso(lectura.terminada_en) or _iso(max((d.leido_en for d in db.query(DiaLeidoSiesa).filter(
            DiaLeidoSiesa.id_co == pareja.id_co).all()), default=None)),
        "id_co": pareja.id_co, "centro": centro.descripcion if centro else None,
        "compartidos_fuera": {"cantidad": len(fuera_ids), "valor": int(round(fuera_valor))},
        "base_si_cuentan": int(round(valor + fuera_valor)),
    }}


def columna_de_contratos(db, sede: str | None) -> list[dict]:
    """La columna «Siesa · ventas del proveedor» de Indicadores › Contratos:
    por cada contrato por % de las ventas, si sus ventas se pueden leer."""
    from sqlalchemy import func

    from app.models.models import Space, SpaceLease
    from app.models.siesa import DiaLeidoSiesa, SedeSiesa
    from app.models.vender import CobroPorVenta
    from app.services.layout_lookup import normalizar

    parejas = {p.sede: p.id_co for p in db.query(SedeSiesa).all()}
    hasta_por_co = dict(db.query(DiaLeidoSiesa.id_co, func.max(DiaLeidoSiesa.fecha)).group_by(DiaLeidoSiesa.id_co).all())
    q = (db.query(CobroPorVenta, SpaceLease, Space).join(SpaceLease, SpaceLease.id == CobroPorVenta.lease_id)
         .join(Space, Space.id == SpaceLease.space_id))
    if sede:
        q = q.filter(Space.sede == normalizar(sede))
    fuera = []
    for _cobro, lease, space in q.all():
        s = normalizar(space.sede) if space.sede else None
        nit = _nit(lease.supplier.nit if lease.supplier else None)
        co = parejas.get(s) if s else None
        hasta = hasta_por_co.get(co) if co else None
        if not nit:
            estado = "sin_nit"
        elif not co:
            estado = "sede_sin_emparejar"
        elif not _tercero_existe(db, nit):
            estado = "nit_no_existe"
        elif hasta is None:
            estado = "sin_lectura"
        else:
            estado = "ok"
        fuera.append({"lease_id": lease.id, "estado": estado, "hasta": hasta.isoformat() if hasta else None,
                      "supplier_id": lease.supplier_id, "nit": (lease.supplier.nit if lease.supplier else None) or None,
                      "sede": s})
    return fuera


# ─── El estado para la pantalla ──────────────────────────────────────────────

_leyendo: set[str] = set()
_leyendo_candado = threading.Lock()


def leyendo(slug: str) -> bool:
    with _leyendo_candado:
        return slug in _leyendo


def estado(db, slug: str, *, duenio: bool) -> dict:
    """Lo que ve el dueño (con las credenciales ocultas) y el administrador
    (sin ellas) en Ajustes. El trabajador no llega acá (403)."""
    from sqlalchemy import func

    from app.models.integracion import ProductoDelErp
    from app.models.siesa import DiaLeidoSiesa, SedeSiesa

    conexion = conexion_publica(slug, duenio=duenio)
    fuera: dict[str, Any] = {
        "conectado": conexion is not None, "conexion": conexion,
        "produccion_disponible": url_de("produccion") is not None,
        "consultas": [{"consulta": c[0], "nombre": c[1]} for c in (CONSULTAS[k] for k in ORDEN)],
    }
    if duenio:
        fuera["llave_lista"] = llave_lista()
    if conexion is None:
        return fuera
    lectura = _lectura(db)
    productos = db.query(func.count(ProductoDelErp.id)).filter(ProductoDelErp.origen == "siesa",
                                                                ProductoDelErp.activo.is_(True)).scalar() or 0
    ult_producto = db.query(func.max(ProductoDelErp.actualizado_en)).filter(ProductoDelErp.origen == "siesa").scalar()
    hasta = db.query(func.max(DiaLeidoSiesa.fecha)).scalar()
    sedes = _sedes_de_recabra(db)
    emparejadas = {p.sede for p in db.query(SedeSiesa).all()}
    sin = [s["codigo"] for s in sedes if s["codigo"] not in emparejadas]
    compart = compartidos(db)
    fuera.update({
        "lectura": {
            "terminada_en": _iso(lectura.terminada_en), "empezada_en": _iso(lectura.empezada_en),
            "a_medias": bool(lectura.cursor), "leyendo": leyendo(slug),
            "error": json.loads(lectura.error) if lectura.error else None, "error_en": _iso(lectura.error_en),
            "compras_ok": bool(lectura.compras_ok),
            "compras_error": json.loads(lectura.compras_error) if lectura.compras_error else None,
        },
        "productos": {"leidos": int(productos), "ultimo": _iso(ult_producto)},
        "ventas": {"hasta": hasta.isoformat() if hasta else None},
        "sedes": {"total": len(sedes), "emparejadas": len([s for s in sedes if s["codigo"] in emparejadas]),
                  "sin_emparejar": sin},
        "compartidos": {"por_revisar": len(compart["por_revisar"]), "decididos": len(compart["decididos"])},
    })
    return fuera


# ─── La lectura ──────────────────────────────────────────────────────────────

def _inicio_de_la_primera_lectura(db) -> date:
    """Desde cuándo se leen las ventas la PRIMERA vez: el inicio del corte de
    ventas pendiente más antiguo (sin cargar), o ayer si no hay ninguno; nunca
    más de ``DIAS_MAXIMOS_HACIA_ATRAS``."""
    ayer = _hoy() - timedelta(days=1)
    if db is None:
        return ayer
    from app.models.models import SpaceLease
    from app.models.vender import CobroPorVenta, CorteDeVenta
    from app.services.cobros import periodos

    inicio = ayer
    cargados: dict[int, set] = {}
    for c in db.query(CorteDeVenta).all():
        cargados.setdefault(c.lease_id, set()).add(c.periodo_desde)
    for cobro, lease in db.query(CobroPorVenta, SpaceLease).join(SpaceLease, SpaceLease.id == CobroPorVenta.lease_id).all():
        for a, _b in periodos(lease.start_date, lease.end_date, cobro.corte):
            if a <= ayer and a not in cargados.get(lease.id, set()):
                inicio = min(inicio, a)
                break
    return max(inicio, _hoy() - timedelta(days=DIAS_MAXIMOS_HACIA_ATRAS))


def _tramos_de_ventas(db) -> list[dict]:
    """Las tareas de ventas de esta vuelta: por centro de operación emparejado,
    los días que faltan y el repaso de los últimos, en tramos."""
    from app.models.siesa import DiaLeidoSiesa, SedeSiesa

    ayer = _hoy() - timedelta(days=1)
    primera = _inicio_de_la_primera_lectura(db)
    tareas = []
    for pareja in db.query(SedeSiesa).order_by(SedeSiesa.sede).all():
        leidos = {d for (d,) in db.query(DiaLeidoSiesa.fecha).filter(DiaLeidoSiesa.id_co == pareja.id_co).all()}
        desde_co = primera if not leidos else min(primera, min(leidos))
        faltan = [desde_co + timedelta(days=i) for i in range((ayer - desde_co).days + 1)
                  if (desde_co + timedelta(days=i)) not in leidos]
        repaso = ayer - timedelta(days=DIAS_DE_REPASO - 1)
        inicio = min(faltan + [repaso]) if faltan else repaso
        inicio = max(inicio, desde_co) if leidos else inicio
        d = inicio
        while d <= ayer:
            fin = min(ayer, d + timedelta(days=DIAS_POR_TRAMO - 1))
            tareas.append({"clave": "ventas", "co": pareja.id_co, "sede": pareja.sede,
                           "desde": d.isoformat(), "hasta": fin.isoformat()})
            d = fin + timedelta(days=1)
    return tareas


def _plan(db, marcas: dict) -> dict:
    """Las etapas de una vuelta nueva, con sus filtros fijos."""
    hoy = _hoy()

    def desde(clave: str) -> str | None:
        m = _fecha_de(marcas.get(clave))
        return (m - timedelta(days=1)).isoformat() if m else None

    etapas = [{"clave": "centros", "parametros": ""}]
    d = desde("terceros")
    etapas.append({"clave": "terceros", "parametros": "f200_ind_proveedor = 1"
                   + (f" AND f200_ts >= {_comillas(d)}" if d else "")})
    d = desde("items")
    etapas.append({"clave": "items", "parametros": (f"(f120_fecha_actualizacion >= {_comillas(d)} OR "
                                                    f"f120_fecha_creacion >= {_comillas(d)})") if d else ""})
    d = desde("extensiones")
    etapas.append({"clave": "extensiones", "parametros": (f"(fechaActualizacion >= {_comillas(d)} OR "
                                                          f"fechaCreacion >= {_comillas(d)})") if d else ""})
    if marcas.get("compras"):
        inicio = (hoy.replace(day=1) - timedelta(days=1)).replace(day=1)
    else:
        inicio = (hoy - timedelta(days=DIAS_DE_COMPRAS)).replace(day=1)
    etapas.append({"clave": "compras", "parametros": f"fechaCubo >= {_comillas(inicio.isoformat())}"})
    for t in _tramos_de_ventas(db):
        manana = (_fecha_de(t["hasta"]) + timedelta(days=1)).isoformat()
        t["parametros"] = (f"idCo = {_comillas(t['co'])} AND idFecha >= {_comillas(t['desde'])} "
                           f"AND idFecha < {_comillas(manana)}")
        etapas.append(t)
    return {"hoy": hoy.isoformat(), "etapas": etapas, "i": 0, "pagina": 1}


def _guardar_centros(db, filas: list[dict]) -> None:
    from app.models.siesa import CentroDeOperacionSiesa

    for f in filas:
        co = _texto(f.get("f285_id"), 3)
        if not co:
            continue
        fila = db.query(CentroDeOperacionSiesa).filter(CentroDeOperacionSiesa.id_co == co).first()
        if fila is None:
            fila = CentroDeOperacionSiesa(id_co=co)
            db.add(fila)
        fila.descripcion = _texto(f.get("f285_descripcion"), 120)
        fila.activo = 0 if _entero(f.get("f285_ind_estado")) == 0 else 1
        fila.leido_en = _ahora()


def _guardar_terceros(db, filas: list[dict]) -> None:
    from app.models.siesa import TerceroSiesa

    for f in filas:
        rowid = _entero(f.get("f200_rowid"))
        nit = _nit(f.get("f200_nit"))
        if rowid is None or not nit:
            continue
        fila = db.query(TerceroSiesa).filter(TerceroSiesa.rowid == rowid).first()
        if fila is None:
            fila = TerceroSiesa(rowid=rowid)
            db.add(fila)
        fila.nit_normalizado = nit
        fila.razon_social = _razon_social(f)


def _guardar_items(db, filas: list[dict]) -> None:
    from app.models.integracion import ProductoDelErp
    from app.models.siesa import ItemSiesa

    ahora = _ahora()
    for f in filas:
        rowid = _entero(f.get("f120_rowid"))
        id_item = _id_item(f.get("f120_id"))
        nombre = _texto(f.get("f120_descripcion")) or _texto(f.get("f120_descripcion_corta"))
        if rowid is None or not id_item:
            continue
        it = db.query(ItemSiesa).filter(ItemSiesa.rowid == rowid).first()
        if it is None:
            db.add(ItemSiesa(rowid=rowid, id_item=id_item))
        else:
            it.id_item = id_item
        nit_texto = _texto(f.get("f200_nit_prov"), 25)
        p = db.query(ProductoDelErp).filter(ProductoDelErp.id_externo == id_item).first()
        if p is None:
            p = ProductoDelErp(id_externo=id_item, creado_en=ahora, nombre=nombre or id_item)
            db.add(p)
        p.nombre = nombre or p.nombre or id_item
        p.nit_proveedor = nit_texto
        p.nit_normalizado = _nit(nit_texto) or None
        # La categoría queda vacía: en Siesa es un «plan de criterios» y no se
        # puede saber cuál usa el supermercado como categoría sin inventarlo.
        p.activo = True
        p.origen = "siesa"
        p.actualizado_en = ahora
        db.flush()


def _guardar_extensiones(db, filas: list[dict]) -> None:
    from app.models.integracion import ProductoDelErp
    from app.models.siesa import ExtensionSiesa, ItemSiesa

    for f in filas:
        rowid = _entero(f.get("rowid"))
        item = _entero(f.get("rowidItem"))
        if rowid is None or item is None:
            continue
        ext = db.query(ExtensionSiesa).filter(ExtensionSiesa.rowid == rowid).first()
        if ext is None:
            db.add(ExtensionSiesa(rowid=rowid, rowid_item=item))
        else:
            ext.rowid_item = item
        barras = _texto(f.get("idBarrasPrincipal"), 40)
        if barras:
            id_item = db.query(ItemSiesa.id_item).filter(ItemSiesa.rowid == item).scalar()
            if id_item:
                p = db.query(ProductoDelErp).filter(ProductoDelErp.id_externo == id_item,
                                                    ProductoDelErp.origen == "siesa").first()
                if p is not None and not p.codigo_barras:
                    p.codigo_barras = barras
    db.flush()


def _item_de_extension(db, cache: dict, rowid_ext: Any) -> str | None:
    from app.models.siesa import ExtensionSiesa, ItemSiesa

    r = _entero(rowid_ext)
    if r is None:
        return None
    if r not in cache:
        cache[r] = (db.query(ItemSiesa.id_item).join(ExtensionSiesa, ExtensionSiesa.rowid_item == ItemSiesa.rowid)
                    .filter(ExtensionSiesa.rowid == r).scalar())
    return cache[r]


def _guardar_compras(db, filas: list[dict], cache: dict) -> None:
    from app.models.siesa import CompraSiesa, TerceroSiesa

    terceros: dict[int, str] = {}
    for f in filas:
        id_item = _item_de_extension(db, cache, f.get("rowidItemExt"))
        if not id_item:
            continue
        rp = _entero(f.get("rowidTerceroProv"))
        if rp is None:
            continue
        if rp not in terceros:
            terceros[rp] = db.query(TerceroSiesa.nit_normalizado).filter(TerceroSiesa.rowid == rp).scalar() or f"?{rp}"
        nit = terceros[rp]
        fecha = _fecha_de(f.get("fechaCubo"))
        if fecha is None:
            am = _entero(f.get("anoMes"))
            fecha = date(am // 100, am % 100, 1) if am and 1 <= am % 100 <= 12 else _hoy()
        fila = db.query(CompraSiesa).filter(CompraSiesa.id_item == id_item, CompraSiesa.nit == nit).first()
        if fila is None:
            db.add(CompraSiesa(id_item=id_item, nit=nit, ultima_compra=fecha))
            db.flush()
        elif fecha > fila.ultima_compra:
            fila.ultima_compra = fecha


def _guardar_ventas(db, tarea: dict, filas: list[dict], primera: bool, cache: dict) -> None:
    from app.models.integracion import ProductoDelErp, VentaDelErp

    sede = tarea["sede"]
    desde, hasta = _fecha_de(tarea["desde"]), _fecha_de(tarea["hasta"])
    if primera:
        db.query(VentaDelErp).filter(VentaDelErp.origen == "siesa", VentaDelErp.sede == sede,
                                     VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta).delete(synchronize_session=False)
        db.flush()
    habitual: dict[str, tuple[str, str]] = {}
    ahora = _ahora()
    for f in filas:
        if str(f.get("idCo") or "").strip() not in ("", tarea["co"]):
            continue
        fecha = _fecha_de(f.get("idFecha"))
        if fecha is None or not desde <= fecha <= hasta:
            continue
        rowid_ext = _entero(f.get("rowidItemExt"))
        id_item = _item_de_extension(db, cache, rowid_ext) or (f"?ext{rowid_ext}" if rowid_ext is not None else None)
        if not id_item:
            continue
        if id_item not in habitual:
            p = (db.query(ProductoDelErp.nit_proveedor, ProductoDelErp.nit_normalizado)
                 .filter(ProductoDelErp.id_externo == id_item, ProductoDelErp.origen == "siesa").first())
            habitual[id_item] = ((p[0] or "") if p else "", (p[1] or "") if p else "")
        nit_texto, nit = habitual[id_item]
        bruta = _numero(f.get("vlrBrutoVenta"))
        dscto = _numero(f.get("vlrDsctoVenta"))
        dev = _numero(f.get("vlrBrutoDev")) - _numero(f.get("vlrDsctoDev"))
        unidades = _numero(f.get("cant1Venta")) - _numero(f.get("cant1Dev"))
        fila = (db.query(VentaDelErp).filter(VentaDelErp.sede == sede, VentaDelErp.fecha == fecha,
                                             VentaDelErp.nit_normalizado == nit, VentaDelErp.id_producto == id_item).first())
        if fila is not None and fila.origen != "siesa":
            # Una venta de la API con la misma clave: con Siesa conectado, manda Siesa.
            fila.origen = "siesa"
            fila.valor_cop = fila.venta_bruta = fila.descuentos = fila.devoluciones = 0.0
            fila.unidades = 0.0
            fila.llave = None
        if fila is None:
            fila = VentaDelErp(sede=sede, fecha=fecha, nit_proveedor=nit_texto or "", nit_normalizado=nit,
                               id_producto=id_item, valor_cop=0.0, venta_bruta=0.0, descuentos=0.0,
                               devoluciones=0.0, unidades=0.0, origen="siesa", llave=None, recibido_en=ahora)
            db.add(fila)
        fila.venta_bruta = float(fila.venta_bruta or 0) + bruta
        fila.descuentos = float(fila.descuentos or 0) + dscto
        fila.devoluciones = float(fila.devoluciones or 0) + dev
        fila.valor_cop = fila.venta_bruta - fila.descuentos - fila.devoluciones
        fila.unidades = float(fila.unidades or 0) + unidades
        fila.recibido_en = ahora
        db.flush()


def _marcar_dias(db, co: str, desde: date, hasta: date) -> None:
    from app.models.siesa import DiaLeidoSiesa

    ahora = _ahora()
    d = desde
    while d <= hasta:
        fila = db.query(DiaLeidoSiesa).filter(DiaLeidoSiesa.id_co == co, DiaLeidoSiesa.fecha == d).first()
        if fila is None:
            db.add(DiaLeidoSiesa(id_co=co, fecha=d, leido_en=ahora))
        else:
            fila.leido_en = ahora
        d += timedelta(days=1)
    db.flush()


def _guardar_error(lectura, e: ErrorDeSiesa, ambiente: str | None) -> None:
    lectura.error = json.dumps(e.para_persona(ambiente), ensure_ascii=False)
    lectura.error_en = _ahora()


def correr(db, cliente: ClienteSiesa, ambiente: str, *, segundos: float = SEGUNDOS_POR_VUELTA,
           paginas: int = PAGINAS_POR_VUELTA) -> dict:
    """UNA vuelta de lectura sobre la base del cliente (``db``): sigue donde
    quedó la anterior o arranca una nueva, hasta terminar o hasta los topes.
    Cada página se guarda con su avance en la misma transacción. Devuelve
    ``{"terminada": bool, "paginas": n, "error": tipo|None}``."""
    lectura = _lectura(db)
    marcas = _marcas(lectura)
    plan = None
    if lectura.cursor:
        try:
            plan = json.loads(lectura.cursor)
        except ValueError:
            plan = None
    if not plan:
        plan = _plan(db, marcas)
        lectura.empezada_en = _ahora()
    lectura.cursor = json.dumps(plan)
    db.commit()
    inicio = time.monotonic()
    hechas = 0
    cache: dict = {}
    etapas = plan["etapas"]
    while plan["i"] < len(etapas):
        if hechas >= paginas or time.monotonic() - inicio >= segundos:
            lectura.cursor = json.dumps(plan)
            db.commit()
            log.warning("Siesa (%s): lectura a medias, sigue en la próxima vuelta (%d páginas)", cliente.etiqueta, hechas)
            return {"terminada": False, "paginas": hechas, "error": None}
        etapa = etapas[plan["i"]]
        clave = etapa["clave"]
        pagina = int(plan.get("pagina") or 1)
        if clave == "compras" and pagina == 1:
            lectura.compras_ok = 0
        try:
            filas, hay_mas = cliente.pagina(clave, pagina, etapa.get("parametros", ""))
        except ErrorDeSiesa as e:
            log.warning("Siesa (%s): %s página %d: %s %s", cliente.etiqueta, CONSULTAS[clave][0], pagina, e.tipo,
                        e.tecnico)
            db.rollback()
            lectura = _lectura(db)
            if clave == "compras":
                # Sin compras no se sabe qué productos son de un solo proveedor:
                # se sigue con las ventas, pero el corte no se propone.
                lectura.compras_ok = 0
                lectura.compras_error = json.dumps(e.para_persona(ambiente), ensure_ascii=False)
                plan["i"] += 1
                plan["pagina"] = 1
                lectura.cursor = json.dumps(plan)
                db.commit()
                continue
            _guardar_error(lectura, e, ambiente)
            lectura.cursor = json.dumps(plan)
            db.commit()
            return {"terminada": False, "paginas": hechas, "error": e.tipo}
        hechas += 1
        if clave == "centros":
            _guardar_centros(db, filas)
        elif clave == "terceros":
            _guardar_terceros(db, filas)
        elif clave == "items":
            _guardar_items(db, filas)
        elif clave == "extensiones":
            _guardar_extensiones(db, filas)
        elif clave == "compras":
            _guardar_compras(db, filas, cache)
        elif clave == "ventas":
            _guardar_ventas(db, etapa, filas, pagina == 1, cache)
        if hay_mas and filas:
            plan["pagina"] = pagina + 1
        else:
            if clave == "ventas":
                _marcar_dias(db, etapa["co"], _fecha_de(etapa["desde"]), _fecha_de(etapa["hasta"]))
            else:
                marcas[clave] = plan["hoy"]
                lectura.marcas = json.dumps(marcas)
                if clave == "compras":
                    lectura.compras_ok = 1
                    lectura.compras_error = None
            plan["i"] += 1
            plan["pagina"] = 1
        lectura.cursor = json.dumps(plan)
        db.commit()
    lectura.cursor = None
    lectura.terminada_en = _ahora()
    lectura.ultimo_dia_nocturno = _fecha_de(plan["hoy"])
    lectura.error = None
    lectura.error_en = None
    from sqlalchemy import func

    from app.models.integracion import ProductoDelErp

    lectura.productos_leidos = db.query(func.count(ProductoDelErp.id)).filter(ProductoDelErp.origen == "siesa").scalar()
    db.commit()
    return {"terminada": True, "paginas": hechas, "error": None}


def leer(slug: str, *, segundos: float = SEGUNDOS_POR_VUELTA, paginas: int = PAGINAS_POR_VUELTA) -> dict:
    """Una vuelta de lectura de UN supermercado, con candado: si ya hay una
    corriendo (acá o en otra instancia), ésta no hace nada y lo dice."""
    from app.clientes import buscar, sesion_de_paso, sesion_registro
    from app.services.integracion_erp import _fila_del_cliente
    from app.services.lider import ser_lider

    with ser_lider(f"siesa:{slug}") as soy:
        if not soy:
            return {"leyo": False, "motivo": "ya_leyendo"}
        with _leyendo_candado:
            _leyendo.add(slug)
        try:
            reg = sesion_registro()
            try:
                fila = conexion_de(reg, _fila_del_cliente(reg, slug))
                ambiente = fila.ambiente if fila is not None else None
                cliente_http = None
                error = None
                if fila is not None:
                    try:
                        cliente_http = cliente_para(fila, etiqueta=slug)
                    except ErrorDeSiesa as e:
                        error = e
            finally:
                reg.close()
            if fila is None:
                return {"leyo": False, "motivo": "sin_conexion"}
            cliente = buscar(slug)
            if cliente is None:
                return {"leyo": False, "motivo": "sin_cliente"}
            with sesion_de_paso(cliente) as db:
                if error is not None:
                    lectura = _lectura(db)
                    _guardar_error(lectura, error, ambiente)
                    db.commit()
                    return {"leyo": False, "motivo": error.tipo}
                with cliente_http:
                    r = correr(db, cliente_http, ambiente, segundos=segundos, paginas=paginas)
                return {"leyo": True, **r}
        finally:
            with _leyendo_candado:
                _leyendo.discard(slug)


#: «Leer ahora» corre en un hilo para no bloquear el pedido. Las pruebas lo
#: ponen en falso y leen en el mismo hilo.
EN_HILO = True


def lanzar(slug: str) -> bool:
    """«Leer ahora»: ``False`` si ya hay una lectura de ese supermercado."""
    if leyendo(slug):
        return False

    def correr_en_hilo():
        try:
            leer(slug)
        except Exception:  # noqa: BLE001
            log.exception("Siesa (%s): la lectura pedida a mano falló", slug)

    if EN_HILO:
        threading.Thread(target=correr_en_hilo, name=f"siesa-{slug}", daemon=True).start()
    else:
        correr_en_hilo()
    return True


def toca_leer(db) -> bool:
    """¿La vuelta de esta noche tiene que leer? Una vez por día (de Colombia),
    o si la última quedó a medias."""
    lectura = _lectura(db)
    return bool(lectura.cursor) or lectura.ultimo_dia_nocturno is None or lectura.ultimo_dia_nocturno < _hoy()


def leer_los_que_toquen(parar=lambda: False) -> int:
    """La vuelta de mantenimiento: lee a cada supermercado conectado al que le
    toque (plan pago, activo, no degradado). Cada uno en su try."""
    if not encendido():
        return 0
    from app.clientes import buscar, esta_degradado, sesion_de_paso, sesion_registro
    from app.models.siesa import ConexionSiesa
    from app.plan import es_gratis

    reg = sesion_registro()
    try:
        slugs = [f.cliente_slug for f in reg.query(ConexionSiesa).order_by(ConexionSiesa.id).all()]
    finally:
        reg.close()
    leidos = 0
    for slug in slugs:
        if parar():
            break
        try:
            cliente = buscar(slug)
            if cliente is None or esta_degradado(slug) or es_gratis(slug) or not conectado(slug):
                continue
            with sesion_de_paso(cliente) as db:
                if not toca_leer(db):
                    continue
            r = leer(slug)
            leidos += 1
            log.warning("Siesa (%s): vuelta de la noche: %s", slug, {k: v for k, v in r.items() if k != "leyo"})
        except Exception:  # noqa: BLE001
            log.exception("Siesa (%s): la lectura de la noche falló", slug)
    return leidos
