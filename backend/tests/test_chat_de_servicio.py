"""El chat de servicio al cliente con adjuntos (decisión del dueño, 2026-11-25).

Lo que estas pruebas fijan:

* **El interruptor**: sin ``CHAT_DE_SERVICIO`` encendido, todas las rutas del
  chat (las del supermercado y las de la consola) contestan 404.
* **Sólo el dueño**: un administrador y un trabajador reciben 403.
* **Aislamiento**: ni los mensajes ni los adjuntos de un supermercado se ven
  desde otro; tampoco una cuenta de cobro ajena se puede asociar.
* **Adjuntos**: PDF, JPG, PNG y WEBP por su contenido (un HTML disfrazado de
  PDF no entra), hasta 5 MB, el nombre saneado, y se sirven como descarga con
  ``nosniff``.
* **El freno por hora**, **sin leer**, **resuelto** y **la reapertura**.
* **Cuenta suspendida**: el dueño escribe igual.
* **Constancia** de lo que lee la operadora, y que llega al reporte de
  transparencia de ESE cliente.
* **Correos** por la cola, sin el texto, con su freno de 30 minutos.
* **Borrar el cliente** borra todo, y quien funda el mismo código no hereda nada.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import pytest

from plan_ayudas import OPERADORA, fundar, miembro, operadora

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 40
HTML = b"<!doctype html><html><body><script>alert(document.cookie)</script></body></html>"


@pytest.fixture()
def chat(monkeypatch):
    monkeypatch.setenv("CHAT_DE_SERVICIO", "1")


@pytest.fixture()
def correos(client, monkeypatch):
    from app.services import mailer

    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to_bg", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    monkeypatch.setattr(mailer, "send_mail_to", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    return enviados


@pytest.fixture()
def escena(client, chat, monkeypatch):
    """La operadora y dos supermercados, cada uno con su dueña."""
    op = operadora(client, monkeypatch)
    ana = fundar(client, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    bea = fundar(client, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    return op, ana, bea


def escribir(client, cabecera, texto="", *, archivo=None, factura_id=None):
    datos = {"texto": texto}
    if factura_id is not None:
        datos["factura_id"] = str(factura_id)
    files = {"archivo": archivo} if archivo is not None else None
    return client.post("/api/clientes/mi-chat/mensajes", headers=cabecera, data=datos, files=files)


def responder(client, op, slug, texto="", *, archivo=None):
    files = {"archivo": archivo} if archivo is not None else None
    return client.post(f"/api/plataforma/mensajes/{slug}", headers=op, data={"texto": texto}, files=files)


def _registro():
    from app.clientes import sesion_registro

    return sesion_registro()


def _contar(modelo_nombre, slug):
    from app.models import chat as m

    modelo = getattr(m, modelo_nombre)
    reg = _registro()
    try:
        return reg.query(modelo).filter(modelo.cliente_slug == slug).count()
    finally:
        reg.close()


# ════════════════════════════════════════════════════════════════════════════
# El interruptor
# ════════════════════════════════════════════════════════════════════════════

def test_apagado_todas_las_rutas_contestan_404(client, monkeypatch):
    monkeypatch.delenv("CHAT_DE_SERVICIO", raising=False)
    op = operadora(client, monkeypatch)
    ana = fundar(client, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    for metodo, ruta, cab in (
        ("get", "/api/clientes/mi-chat", ana), ("get", "/api/clientes/mi-chat/sin-leer", ana),
        ("post", "/api/clientes/mi-chat/mensajes", ana), ("get", "/api/clientes/mi-chat/adjuntos/1", ana),
        ("get", "/api/plataforma/mensajes", op), ("get", "/api/plataforma/mensajes/resumen", op),
        ("get", "/api/plataforma/mensajes/mercadonuevo", op), ("post", "/api/plataforma/mensajes/mercadonuevo", op),
        ("post", "/api/plataforma/mensajes/mercadonuevo/resuelto", op),
        ("get", "/api/plataforma/mensajes/adjuntos/1", op),
    ):
        r = getattr(client, metodo)(ruta, headers=cab)
        assert r.status_code == 404, (ruta, r.status_code)
    # Un administrador y un trabajador, también 404 (no 403): la ruta no existe.
    admin = miembro(client, "mercadonuevo", "beto@mercado.example", "admin")
    trabajador = miembro(client, "mercadonuevo", "tito@mercado.example", "worker")
    for cab in (admin, trabajador):
        assert client.get("/api/clientes/mi-chat", headers=cab).status_code == 404
    # Sin sesión, el 401 de siempre.
    assert client.get("/api/clientes/mi-chat").status_code == 401


@pytest.mark.parametrize("valor,prendido", [
    ("1", True), ("true", True), ("TRUE", True), ("si", True), ("sí", True), ("Sí", True), (" on ", True),
    ("0", False), ("no", False), ("", False), ("yes", False),
])
def test_los_valores_que_lo_encienden(client, monkeypatch, valor, prendido):
    from app.services import chat_de_servicio

    monkeypatch.setenv("CHAT_DE_SERVICIO", valor)
    assert chat_de_servicio.encendido() is prendido


# ════════════════════════════════════════════════════════════════════════════
# Quién puede
# ════════════════════════════════════════════════════════════════════════════

def test_solo_el_duenio_administrador_y_trabajador_no(client, escena):
    _op, ana, _bea = escena
    admin = miembro(client, "mercadonuevo", "beto@mercado.example", "admin")
    trabajador = miembro(client, "mercadonuevo", "tito@mercado.example", "worker")
    assert escribir(client, ana, "Hola").status_code == 200
    for cab in (admin, trabajador):
        assert client.get("/api/clientes/mi-chat", headers=cab).status_code == 403
        assert client.get("/api/clientes/mi-chat/sin-leer", headers=cab).status_code == 403
        assert escribir(client, cab, "Hola").status_code == 403
        assert client.get("/api/clientes/mi-chat/adjuntos/1", headers=cab).status_code == 403


def test_la_consola_es_solo_de_la_operadora(client, escena):
    _op, ana, _bea = escena
    for ruta in ("/api/plataforma/mensajes", "/api/plataforma/mensajes/resumen", "/api/plataforma/mensajes/mercadonuevo"):
        assert client.get(ruta, headers=ana).status_code == 403
    assert responder(client, ana, "mercadonuevo", "hola").status_code == 403


# ════════════════════════════════════════════════════════════════════════════
# Ida y vuelta: sin leer, resuelto y reapertura
# ════════════════════════════════════════════════════════════════════════════

def test_ida_y_vuelta_sin_leer_resuelto_y_reapertura(client, escena, correos):
    op, ana, _bea = escena
    r = escribir(client, ana, "Hola, ¿cómo pago la cuenta de cobro de noviembre?")
    assert r.status_code == 200, r.text
    assert r.json()["propio"] is True and r.json()["autor"] == "cliente"

    assert client.get("/api/plataforma/mensajes/resumen", headers=op).json()["sin_leer"] == 1
    bandeja = client.get("/api/plataforma/mensajes", headers=op).json()
    fila = next(c for c in bandeja["conversaciones"] if c["slug"] == "mercadonuevo")
    assert fila["sin_leer"] == 1 and fila["estado"] == "abierta" and fila["nombre"] == "Mercado Nuevo"
    assert fila["ultimo_texto"].startswith("Hola, ¿cómo pago")

    conv = client.get("/api/plataforma/mensajes/mercadonuevo", headers=op).json()
    assert [m["autor"] for m in conv["mensajes"]] == ["cliente"]
    assert conv["contexto"]["plan"] in ("gratis", "pago") and conv["contexto"]["estado_cuenta"] == "activo"
    assert client.get("/api/plataforma/mensajes/resumen", headers=op).json()["sin_leer"] == 0, "leerla la deja leída"

    assert responder(client, op, "mercadonuevo", "Puedes pagarla desde Ajustes › Cuenta › Cómo pagar.").status_code == 200
    assert client.get("/api/clientes/mi-chat/sin-leer", headers=ana).json() == {"sin_leer": 1}
    suya = client.get("/api/clientes/mi-chat", headers=ana).json()
    assert [m["autor"] for m in suya["mensajes"]] == ["cliente", "recabra"]
    assert "operadora" not in str(suya) and OPERADORA not in str(suya), "al supermercado no le llega quién respondió"
    assert suya["horario"] == "Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m."
    assert client.get("/api/clientes/mi-chat/sin-leer", headers=ana).json() == {"sin_leer": 0}

    r = client.post("/api/plataforma/mensajes/mercadonuevo/resuelto", headers=op)
    assert r.status_code == 200 and r.json()["estado"] == "resuelta"
    assert client.get("/api/plataforma/mensajes/resumen", headers=op).json()["abiertas"] == 0
    # Un mensaje nuevo del supermercado la reabre.
    escribir(client, ana, "Una cosa más")
    conv = client.get("/api/plataforma/mensajes/mercadonuevo", headers=op).json()
    assert conv["estado"] == "abierta"


def test_texto_vacio_sin_adjunto_no_se_guarda(client, escena):
    _op, ana, _bea = escena
    assert escribir(client, ana, "   ").status_code == 422
    assert escribir(client, ana, "x" * 4001).status_code == 422


# ════════════════════════════════════════════════════════════════════════════
# Adjuntos
# ════════════════════════════════════════════════════════════════════════════

@pytest.mark.parametrize("datos,nombre,tipo,extension", [
    (PDF, "comprobante.pdf", "application/pdf", "pdf"),
    (PNG, "captura.png", "image/png", "png"),
    (JPG, "foto.jpeg", "image/jpeg", "jpg"),
    (WEBP, "foto.webp", "image/webp", "webp"),
    # El tipo sale del contenido: un PDF con extensión de imagen es un PDF.
    (PDF, "comprobante.png", "application/pdf", "pdf"),
])
def test_los_cuatro_tipos_se_aceptan_por_su_contenido(client, escena, datos, nombre, tipo, extension):
    op, ana, _bea = escena
    r = escribir(client, ana, "Aquí va", archivo=(nombre, datos, "application/octet-stream"))
    assert r.status_code == 200, r.text
    adj = r.json()["adjunto"]
    assert adj["tipo"] == tipo and adj["nombre"].endswith("." + extension) and adj["tamano"] == len(datos)
    for ruta, cab in ((f"/api/clientes/mi-chat/adjuntos/{adj['id']}", ana),
                      (f"/api/plataforma/mensajes/adjuntos/{adj['id']}", op)):
        bajada = client.get(ruta, headers=cab)
        assert bajada.status_code == 200
        assert bajada.content == datos
        assert bajada.headers["content-type"].startswith(tipo)
        assert bajada.headers["content-disposition"].startswith("attachment;")
        assert bajada.headers["x-content-type-options"] == "nosniff"
        assert "object-src 'none'" in bajada.headers["content-security-policy"]


@pytest.mark.parametrize("datos,nombre", [
    (HTML, "comprobante.pdf"),  # un HTML disfrazado de PDF
    (HTML, "comprobante.html"),
    (b"MZ\x90\x00" + b"\x00" * 60, "programa.exe"),
    (b"GIF89a" + b"\x00" * 40, "animado.gif"),
    (b"PK\x03\x04" + b"\x00" * 40, "planilla.xlsx"),
    (b"", "vacio.pdf"),
])
def test_lo_que_no_es_pdf_ni_imagen_no_entra(client, escena, datos, nombre):
    _op, ana, _bea = escena
    r = escribir(client, ana, "Va", archivo=(nombre, datos, "application/pdf"))
    if datos == b"":
        # Sin bytes no hay adjunto: con texto, el mensaje va solo, sin archivo.
        assert r.status_code in (200, 422)
        if r.status_code == 200:
            assert r.json()["adjunto"] is None
        return
    assert r.status_code == 422, r.text
    assert _contar("AdjuntoDeServicio", "mercadonuevo") == 0
    assert _contar("MensajeDeServicio", "mercadonuevo") == 0, "el mensaje con un adjunto rechazado no se guarda"


def test_mas_de_5_mb_no_entra(client, escena):
    _op, ana, _bea = escena
    grande = PDF + b"0" * (5 * 1024 * 1024)
    r = escribir(client, ana, "Va", archivo=("grande.pdf", grande, "application/pdf"))
    assert r.status_code == 413
    justo = PDF + b"0" * (5 * 1024 * 1024 - len(PDF))
    assert escribir(client, ana, "Va", archivo=("justo.pdf", justo, "application/pdf")).status_code == 200


def test_el_nombre_se_sanea(client, escena):
    _op, ana, _bea = escena
    r = escribir(client, ana, "", archivo=('../../etc/"pass<wd>\x07.html', PDF, "text/html"))
    assert r.status_code == 200, r.text
    nombre = r.json()["adjunto"]["nombre"]
    assert nombre.endswith(".pdf")
    for malo in ("/", "\\", "<", ">", '"', "\x07", ".."):
        assert malo not in nombre, nombre
    r = escribir(client, ana, "", archivo=("<<>>.pdf", PDF, "application/pdf"))
    assert r.json()["adjunto"]["nombre"] == "adjunto.pdf"


def test_la_operadora_responde_con_adjunto(client, escena):
    op, ana, _bea = escena
    escribir(client, ana, "Hola")
    r = responder(client, op, "mercadonuevo", "", archivo=("cuenta.pdf", PDF, "application/pdf"))
    assert r.status_code == 200, r.text
    adj = r.json()["adjunto"]
    assert client.get(f"/api/clientes/mi-chat/adjuntos/{adj['id']}", headers=ana).content == PDF
    assert responder(client, op, "mercadonuevo", "", archivo=("x.pdf", HTML, "application/pdf")).status_code == 422
    assert responder(client, op, "noexiste", "hola").status_code == 404


# ════════════════════════════════════════════════════════════════════════════
# Aislamiento
# ════════════════════════════════════════════════════════════════════════════

def test_aislamiento_de_mensajes_y_adjuntos(client, escena):
    op, ana, bea = escena
    r = escribir(client, ana, "Mi comprobante", archivo=("comprobante.pdf", PDF, "application/pdf"))
    adj_id = r.json()["adjunto"]["id"]
    responder(client, op, "mercadonuevo", "Recibido")
    de_bea = client.get("/api/clientes/mi-chat", headers=bea).json()
    assert de_bea["mensajes"] == [] and "Mi comprobante" not in str(de_bea)
    assert client.get("/api/clientes/mi-chat/sin-leer", headers=bea).json() == {"sin_leer": 0}
    assert client.get(f"/api/clientes/mi-chat/adjuntos/{adj_id}", headers=bea).status_code == 404
    # Bea escribe: su conversación es otra, y sólo ve lo suyo.
    escribir(client, bea, "Hola, soy Bea")
    de_bea = client.get("/api/clientes/mi-chat", headers=bea).json()
    assert [m["texto"] for m in de_bea["mensajes"]] == ["Hola, soy Bea"]
    assert client.get(f"/api/clientes/mi-chat/adjuntos/{adj_id}", headers=bea).status_code == 404
    de_ana = client.get("/api/clientes/mi-chat", headers=ana).json()
    assert "Bea" not in str(de_ana)


SUSCRIPCION = {"modo": "manual", "valor_cop": 490000, "unidad": "sede_mes", "cantidad": 1,
               "razon_social": "Mercado Nuevo S.A.S.", "nit": "900123456-7"}


def _emitir(client, op, slug, numero):
    r = client.put(f"/api/plataforma/clientes/{slug}/suscripcion", json=SUSCRIPCION, headers=op)
    assert r.status_code == 200, r.text
    r = client.post(f"/api/plataforma/clientes/{slug}/facturas", headers=op, json={"periodo": "2026-11", "numero": numero})
    assert r.status_code == 200, r.text
    return r.json()


def test_el_comprobante_va_asociado_a_su_cuenta_de_cobro_y_no_a_una_ajena(client, escena):
    op, ana, bea = escena
    f = _emitir(client, op, "mercadonuevo", "CC-0001")
    g = _emitir(client, op, "otromercado", "CC-0002")
    r = escribir(client, ana, "Listo, ya transferí", archivo=("comprobante.pdf", PDF, "application/pdf"),
                 factura_id=f["id"])
    assert r.status_code == 200, r.text
    assert r.json()["factura"] == {"id": f["id"], "numero": "CC-0001"}
    conv = client.get("/api/plataforma/mensajes/mercadonuevo", headers=op).json()
    assert conv["mensajes"][-1]["factura"]["numero"] == "CC-0001"
    pendiente = conv["contexto"]["cuenta_pendiente"]
    assert pendiente["id"] == f["id"] and pendiente["numero"] == "CC-0001" and pendiente["saldo_cop"] == 490000
    assert conv["contexto"]["suscripcion"]["valor_cop"] == 490000
    # La cuenta de cobro de otro supermercado no existe para éste.
    assert escribir(client, ana, "Esta", factura_id=g["id"]).status_code == 404
    assert escribir(client, bea, "Esta", factura_id=f["id"]).status_code == 404
    # Los datos para transferir no viajan al contexto.
    assert "instrucciones" not in str(conv["contexto"])


# ════════════════════════════════════════════════════════════════════════════
# El freno por hora
# ════════════════════════════════════════════════════════════════════════════

def test_el_freno_por_hora(client, escena, monkeypatch):
    from app.services import chat_de_servicio

    op, ana, bea = escena
    monkeypatch.setattr(chat_de_servicio, "MENSAJES_POR_HORA", 3)
    monkeypatch.setattr(chat_de_servicio, "ADJUNTOS_POR_HORA", 1)
    assert escribir(client, ana, "1", archivo=("a.pdf", PDF, "application/pdf")).status_code == 200
    assert escribir(client, ana, "2", archivo=("b.pdf", PDF, "application/pdf")).status_code == 429
    assert escribir(client, ana, "2").status_code == 200
    assert escribir(client, ana, "3").status_code == 200
    assert escribir(client, ana, "4").status_code == 429
    # El freno es por supermercado; y lo que responde RECABRA no cuenta.
    assert escribir(client, bea, "1").status_code == 200
    assert responder(client, op, "mercadonuevo", "Respuesta").status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# Cuenta suspendida o en sólo lectura
# ════════════════════════════════════════════════════════════════════════════

@pytest.mark.parametrize("estado", ["suspendido", "solo_lectura"])
def test_con_la_cuenta_cortada_el_duenio_escribe_igual(client, escena, estado):
    op, ana, _bea = escena
    r = client.patch("/api/plataforma/clientes/mercadonuevo", headers=op,
                     json={"estado": estado, "motivo": "Pago vencido"})
    assert r.status_code == 200, r.text
    assert client.post("/api/suppliers/", headers=ana, json={"name": "X"}).status_code == 402, "el corte sigue"
    r = escribir(client, ana, "Aquí está el comprobante", archivo=("comprobante.pdf", PDF, "application/pdf"))
    assert r.status_code == 200, r.text
    assert client.get("/api/clientes/mi-chat", headers=ana).status_code == 200
    assert client.get(f"/api/clientes/mi-chat/adjuntos/{r.json()['adjunto']['id']}", headers=ana).status_code == 200
    # Un administrador, igual que siempre: ni el chat ni nada.
    admin = miembro(client, "mercadonuevo", "beto@mercado.example", "admin")
    assert client.get("/api/clientes/mi-chat", headers=admin).status_code in (402, 403)


def test_la_exencion_tiene_frontera_de_segmento(client):
    from app.clientes import _EXENTOS_PARA_PONERSE_AL_DIA, _path_bajo

    assert _path_bajo("/api/clientes/mi-chat", _EXENTOS_PARA_PONERSE_AL_DIA)
    assert _path_bajo("/api/clientes/mi-chat/mensajes", _EXENTOS_PARA_PONERSE_AL_DIA)
    assert not _path_bajo("/api/clientes/mi-chatX", _EXENTOS_PARA_PONERSE_AL_DIA)


# ════════════════════════════════════════════════════════════════════════════
# Constancia de lo que lee la operadora
# ════════════════════════════════════════════════════════════════════════════

def _lineas(accion, periodo_empieza=""):
    from app.models.plataforma import BitacoraPlataforma

    reg = _registro()
    try:
        return [
            (f.email, f.periodo) for f in reg.query(BitacoraPlataforma).filter(BitacoraPlataforma.accion == accion).all()
            if (f.periodo or "").startswith(periodo_empieza)
        ]
    finally:
        reg.close()


def test_lo_que_lee_la_operadora_deja_constancia(client, escena):
    op, ana, bea = escena
    r = escribir(client, ana, "Hola", archivo=("c.pdf", PDF, "application/pdf"))
    client.get("/api/plataforma/mensajes", headers=op)
    assert len(_lineas("mensajes")) == 1
    client.get("/api/plataforma/mensajes/mercadonuevo", headers=op)
    client.get("/api/plataforma/mensajes/mercadonuevo", headers=op)  # el panel vuelve a preguntar
    client.get(f"/api/plataforma/mensajes/adjuntos/{r.json()['adjunto']['id']}", headers=op)
    lineas = _lineas("mensajes_cliente", "mercadonuevo:")
    assert lineas and all(e == OPERADORA for e, _ in lineas)
    assert len(lineas) == 1, "la misma lectura se anota una vez cada pocos minutos"
    responder(client, op, "mercadonuevo", "Recibido")
    client.post("/api/plataforma/mensajes/mercadonuevo/resuelto", headers=op)
    assert len(_lineas("mensaje_respuesta", "mercadonuevo:")) == 1
    assert len(_lineas("mensaje_resuelto", "mercadonuevo:")) == 1
    # El resumen (sólo cuántas) no anota.
    client.get("/api/plataforma/mensajes/resumen", headers=op)
    assert len(_lineas("mensajes")) == 1

    # Llega al reporte de transparencia de ESE cliente, y no al de otro.
    def acciones(cab):
        cuerpo = client.get("/api/clientes/mi-reporte-plataforma", headers=cab).json()
        return {l["accion"] for l in cuerpo["accesos"]["lineas"]}

    suyas, ajenas = acciones(ana), acciones(bea)
    assert {"mensajes", "mensajes_cliente", "mensaje_respuesta", "mensaje_resuelto"} <= suyas
    assert "mensajes" in ajenas and not ({"mensajes_cliente", "mensaje_respuesta", "mensaje_resuelto"} & ajenas)
    # La línea no lleva el texto de nadie.
    assert "Recibido" not in client.get("/api/clientes/mi-reporte-plataforma", headers=ana).text


# ════════════════════════════════════════════════════════════════════════════
# Correos, con su freno
# ════════════════════════════════════════════════════════════════════════════

def test_correos_encolados_con_su_freno_y_sin_el_contenido(client, escena, correos, monkeypatch):
    from app.models.correos import CorreoPendiente

    op, ana, _bea = escena
    escribir(client, ana, "Mi cuenta es la 123-456 del Banco Ejemplo", archivo=("c.pdf", PDF, "application/pdf"))
    escribir(client, ana, "Otra cosa")
    a_recabra = [c for c in correos if c[1] == "RECABRA · mensaje nuevo de un supermercado"]
    assert len(a_recabra) == 1, "a lo sumo uno cada 30 minutos"
    destinos, _asunto, html = a_recabra[0]
    assert destinos == [OPERADORA]
    assert "123-456" not in html and "Banco Ejemplo" not in html and "%PDF" not in html
    assert "Mercado Nuevo" in html

    responder(client, op, "mercadonuevo", "Recibido, gracias")
    responder(client, op, "mercadonuevo", "Ya quedó registrado")
    al_cliente = [c for c in correos if c[1] == "RECABRA te respondió"]
    assert len(al_cliente) == 1
    assert al_cliente[0][0] == ["ana@mercado.example"]
    assert "Recibido" not in al_cliente[0][2] and "Ayuda" in al_cliente[0][2]

    # Pasaron por la cola de correos (quedan anotados en la base del cliente).
    from app.clientes import buscar, sesion_de

    db = sesion_de(buscar("mercadonuevo"))
    try:
        asuntos = [f.asunto for f in db.query(CorreoPendiente).all()]
    finally:
        db.close()
    assert "RECABRA · mensaje nuevo de un supermercado" in asuntos and "RECABRA te respondió" in asuntos

    # Pasados los 30 minutos, el próximo mensaje vuelve a avisar.
    from datetime import datetime, timedelta, timezone

    from app.models.chat import ConversacionDeServicio

    reg = _registro()
    try:
        conv = reg.query(ConversacionDeServicio).filter(ConversacionDeServicio.cliente_slug == "mercadonuevo").one()
        conv.correo_a_recabra_en = datetime.now(timezone.utc) - timedelta(minutes=31)
        reg.commit()
    finally:
        reg.close()
    escribir(client, ana, "¿Lo vieron?")
    assert len([c for c in correos if c[1] == "RECABRA · mensaje nuevo de un supermercado"]) == 2


# ════════════════════════════════════════════════════════════════════════════
# Borrar el cliente
# ════════════════════════════════════════════════════════════════════════════

def test_borrar_el_cliente_borra_todo_y_quien_funda_de_nuevo_no_hereda(client, escena):
    op, ana, bea = escena
    escribir(client, ana, "Mi comprobante", archivo=("c.pdf", PDF, "application/pdf"))
    responder(client, op, "mercadonuevo", "Recibido", archivo=("r.pdf", PDF, "application/pdf"))
    escribir(client, bea, "Hola")
    for modelo in ("ConversacionDeServicio", "MensajeDeServicio", "AdjuntoDeServicio"):
        assert _contar(modelo, "mercadonuevo") > 0

    assert client.post("/api/plataforma/clientes/mercadonuevo/archivar", headers=op, json={"motivo": "prueba"}).status_code == 200
    r = client.post("/api/plataforma/clientes/mercadonuevo/borrar", headers=op, json={"confirmacion": "mercadonuevo"})
    assert r.status_code == 200, r.text
    for modelo in ("ConversacionDeServicio", "MensajeDeServicio", "AdjuntoDeServicio"):
        assert _contar(modelo, "mercadonuevo") == 0, modelo
    # Lo del otro supermercado sigue.
    assert _contar("MensajeDeServicio", "otromercado") == 1

    nueva = fundar(client, "uid-c", "carla@nuevo.example", "mercadonuevo", "Mercado Nuevo")
    assert client.get("/api/clientes/mi-chat", headers=nueva).json()["mensajes"] == []
    assert client.get("/api/clientes/mi-chat/sin-leer", headers=nueva).json() == {"sin_leer": 0}
    slugs = [c["slug"] for c in client.get("/api/plataforma/mensajes", headers=op).json()["conversaciones"]]
    assert "mercadonuevo" not in slugs


def test_una_conversacion_de_otra_fundacion_no_se_hereda(client, escena):
    """Aunque una fila hubiera quedado (un borrado a medias), la conversación
    cuelga de la fundación: quien funda el mismo código no la ve."""
    from datetime import datetime, timezone

    from app.models.chat import ConversacionDeServicio, MensajeDeServicio

    op, ana, _bea = escena
    reg = _registro()
    try:
        vieja = ConversacionDeServicio(cliente_slug="mercadonuevo", cliente_creado=datetime(2020, 1, 1, tzinfo=timezone.utc),
                                       estado="abierta", creada_en=datetime.now(timezone.utc),
                                       ultimo_mensaje_en=datetime.now(timezone.utc),
                                       leido_cliente_hasta=0, leido_recabra_hasta=0)
        reg.add(vieja)
        reg.flush()
        reg.add(MensajeDeServicio(conversacion_id=vieja.id, cliente_slug="mercadonuevo", autor="recabra",
                                  texto="De otra fundación", creado_en=datetime.now(timezone.utc)))
        reg.commit()
    finally:
        reg.close()
    assert client.get("/api/clientes/mi-chat/sin-leer", headers=ana).json() == {"sin_leer": 0}
    assert "De otra fundación" not in client.get("/api/clientes/mi-chat", headers=ana).text
    assert "De otra fundación" not in client.get("/api/plataforma/mensajes", headers=op).text
    escribir(client, ana, "Hola")
    assert [m["texto"] for m in client.get("/api/clientes/mi-chat", headers=ana).json()["mensajes"]] == ["Hola"]


def test_las_tablas_del_chat_son_del_registro(client):
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    nuevas = {"conversaciones_de_servicio", "mensajes_de_servicio", "adjuntos_de_servicio"}
    assert nuevas <= set(Base.metadata.tables)
    assert nuevas <= TABLAS_DEL_REGISTRO and not (nuevas & TABLAS_DEL_CLIENTE)
