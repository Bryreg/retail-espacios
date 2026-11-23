"""Avisarle a los buscadores que las páginas públicas cambiaron (IndexNow).

    python backend/scripts/indexnow.py https://www.ejemplo.com LA-LLAVE
    python backend/scripts/indexnow.py https://www.ejemplo.com LA-LLAVE --ensayo

IndexNow es el aviso que leen Bing —de donde saca ChatGPT sus resultados de
búsqueda—, Yandex, Seznam y Naver: en vez de esperar a que pasen a rastrear, se
les manda la lista de direcciones que cambiaron. Google no lo usa (a Google se
le manda el sitemap desde Search Console).

Qué hace: baja ``<sitio>/sitemap.xml``, saca las direcciones y las manda en un
solo pedido a ``api.indexnow.org``. No toca ninguna base ni necesita el
entorno del servidor: se corre desde cualquier computador, después de un
despliegue que cambió el contenido público.

Antes, una sola vez: generar la llave (de 8 a 128 letras, números o guiones;
por ejemplo en https://www.bing.com/indexnow/getstarted) y ponerla en Render
como ``INDEXNOW_KEY``. El servidor la publica en ``<sitio>/<llave>.txt``
(`app/sitio_publico.py`), que es como el buscador comprueba que el aviso viene
del dueño del sitio. Este script lo verifica antes de mandar nada.

Sólo usa la biblioteca estándar. No manda datos de nadie: direcciones públicas.
"""
import argparse
import json
import re
import sys
import urllib.error
import urllib.request
from urllib.parse import urlparse

DESTINO = "https://api.indexnow.org/indexnow"
AGENTE = "recabra-indexnow/1.0"


def bajar(url: str) -> str:
    pedido = urllib.request.Request(url, headers={"User-Agent": AGENTE})
    with urllib.request.urlopen(pedido, timeout=30) as r:  # noqa: S310 (https, dirección del propio sitio)
        return r.read().decode("utf-8")


def direcciones_del_sitemap(xml: str, sitio: str) -> list[str]:
    """Las ``<loc>`` del sitemap que son del propio sitio."""
    return [u for u in re.findall(r"<loc>\s*([^<\s]+)\s*</loc>", xml) if u.startswith(sitio + "/") or u == sitio]


def cuerpo_del_aviso(sitio: str, llave: str, direcciones: list[str]) -> dict:
    return {
        "host": urlparse(sitio).netloc,
        "key": llave,
        "keyLocation": f"{sitio}/{llave}.txt",
        "urlList": direcciones,
    }


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Avisa por IndexNow las direcciones del sitemap.")
    p.add_argument("sitio", help="la dirección pública, p. ej. https://www.ejemplo.com")
    p.add_argument("llave", help="la llave de IndexNow (la misma de INDEXNOW_KEY en Render)")
    p.add_argument("--ensayo", action="store_true", help="muestra lo que mandaría y no manda nada")
    a = p.parse_args(argv)

    sitio = a.sitio.rstrip("/")
    if not re.fullmatch(r"https://[a-z0-9.-]+", sitio):
        print("La dirección tiene que ser https://dominio, sin ruta.", file=sys.stderr)
        return 2
    if not re.fullmatch(r"[A-Za-z0-9-]{8,128}", a.llave):
        print("La llave tiene que tener de 8 a 128 letras, números o guiones.", file=sys.stderr)
        return 2

    try:
        publicada = bajar(f"{sitio}/{a.llave}.txt").strip()
    except (urllib.error.URLError, OSError) as e:
        print(f"No se pudo leer {sitio}/{a.llave}.txt ({e}). ¿Está INDEXNOW_KEY puesta en Render y reiniciado el servicio?", file=sys.stderr)
        return 1
    if publicada != a.llave:
        print(f"{sitio}/{a.llave}.txt no contesta la llave: el buscador rechazaría el aviso.", file=sys.stderr)
        return 1

    direcciones = direcciones_del_sitemap(bajar(f"{sitio}/sitemap.xml"), sitio)
    if not direcciones:
        print("El sitemap no trae direcciones de este sitio.", file=sys.stderr)
        return 1
    cuerpo = cuerpo_del_aviso(sitio, a.llave, direcciones)
    print(f"{len(direcciones)} direcciones:")
    for u in direcciones:
        print("  " + u)
    if a.ensayo:
        print("Ensayo: no se mandó nada.")
        return 0

    pedido = urllib.request.Request(
        DESTINO, data=json.dumps(cuerpo).encode("utf-8"), method="POST",
        headers={"Content-Type": "application/json; charset=utf-8", "User-Agent": AGENTE},
    )
    try:
        with urllib.request.urlopen(pedido, timeout=30) as r:  # noqa: S310
            print(f"IndexNow contestó {r.status}: aviso recibido.")
            return 0
    except urllib.error.HTTPError as e:
        print(f"IndexNow contestó {e.code}: {e.reason}. (403: la llave no coincide; 422: una dirección no es del sitio.)", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
