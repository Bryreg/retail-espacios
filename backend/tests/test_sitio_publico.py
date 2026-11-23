"""El sitio público servido como HTML: qué contesta cada dirección (2026-11-23).

El build del frontend deja la portada dibujada, una página por contenido, el
cascarón de la aplicación, la página de «no existe» y un mapa
(``dist/publico/rutas.json``). ``app/sitio_publico.py`` lee el mapa y decide.
Lo que se comprueba acá:

* **Códigos de estado de verdad.** Una dirección que no existe contesta 404
  (antes, 200 con el cascarón: un «soft 404»); las de la aplicación siguen
  contestando el cascarón; los enlaces de correo (``/?montar=…``,
  ``/login?invitacion=…``) no se rompen.
* **Nada sale de afuera de ``dist``**, tampoco con el mapa: ni por la
  dirección ni por un mapa que señale afuera.
* **Cabeceras:** ``noindex`` donde toca, caché de un año para ``/assets`` y
  revalidación para el HTML.
* **El dominio propio** (``DOMINIO_CANONICO``): sólo las páginas se redirigen,
  nunca la API, conservando ruta y consulta. Apagado por defecto.
* **``SITIO_URL``** es la única variable de la dirección del sitio.

Casi todo corre sobre un ``dist`` de mentira, así que no depende del build (el
job de backend de CI no construye el frontend). Lo que mira el ``dist`` real
se saltea si no está.
"""
import json
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[2]
DIST = RAIZ / "frontend" / "dist"

PORTADA = "<!doctype html><title>Portada</title><div id=\"root\"><h1>Recabra cada metro.</h1></div>"
CASCARON = "<!doctype html><title>App</title><div id=\"root\"></div>"
NO_EXISTE = "<!doctype html><title>No existe</title>"
GLOSARIO = "<!doctype html><title>Glosario</title><h1>Glosario</h1>"
GUIA = "<!doctype html><title>Guía</title><h1>Guía</h1>"


@pytest.fixture(autouse=True)
def _entorno_de_prueba(monkeypatch, tmp_path):
    """Estas pruebas montan el sitio sobre una app suelta, sin el fixture
    ``client``: para poder importar ``app.main`` solas (sin depender de que otra
    prueba haya dejado el entorno puesto) declaran que esto es una prueba y
    apuntan la base a un archivo descartable que nunca se abre."""
    import os

    if not os.getenv("ENV"):
        monkeypatch.setenv("ENV", "test")
    if not os.getenv("JWT_SECRET"):
        monkeypatch.setenv("JWT_SECRET", "test-secret")
    if not os.getenv("DATABASE_URL"):
        monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path / 'sin-usar.db'}")


def _armar(tmp_path, mapa=None, con_video=False):
    """Un ``dist`` de mentira con el mapa que deja el build."""
    dist = tmp_path / "frontend" / "dist"
    (dist / "assets").mkdir(parents=True)
    (dist / "publico").mkdir()
    (dist / "index.html").write_text(PORTADA)
    (dist / "robots.txt").write_text("User-agent: *\n")
    (dist / "sitemap.xml").write_text("<urlset/>")
    (dist / "llms.txt").write_text("# RECABRA\n")
    (dist / "og-recabra.png").write_bytes(b"\x89PNG")
    (dist / "assets" / "app-abc123.js").write_text("console.log(1)")
    (dist / "publico" / "app.html").write_text(CASCARON)
    (dist / "publico" / "404.html").write_text(NO_EXISTE)
    (dist / "publico" / "glosario.html").write_text(GLOSARIO)
    (dist / "publico" / "guia--espacios.html").write_text(GUIA)
    (dist / "publico" / "glosario.md").write_text("# Glosario\n")
    if con_video:
        (dist / "video").mkdir()
        (dist / "video" / "recabra-como-funciona.mp4").write_bytes(b"0123456789" * 100)
    # Lo que NO tiene que salir nunca.
    (tmp_path / "frontend" / "secreto.txt").write_text("CLAVE")
    (tmp_path / "base.db").write_bytes(b"SQLite format 3\x00datos")
    if mapa is None:
        mapa = {
            "version": 1,
            "sitio": "https://retail-espacios.onrender.com",
            "portada": "index.html",
            "cascaron": "publico/app.html",
            "no_encontrada": "publico/404.html",
            "publicas": {
                "/glosario": "publico/glosario.html",
                "/guia/espacios": "publico/guia--espacios.html",
            },
            "textos": {"/glosario.md": "publico/glosario.md"},
            "app": ["login", "contratos", "plano", "plataforma", "politica-datos"],
            "app_indexables": ["politica-datos"],
        }
    if mapa is not False:
        (dist / "publico" / "rutas.json").write_text(json.dumps(mapa))
    return dist


def _cliente(dist):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient
    from app.main import montar_spa

    app = FastAPI()
    montar_spa(app, dist)
    return TestClient(app, follow_redirects=False)


@pytest.fixture()
def sitio(tmp_path):
    return _cliente(_armar(tmp_path)), tmp_path


# ─── Qué sale para cada dirección ────────────────────────────────────────────

def test_la_portada_las_paginas_y_el_cascaron(sitio):
    c, _ = sitio
    assert c.get("/").text == PORTADA
    assert c.get("/index.html").text == PORTADA
    assert c.get("/glosario").text == GLOSARIO
    assert c.get("/guia/espacios").text == GUIA
    for ruta in ("/login", "/login?invitacion=abc", "/contratos", "/plano/3d",
                 "/plano/muebles/nuevo", "/plataforma/clientes/alguien/informe", "/politica-datos"):
        r = c.get(ruta)
        assert r.status_code == 200, ruta
        assert r.text == CASCARON, f"{ruta} no devuelve el cascarón de la aplicación"


@pytest.mark.parametrize("ruta", ["/?montar=PUN-04&t=token", "/?guia=7&t=token", "/?montaje=1"])
def test_los_enlaces_de_correo_caen_en_la_raiz_y_siguen_llegando(sitio, ruta):
    """El de montaje y el de la guía apuntan a ``/`` con su token en la
    consulta: contesta la raíz (la aplicación decide en el navegador)."""
    c, _ = sitio
    r = c.get(ruta)
    assert r.status_code == 200 and 'id="root"' in r.text


@pytest.mark.parametrize("ruta", [
    "/no-existe", "/glosarios", "/guia", "/guia/otra-cosa", "/glosario/algo",
    "/wp-login.php", "/.env", "/favicon.ico", "/publico/app.html", "/publico/rutas.json",
    "/publico/glosario.html", "/logins",
])
def test_lo_que_no_existe_contesta_404_de_verdad(sitio, ruta):
    c, _ = sitio
    r = c.get(ruta)
    assert r.status_code == 404, f"{ruta} → {r.status_code}: un «soft 404»"
    assert r.text == NO_EXISTE
    assert r.headers["x-robots-tag"] == "noindex"
    assert "CLAVE" not in r.text


def test_la_api_desconocida_sigue_siendo_404_en_json(sitio):
    c, _ = sitio
    for ruta in ("/api/no-existe", "/api"):
        r = c.get(ruta)
        assert r.status_code == 404
        assert r.headers["content-type"].startswith("application/json")


def test_una_sola_direccion_por_pagina(sitio):
    """``/glosario/`` no es otra página: redirige a la que no termina en barra."""
    c, _ = sitio
    r = c.get("/glosario/")
    assert r.status_code == 301 and r.headers["location"] == "/glosario"


def test_head_contesta_como_get(sitio):
    """Hay rastreadores y verificadores de enlaces que preguntan con HEAD;
    antes recibían 405."""
    c, _ = sitio
    assert c.head("/").status_code == 200
    assert c.head("/glosario").status_code == 200
    assert c.head("/no-existe").status_code == 404
    assert c.head("/robots.txt").status_code == 200
    # Pero HEAD sobre la API sigue sin llegar a ningún lado (405, como siempre).
    assert c.head("/api/lo-que-sea").status_code == 405
    assert c.head("/api").status_code == 405


def test_los_archivos_de_la_raiz_y_el_markdown(sitio):
    c, _ = sitio
    assert c.get("/robots.txt").text.startswith("User-agent")
    assert c.get("/sitemap.xml").headers["content-type"].startswith(("application/xml", "text/xml"))
    md = c.get("/glosario.md")
    assert md.status_code == 200 and md.text.startswith("# Glosario")
    assert md.headers["content-type"].startswith("text/markdown")
    assert md.headers["x-robots-tag"] == "noindex"
    assert c.get("/llms.txt").headers["x-robots-tag"] == "noindex"
    assert c.get("/assets/app-abc123.js").text == "console.log(1)"


# ─── Cabeceras ───────────────────────────────────────────────────────────────

def test_noindex_en_la_app_y_no_en_lo_publico(sitio):
    c, _ = sitio
    for ruta in ("/login", "/contratos", "/plano/3d", "/plataforma"):
        assert c.get(ruta).headers.get("x-robots-tag") == "noindex", ruta
    for ruta in ("/", "/glosario", "/guia/espacios", "/politica-datos"):
        assert "x-robots-tag" not in c.get(ruta).headers, ruta


def test_el_html_se_revalida_y_lo_demas_se_guarda(sitio):
    c, _ = sitio
    for ruta in ("/", "/glosario", "/login", "/no-existe"):
        assert c.get(ruta).headers["cache-control"] == "no-cache", ruta
    assert c.get("/robots.txt").headers["cache-control"] == "public, max-age=3600"
    assert c.get("/og-recabra.png").headers["cache-control"] == "public, max-age=86400"
    # Y el HTML trae con qué revalidar.
    primera = c.get("/glosario")
    assert primera.headers.get("etag")
    assert c.get("/glosario", headers={"If-None-Match": primera.headers["etag"]}).status_code == 304


def test_el_cache_de_los_archivos_con_hash():
    from app.sitio_publico import CACHE_INMUTABLE, cache_de_estaticos

    assert cache_de_estaticos("/assets/index-abc.js", 200) == CACHE_INMUTABLE
    assert cache_de_estaticos("/assets/index-abc.js", 304) == CACHE_INMUTABLE
    assert "immutable" in CACHE_INMUTABLE and "31536000" in CACHE_INMUTABLE
    # Un 404 guardado un año sería un archivo que no vuelve nunca.
    assert cache_de_estaticos("/assets/no-esta.js", 404) is None
    assert cache_de_estaticos("/api/health", 200) is None
    assert cache_de_estaticos("/", 200) is None
    assert cache_de_estaticos("/video/recabra-como-funciona.mp4", 206) == "public, max-age=86400"


def test_los_assets_salen_con_cache_de_un_anio_en_la_app_de_verdad(client):
    """La cabecera la pone el middleware de ``main.py``: se comprueba ahí."""
    if not (DIST / "assets").is_dir():
        pytest.skip("HUECO: no hay frontend/dist en esta copia.")
    archivo = next(p for p in (DIST / "assets").iterdir() if p.suffix == ".js")
    r = client.get(f"/assets/{archivo.name}")
    assert r.status_code == 200
    assert r.headers["cache-control"] == "public, max-age=31536000, immutable"
    assert client.get("/assets/no-existe-xyz.js").headers.get("cache-control") != "public, max-age=31536000, immutable"


# ─── El video ────────────────────────────────────────────────────────────────

def test_el_video_se_sirve_por_rangos_si_esta(tmp_path):
    """Un ``<video>`` pide por rangos para adelantar (Safari no reproduce sin eso)."""
    c = _cliente(_armar(tmp_path, con_video=True))
    r = c.get("/video/recabra-como-funciona.mp4", headers={"Range": "bytes=0-99"})
    assert r.status_code == 206
    assert len(r.content) == 100
    assert r.headers["content-range"].startswith("bytes 0-99/")


def test_sin_video_la_direccion_no_existe(sitio):
    c, _ = sitio
    assert c.get("/video/recabra-como-funciona.mp4").status_code == 404


# ─── Nada de afuera de dist ──────────────────────────────────────────────────

ATAQUES = [
    "/%2e%2e/secreto.txt", "/%2e%2e/%2e%2e/base.db", "/..%2fsecreto.txt", "/..%2f..%2fbase.db",
    "//etc/hostname", "/%2Fetc%2Fhostname", "/publico/..%2f..%2fsecreto.txt",
    "/glosario/..%2f..%2f..%2fsecreto.txt", "/glosario.md/..%2f..%2f..%2fsecreto.txt",
    "/login/..%2f..%2f..%2fsecreto.txt", "/assets/..%2f..%2fsecreto.txt",
]


@pytest.mark.parametrize("ruta", ATAQUES)
def test_con_el_mapa_tampoco_sale_nada_de_afuera(sitio, ruta):
    c, _ = sitio
    r = c.get(ruta)
    assert b"CLAVE" not in r.content
    assert b"SQLite format 3" not in r.content
    assert b"root:" not in r.content
    if r.status_code == 200:
        assert r.content.startswith(b"<!doctype html>"), f"{ruta} sirvió otra cosa que una página"


def test_un_mapa_que_senala_afuera_no_sirve_ese_archivo(tmp_path):
    """El mapa lo escribe el build, pero uno roto o manipulado no tiene por qué
    poder señalar afuera de ``dist``."""
    dist = _armar(tmp_path, mapa={
        "sitio": "https://x.example",
        "portada": "index.html",
        "cascaron": "publico/app.html",
        "no_encontrada": "../secreto.txt",
        "publicas": {
            "/glosario": "publico/glosario.html",
            "/robo": "../secreto.txt",
            "/robo-absoluto": str(tmp_path / "frontend" / "secreto.txt"),
            "/base": "../../base.db",
        },
        "textos": {"/robo.md": "../secreto.txt"},
        "app": ["login"],
    })
    c = _cliente(dist)
    for ruta in ("/robo", "/robo-absoluto", "/base", "/robo.md", "/no-existe"):
        r = c.get(ruta)
        assert r.status_code == 404, ruta
        assert b"CLAVE" not in r.content and b"SQLite" not in r.content
    assert c.get("/glosario").text == GLOSARIO


def test_un_mapa_sin_portada_o_ilegible_deja_todo_como_antes(tmp_path):
    for mapa in ({"portada": "../secreto.txt", "cascaron": "publico/app.html"}, {"cascaron": "publico/app.html"}):
        dist = _armar(tmp_path / str(len(mapa)), mapa=mapa)
        c = _cliente(dist)
        assert c.get("/cualquier-cosa").text == PORTADA
    dist = _armar(tmp_path / "roto", mapa=False)
    (dist / "publico" / "rutas.json").write_text("{esto no es json")
    assert _cliente(dist).get("/cualquier-cosa").text == PORTADA


def test_sin_mapa_el_spa_se_sirve_como_siempre(tmp_path):
    """Un ``dist`` construido antes de este cambio: ``index.html`` para todo."""
    c = _cliente(_armar(tmp_path, mapa=False))
    for ruta in ("/", "/login", "/contratos", "/no-existe"):
        r = c.get(ruta)
        assert r.status_code == 200 and r.text == PORTADA, ruta
    assert c.get("/robots.txt").text.startswith("User-agent")


# ─── La dirección del sitio y el dominio propio ──────────────────────────────

def test_sitio_url_es_la_unica_variable(monkeypatch):
    from app import sitio_publico
    from app.services import mailer

    monkeypatch.delenv("SITIO_URL", raising=False)
    monkeypatch.delenv("APP_URL", raising=False)
    assert sitio_publico.sitio_url() == "https://retail-espacios.onrender.com"
    assert mailer.app_base_url() == "https://retail-espacios.onrender.com"
    # El nombre de antes se sigue aceptando…
    monkeypatch.setenv("APP_URL", "https://viejo.example/")
    assert mailer.app_base_url() == "https://viejo.example"
    # …pero manda `SITIO_URL`, y los correos salen con ella.
    monkeypatch.setenv("SITIO_URL", "https://www.recabra.example/")
    assert sitio_publico.sitio_url() == "https://www.recabra.example"
    assert mailer.app_base_url() == "https://www.recabra.example"


def test_sin_dominio_canonico_no_se_redirige_nada(monkeypatch):
    from app.sitio_publico import redireccion_de_dominio

    monkeypatch.delenv("DOMINIO_CANONICO", raising=False)
    assert redireccion_de_dominio("GET", "retail-espacios.onrender.com", "/", "") is None


def test_el_dominio_viejo_pasa_al_nuevo_con_ruta_y_consulta(monkeypatch):
    from app.sitio_publico import redireccion_de_dominio as r

    monkeypatch.setenv("DOMINIO_CANONICO", "www.recabra.example")
    monkeypatch.delenv("DOMINIOS_VIEJOS", raising=False)
    viejo = "retail-espacios.onrender.com"
    assert r("GET", viejo, "/", "") == "https://www.recabra.example/"
    assert r("HEAD", viejo, "/glosario", "") == "https://www.recabra.example/glosario"
    # Los enlaces que ya están en la bandeja de alguien: con su token.
    assert r("GET", viejo, "/", "montar=PUN-04&t=abc.def") == "https://www.recabra.example/?montar=PUN-04&t=abc.def"
    assert r("GET", viejo, "/login", "invitacion=XYZ") == "https://www.recabra.example/login?invitacion=XYZ"
    assert r("GET", viejo.upper(), "/contratos", "") == "https://www.recabra.example/contratos"
    assert r("GET", viejo + ":443", "/", "") == "https://www.recabra.example/"
    # Lo que no es una página no se toca.
    for ruta in ("/api/health", "/api/health/ready", "/api/montaje/mi-espacio", "/api",
                 "/assets/index-abc.js", "/video/recabra-como-funciona.mp4"):
        assert r("GET", viejo, ruta, "") is None, ruta
    # Un POST redirigido pierde el cuerpo: nunca.
    assert r("POST", viejo, "/", "") is None
    # El dominio nuevo, el chequeo de salud de Render, localhost y las pruebas: tal cual.
    for host in ("www.recabra.example", "localhost:8000", "127.0.0.1:8000", "testserver", "10.0.0.7", ""):
        assert r("GET", host, "/", "") is None, host


def test_los_dominios_viejos_se_pueden_listar(monkeypatch):
    from app.sitio_publico import redireccion_de_dominio as r

    monkeypatch.setenv("DOMINIO_CANONICO", "https://www.recabra.example/")
    monkeypatch.setenv("DOMINIOS_VIEJOS", "retail-espacios.onrender.com, recabra.example")
    assert r("GET", "recabra.example", "/precios", "") == "https://www.recabra.example/precios"
    assert r("GET", "retail-espacios.onrender.com", "/", "") == "https://www.recabra.example/"
    assert r("GET", "otro.example", "/", "") is None


def test_un_dominio_canonico_mal_escrito_no_redirige(monkeypatch):
    from app.sitio_publico import redireccion_de_dominio as r

    for malo in ("no es un dominio", "https://", "ejemplo.com/ruta?x=1", "evil.example\r\nSet-Cookie: x=1"):
        monkeypatch.setenv("DOMINIO_CANONICO", malo)
        assert r("GET", "retail-espacios.onrender.com", "/", "") is None, malo


def test_la_redireccion_en_la_app_de_verdad(client, monkeypatch):
    """Por el middleware de ``main.py``: el 301 sale con las cabeceras de
    seguridad, y la API contesta por el dominio viejo como siempre."""
    monkeypatch.setenv("DOMINIO_CANONICO", "www.recabra.example")
    viejo = {"host": "retail-espacios.onrender.com"}
    r = client.get("/login?invitacion=abc", headers=viejo, follow_redirects=False)
    assert r.status_code == 301
    assert r.headers["location"] == "https://www.recabra.example/login?invitacion=abc"
    assert "Content-Security-Policy" in r.headers and r.headers.get("X-Frame-Options") == "DENY"
    r = client.get("/?montar=PUN-04&t=tok.en", headers=viejo, follow_redirects=False)
    assert r.headers["location"] == "https://www.recabra.example/?montar=PUN-04&t=tok.en"
    # La API y el chequeo de salud no se redirigen.
    assert client.get("/api/health", headers=viejo, follow_redirects=False).status_code == 200
    assert client.post("/api/auth/login", json={"password": "x"}, headers=viejo,
                       follow_redirects=False).status_code != 301
    # Por el dominio nuevo, nada.
    assert client.get("/api/health", headers={"host": "www.recabra.example"},
                      follow_redirects=False).status_code == 200


def test_apagado_por_defecto_en_la_app_de_verdad(client, monkeypatch):
    monkeypatch.delenv("DOMINIO_CANONICO", raising=False)
    r = client.get("/api/health", headers={"host": "retail-espacios.onrender.com"}, follow_redirects=False)
    assert r.status_code == 200


def test_una_copia_de_prueba_no_se_indexa(client, monkeypatch):
    """``NO_INDEXAR=1`` (staging): toda respuesta sale con ``noindex``. Sin la
    variable —producción—, la portada no lo lleva."""
    monkeypatch.delenv("NO_INDEXAR", raising=False)
    assert "noindex" not in client.get("/api/health").headers.get("x-robots-tag", "")
    monkeypatch.setenv("NO_INDEXAR", "1")
    assert client.get("/api/health").headers["x-robots-tag"] == "noindex, nofollow"
    if (DIST / "index.html").is_file():
        assert client.get("/").headers["x-robots-tag"] == "noindex, nofollow"
    monkeypatch.setenv("NO_INDEXAR", "0")
    assert "x-robots-tag" not in client.get("/api/health").headers


# ─── IndexNow ────────────────────────────────────────────────────────────────

def test_la_llave_de_indexnow_se_sirve_solo_si_esta_configurada(tmp_path, monkeypatch):
    dist = _armar(tmp_path)
    monkeypatch.delenv("INDEXNOW_KEY", raising=False)
    assert _cliente(dist).get("/abcdef1234567890.txt").status_code == 404
    monkeypatch.setenv("INDEXNOW_KEY", "abcdef1234567890")
    c = _cliente(dist)
    r = c.get("/abcdef1234567890.txt")
    assert r.status_code == 200 and r.text == "abcdef1234567890"
    assert c.get("/otra-llave-0000.txt").status_code == 404
    # Una llave con forma rara no abre ninguna dirección.
    monkeypatch.setenv("INDEXNOW_KEY", "../secreto")
    assert _cliente(dist).get("/../secreto.txt").status_code in (404, 200)
    assert b"CLAVE" not in _cliente(dist).get("/%2e%2e/secreto.txt").content


# ─── El mapa de verdad, contra el código del frontend ────────────────────────

def _rutas_del_build():
    archivo = RAIZ / "frontend" / "scripts" / "sitio" / "rutas.mjs"
    import re

    texto = archivo.read_text("utf-8")
    bloque = re.search(r"RUTAS_DE_LA_APP\s*=\s*\[(.*?)\]", texto, re.S).group(1)
    return set(re.findall(r'"([a-z0-9-]+)"', bloque))


def test_toda_ruta_de_la_aplicacion_esta_en_la_lista_del_servidor():
    """Si una pantalla con dirección propia no está en la lista, quien la
    recarga recibe «no existe». Se leen las rutas de ``modulos.ts`` y de
    ``App.tsx`` y se comparan con ``scripts/sitio/rutas.mjs``."""
    import re

    lista = _rutas_del_build()
    src = RAIZ / "frontend" / "src"
    modulos = (src / "modulos.ts").read_text("utf-8")
    app = (src / "App.tsx").read_text("utf-8")
    usadas = set()
    bloque = re.search(r"RUTA_DE[^=]*=\s*\{(.*?)\};", modulos, re.S).group(1)
    usadas |= {m.split("/")[1] for m in re.findall(r'"(/[a-z0-9/-]*)"', bloque) if m != "/"}
    usadas |= {m.split("/")[1] for m in re.findall(r'path="(/[a-zA-Z0-9/:*-]*)"', app) if m.strip("/*")}
    usadas |= {m.split("/")[1] for m in re.findall(r'pathname === "(/[a-z0-9-]+)"', app) if m != "/index.html"}
    usadas.add("login")   # `/login` no es una <Route>: es «cualquier otra ruta sin sesión»
    assert usadas, "no se encontró ninguna ruta: cambió la forma de `modulos.ts` o de `App.tsx`"
    faltan = usadas - lista
    assert not faltan, (
        f"rutas de la aplicación que el servidor contestaría con 404: {sorted(faltan)}. "
        "Agregalas a RUTAS_DE_LA_APP en frontend/scripts/sitio/rutas.mjs."
    )


@pytest.mark.skipif(not (DIST / "publico" / "rutas.json").is_file(),
                    reason="frontend/dist sin construir con el sitio público")
def test_el_dist_de_verdad_sirve_cada_pagina_con_su_contenido(client):
    mapa = json.loads((DIST / "publico" / "rutas.json").read_text("utf-8"))
    assert set(mapa["app"]) == _rutas_del_build()
    assert len(mapa["publicas"]) >= 5
    titulos = set()
    for ruta in ["/", *mapa["publicas"]]:
        r = client.get(ruta)
        assert r.status_code == 200, ruta
        assert "<h1" in r.text and 'lang="es-CO"' in r.text, f"{ruta} no llega dibujada"
        assert f'<link rel="canonical" href="{mapa["sitio"]}{ruta}"' in r.text, f"{ruta} sin canonical"
        assert "application/ld+json" in r.text, f"{ruta} sin datos estructurados"
        titulo = r.text.split("<title>")[1].split("</title>")[0]
        assert titulo not in titulos, f"título repetido: {titulo}"
        titulos.add(titulo)
        # La CSP de siempre: ni un script en línea que se ejecute.
        import re
        ejecutables = [m for m in re.findall(r"<script(?![^>]*\bsrc=)([^>]*)>", r.text)
                       if "application/ld+json" not in m]
        assert not ejecutables, f"{ruta} trae un <script> en línea: {ejecutables}"
    for texto in mapa["textos"]:
        assert client.get(texto).status_code == 200, texto
    r = client.get("/esta-pagina-no-existe")
    assert r.status_code == 404 and "no existe" in r.text.lower()
    for archivo in ("/robots.txt", "/sitemap.xml", "/llms.txt", "/llms-full.txt"):
        assert client.get(archivo).status_code == 200, archivo
