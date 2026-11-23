"""El sitio público: qué archivo contesta cada dirección que no es de la API.

Hasta el 2026-11-23 el catch-all del SPA contestaba ``index.html`` con 200 para
CUALQUIER dirección: la portada, ``/login``, ``/contratos`` y también
``/esto-no-existe`` (un «soft 404», que los buscadores castigan). Y ese
``index.html`` era un ``<div id="root"></div>`` vacío, así que un rastreador que
no ejecuta JavaScript —los de la mayoría de los asistentes de IA— no leía nada.

Ahora el build del frontend (``frontend/scripts/sitio/generar.mjs``) deja la
portada ya dibujada, una página de HTML por cada contenido público, el cascarón
vacío de la aplicación, una página de «no existe» y un mapa,
``dist/publico/rutas.json``. Este módulo lee el mapa y decide:

===========================  ===========================================  ======
Dirección                    Qué sale                                     Código
===========================  ===========================================  ======
``/``                        la portada dibujada (``index.html``)         200
una página de contenido      su HTML (``publico/<pagina>.html``)          200
``/<pagina>.md``             la misma página en Markdown                  200
``robots.txt`` y demás       el archivo de la raíz de ``dist``            200
una ruta de la aplicación    el cascarón vacío (``publico/app.html``)     200
cualquier otra               la página de «no existe»                     404
===========================  ===========================================  ======

**Nada de lo que llega en la dirección arma una ruta de disco.** Las páginas se
buscan en el diccionario del mapa (lo escribió el build, no quien pide) y los
archivos sueltos siguen pasando por ``main.archivo_de_la_spa``, que sólo
entrega lo que está directamente en la raíz de ``dist``. Es la misma regla de
la auditoría P0-1 (``tests/test_spa_sin_traversal.py``).

Si el mapa no está —un ``dist`` construido antes de este cambio, o el de
mentira de una prueba—, todo sigue como antes: ``index.html`` para todo.

También vive acá la dirección pública del sitio (``SITIO_URL``), que es UNA
sola variable para los correos, el HTML y el sitemap, y el paso de un dominio
viejo al nuevo (``DOMINIO_CANONICO``), apagado por defecto.
"""
from __future__ import annotations

import json
import logging
import os
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable, Optional

from fastapi.responses import FileResponse, PlainTextResponse, RedirectResponse, Response

logger = logging.getLogger(__name__)

#: La dirección de hoy. La misma que el build usa por defecto
#: (``frontend/scripts/sitio/config.mjs``).
SITIO_URL_POR_DEFECTO = "https://retail-espacios.onrender.com"

#: El dominio del que se viene cuando se configura uno propio.
DOMINIO_VIEJO_POR_DEFECTO = "retail-espacios.onrender.com"

_HOST = re.compile(r"^[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d+)?$")


def sitio_url() -> str:
    """La dirección pública del sitio, sin barra al final.

    ``SITIO_URL`` manda. ``APP_URL`` es el nombre de antes (los correos lo
    leían con ese nombre) y se sigue aceptando para no romper un despliegue que
    ya lo tenga puesto.
    """
    for nombre in ("SITIO_URL", "APP_URL"):
        valor = os.getenv(nombre, "").strip().rstrip("/")
        if valor:
            return valor
    return SITIO_URL_POR_DEFECTO


# ─── El mapa que deja el build ───────────────────────────────────────────────

@dataclass(frozen=True)
class Mapa:
    """Lo que el build dijo que existe. Todas las rutas de archivo ya están
    comprobadas: son archivos de verdad, adentro de ``dist``."""

    sitio: str
    portada: Path
    cascaron: Path
    no_encontrada: Optional[Path]
    publicas: dict = field(default_factory=dict)
    textos: dict = field(default_factory=dict)
    app: frozenset = frozenset()
    app_indexables: frozenset = frozenset()


def _adentro(dist: Path, relativo) -> Optional[Path]:
    """El archivo ``relativo`` del mapa, si es un archivo de verdad adentro de
    ``dist``. El mapa lo escribe el build, pero un mapa roto no tiene por qué
    poder señalar afuera."""
    if not isinstance(relativo, str) or not relativo or relativo.startswith(("/", "\\")):
        return None
    try:
        raiz = dist.resolve()
        real = (dist / relativo).resolve()
    except (OSError, RuntimeError):
        return None
    if raiz not in real.parents or not real.is_file():
        return None
    return real


def cargar_mapa(dist: Path) -> Optional[Mapa]:
    """Lee ``dist/publico/rutas.json``. ``None`` si no está o no sirve: el
    servidor sigue entonces con el comportamiento de antes."""
    archivo = dist / "publico" / "rutas.json"
    if not archivo.is_file():
        return None
    try:
        crudo = json.loads(archivo.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        logger.warning("El mapa del sitio público no se pudo leer; se sirve el SPA como antes", exc_info=True)
        return None
    portada = _adentro(dist, crudo.get("portada"))
    cascaron = _adentro(dist, crudo.get("cascaron"))
    if portada is None or cascaron is None:
        logger.warning("El mapa del sitio público no trae portada o cascarón; se sirve el SPA como antes")
        return None

    def paginas(clave: str) -> dict:
        salida = {}
        for ruta, relativo in (crudo.get(clave) or {}).items():
            real = _adentro(dist, relativo)
            if isinstance(ruta, str) and ruta.startswith("/") and real is not None:
                salida[ruta] = real
        return salida

    return Mapa(
        sitio=str(crudo.get("sitio") or ""),
        portada=portada,
        cascaron=cascaron,
        no_encontrada=_adentro(dist, crudo.get("no_encontrada")),
        publicas=paginas("publicas"),
        textos=paginas("textos"),
        app=frozenset(str(x) for x in (crudo.get("app") or [])),
        app_indexables=frozenset(str(x) for x in (crudo.get("app_indexables") or [])),
    )


# ─── Qué sale para cada dirección ────────────────────────────────────────────

#: El HTML se revalida siempre (un despliegue nuevo cambia los nombres de los
#: archivos con hash que el HTML nombra); el navegador igual ahorra el cuerpo
#: con el ``ETag`` (304).
CACHE_HTML = "no-cache"
#: Texto que cambia poco y no nombra archivos con hash.
CACHE_TEXTO = "public, max-age=3600"
#: Imágenes de la raíz (la tarjeta compartida, los iconos): un día.
CACHE_IMAGEN = "public, max-age=86400"
#: ``/assets/*``: el nombre lleva el hash del contenido, así que no cambia nunca.
CACHE_INMUTABLE = "public, max-age=31536000, immutable"

_IMAGENES = (".png", ".jpg", ".jpeg", ".svg", ".ico", ".webp")


def _archivo(archivo: Path, **kw) -> FileResponse:
    """Un ``FileResponse`` con el ``ETag`` y el ``Last-Modified`` ya puestos
    (Starlette los calcula recién al mandar si no se le pasa el ``stat``), para
    poder contestar 304 a quien revalida: ver ``sin_cambios``."""
    try:
        return FileResponse(archivo, stat_result=os.stat(archivo), **kw)
    except OSError:
        return FileResponse(archivo, **kw)


def _html(archivo: Path, status: int = 200, indexar: bool = True) -> FileResponse:
    cabeceras = {"Cache-Control": CACHE_HTML}
    if not indexar:
        cabeceras["X-Robots-Tag"] = "noindex"
    return _archivo(archivo, status_code=status, media_type="text/html", headers=cabeceras)


def sin_cambios(si_no_coincide: Optional[str], respuesta: Response) -> Optional[Response]:
    """El 304 para quien ya tiene esa versión (``If-None-Match``).

    El HTML sale con ``no-cache``: el navegador pregunta siempre, y con esto la
    respuesta es una cabecera en vez de la página entera. ``FileResponse`` no lo
    hace solo (``StaticFiles`` sí, y por eso ``/assets`` no pasa por acá).
    """
    etag = respuesta.headers.get("etag")
    if not si_no_coincide or not etag or respuesta.status_code != 200:
        return None
    pedidos = {t.strip().removeprefix("W/") for t in si_no_coincide.split(",")}
    if etag not in pedidos and "*" not in pedidos:
        return None
    conservar = ("etag", "last-modified", "cache-control", "x-robots-tag")
    return Response(status_code=304, headers={k: v for k, v in respuesta.headers.items() if k in conservar})


def _llave_de_indexnow() -> str:
    """La llave de IndexNow (``INDEXNOW_KEY``), si tiene la forma que el
    protocolo pide: de 8 a 128 caracteres entre letras, números y guiones."""
    llave = os.getenv("INDEXNOW_KEY", "").strip()
    return llave if re.fullmatch(r"[A-Za-z0-9-]{8,128}", llave) else ""


def responder(
    mapa: Optional[Mapa],
    dist: Path,
    full_path: str,
    archivo_de_la_raiz: Callable[[Path, str], Path],
) -> Response:
    """La respuesta para ``/<full_path>`` (que ya se sabe que no es de la API).

    ``archivo_de_la_raiz`` es ``main.archivo_de_la_spa``: devuelve el archivo de
    la raíz de ``dist`` que se pidió por su nombre exacto, o ``index.html``.
    """
    indice = dist / "index.html"
    if mapa is None:
        # Un `dist` de antes de este cambio: lo de siempre.
        return FileResponse(archivo_de_la_raiz(dist, full_path))

    llave = _llave_de_indexnow()
    if llave and full_path == f"{llave}.txt":
        return PlainTextResponse(llave, headers={"Cache-Control": CACHE_TEXTO})

    if full_path in ("", "index.html"):
        return _html(mapa.portada)

    ruta = "/" + full_path
    if ruta in mapa.publicas:
        return _html(mapa.publicas[ruta])
    if ruta.endswith("/") and ruta.rstrip("/") in mapa.publicas:
        # Una sola dirección por página: la que no termina en barra.
        return RedirectResponse(ruta.rstrip("/"), status_code=301)
    if ruta in mapa.textos:
        return _archivo(
            mapa.textos[ruta], media_type="text/markdown; charset=utf-8",
            headers={"Cache-Control": CACHE_TEXTO, "X-Robots-Tag": "noindex"},
        )

    suelto = archivo_de_la_raiz(dist, full_path)
    if suelto != indice:
        cabeceras = {"Cache-Control": CACHE_IMAGEN if suelto.suffix.lower() in _IMAGENES else CACHE_TEXTO}
        if suelto.name in ("llms.txt", "llms-full.txt"):
            # Son para los asistentes, no una página más del buscador: sin esto
            # compiten en los resultados con las páginas que resumen.
            cabeceras["X-Robots-Tag"] = "noindex"
        return _archivo(suelto, headers=cabeceras)

    primero = full_path.split("/", 1)[0]
    if primero in mapa.app:
        return _html(mapa.cascaron, indexar=primero in mapa.app_indexables)

    if mapa.no_encontrada is not None:
        return _html(mapa.no_encontrada, status=404, indexar=False)
    return PlainTextResponse("No existe.", status_code=404, headers={"X-Robots-Tag": "noindex"})


def cache_de_estaticos(ruta: str, status: int) -> Optional[str]:
    """El ``Cache-Control`` de ``/assets/*`` y ``/video/*``, que salen de un
    ``StaticFiles`` y no pasan por ``responder``. Sólo para lo que salió bien:
    un 404 guardado un año sería un archivo que no vuelve nunca."""
    if status not in (200, 206, 304):
        return None
    if ruta.startswith("/assets/"):
        return CACHE_INMUTABLE
    if ruta.startswith("/video/"):
        return CACHE_IMAGEN
    return None


# ─── Del dominio viejo al nuevo ──────────────────────────────────────────────

def _hosts(valor: str) -> list:
    salida = []
    for trozo in valor.split(","):
        h = re.sub(r"^https?://", "", trozo.strip().lower()).strip("/")
        if h and _HOST.match(h):
            salida.append(h)
    return salida


def dominio_canonico() -> str:
    """El dominio propio (``DOMINIO_CANONICO``), o vacío: sin redirección."""
    hosts = _hosts(os.getenv("DOMINIO_CANONICO", ""))
    return hosts[0] if hosts else ""


def dominios_viejos() -> frozenset:
    """Desde qué dominios se redirige (``DOMINIOS_VIEJOS``, separados por
    coma). Por defecto, el de Render de hoy. Va por lista, y no «todo lo que no
    sea el nuevo», a propósito: el chequeo de salud de Render, ``localhost`` y
    las pruebas llegan con otros nombres y no se tienen que redirigir."""
    crudo = os.getenv("DOMINIOS_VIEJOS", "").strip()
    return frozenset(_hosts(crudo) if crudo else [DOMINIO_VIEJO_POR_DEFECTO])


#: Lo que NUNCA se redirige aunque llegue por el dominio viejo:
#:  · ``/api``: una llamada de la app a mitad de sesión, un enlace de montaje
#:    que está reportando, el cron de mantenimiento y el chequeo de salud. Un
#:    301 a un POST lo vuelve GET y pierde el cuerpo.
#:  · ``/assets`` y ``/video``: una pestaña abierta antes del cambio pide sus
#:    pedazos por el dominio viejo, y un módulo redirigido a otro origen pide
#:    CORS que no hay. Se sirven donde se pidieron.
_NO_SE_REDIRIGE = ("/api/", "/assets/", "/video/")


def redireccion_de_dominio(metodo: str, host: str, ruta_cruda: str, consulta: str) -> Optional[str]:
    """Adónde mandar (301) un pedido de PÁGINA que llegó por un dominio viejo.

    ``None`` si no hay que redirigir. Conserva la ruta y la consulta tal como
    llegaron: el enlace de un correo viejo (``/?montar=…&t=…``,
    ``/login?invitacion=…``) abre en el dominio nuevo con su token.
    """
    canonico = dominio_canonico()
    if not canonico or metodo not in ("GET", "HEAD"):
        return None
    pedido = (host or "").strip().lower()
    sin_puerto = pedido.rsplit(":", 1)[0] if pedido.rsplit(":", 1)[-1].isdigit() else pedido
    viejos = dominios_viejos()
    if canonico in (pedido, sin_puerto) or not ({pedido, sin_puerto} & viejos):
        return None
    ruta = ruta_cruda or "/"
    if not ruta.startswith("/"):
        return None
    if ruta == "/api" or ruta.startswith(_NO_SE_REDIRIGE):
        return None
    return f"https://{canonico}{ruta}" + (f"?{consulta}" if consulta else "")


def no_indexar() -> bool:
    """``NO_INDEXAR=1``: esta instalación no es la de verdad (staging, una
    copia de prueba) y ningún buscador tiene que guardarla. Toda respuesta sale
    con ``X-Robots-Tag: noindex, nofollow``. Apagado por defecto."""
    return os.getenv("NO_INDEXAR", "").strip().lower() in ("1", "true", "si", "sí", "on")


def avisar_si_no_coincide(mapa: Optional[Mapa]) -> None:
    """Al arrancar: el HTML público lleva la dirección con la que se CONSTRUYÓ.
    Si ``SITIO_URL`` cambió y no se reconstruyó, el canonical, el sitemap y los
    datos estructurados siguen nombrando la dirección vieja."""
    if mapa is None or not mapa.sitio:
        return
    ahora = sitio_url()
    if os.getenv("SITIO_URL", "").strip() and mapa.sitio.rstrip("/") != ahora:
        logger.warning(
            "SITIO_URL=%s pero el sitio público se construyó con %s: hay que reconstruir "
            "(en Render, «Clear build cache & deploy») para que canonical, sitemap y datos "
            "estructurados nombren la dirección nueva.", ahora, mapa.sitio,
        )
    canonico = dominio_canonico()
    if canonico and canonico not in ahora:
        logger.warning("DOMINIO_CANONICO=%s no coincide con SITIO_URL=%s", canonico, ahora)
