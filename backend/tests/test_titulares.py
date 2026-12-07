"""Los derechos de UNA persona (auditoría pre-lanzamiento, P1-14).

El operador exporta y suprime a una persona concreta —una usuaria por su
correo, o el contacto de un proveedor— en todas las bases, y queda la
constancia y la línea en las dos bitácoras. La persona con cuenta baja lo suyo.

Mismo patrón que ``test_derechos.py``: verificador falso por
``dependency_overrides`` (acá acumulativo: varias cuentas en la misma prueba),
``OPERADOR_EMAILS`` por ``monkeypatch`` y todo ``import app.*`` adentro.
"""
import json
from types import SimpleNamespace

ANA = "ana.perez@acme.example"
DUENA = "duena@acme.example"
OPERADOR = "op@recabra.example"
CONTACTO = "juan@alpina.example"
TELEFONO = "300 123 4567"


class FakeVerificador:
    def __init__(self, mapa: dict):
        self.mapa = mapa

    def verificar(self, id_token):
        return self.mapa.get(id_token)


def _claims(uid, email, nombre=None):
    return SimpleNamespace(uid=uid, email=email, email_verificado=True, proveedor="google.com", nombre=nombre)


def _cab(token):
    return {"Authorization": f"Bearer {token}"}


class Cuentas:
    def __init__(self, client):
        from app.services.firebase_tokens import get_verificador

        self.client = client
        self.mapa = {}
        client.app.dependency_overrides[get_verificador] = lambda: FakeVerificador(self.mapa)

    def fundar(self, uid, email, slug, nombre, persona=None):
        self.mapa[uid] = _claims(uid, email, persona)
        r = self.client.post("/api/clientes/alta", json={
            "id_token": uid, "slug": slug, "nombre": nombre, "acepta_politica": True})
        assert r.status_code == 200, r.text
        return _cab(r.json()["token"])

    def invitar_y_entrar(self, cab_duena, uid, email, rol, persona=None):
        r = self.client.post("/api/usuarios/invitar", json={"email": email, "rol": rol}, headers=cab_duena)
        assert r.status_code == 200, r.text
        self.mapa[uid] = _claims(uid, email, persona)
        r = self.client.post("/api/auth/oauth", json={"id_token": uid, "acepta_politica": True})
        assert r.status_code == 200, r.text
        return _cab(r.json()["token"])


def _revisar(client, cab, cuerpo):
    r = client.post("/api/plataforma/titulares/revisar-supresion", json=cuerpo, headers=cab)
    assert r.status_code == 200, r.text
    return r.json()


def _suprimir(client, cab, cuerpo, confirmacion=None):
    """Revisa y suprime, como la pantalla: escribe lo que identifica la solicitud."""
    revision = _revisar(client, cab, cuerpo)
    if confirmacion is None:
        confirmacion = str(cuerpo["proveedor_id"]) if "proveedor_id" in cuerpo else cuerpo.get("correo") or cuerpo["telefono"]
    return client.post("/api/plataforma/titulares/suprimir", headers=cab,
                       json={**cuerpo, "clave": revision["clave"], "confirmacion": confirmacion})


def _escenario(client, monkeypatch):
    """Acme con su dueña, Ana (administración) que crea un proveedor y figura en
    la libreta de avisos, y el contacto de Alpina. Y un operador."""
    cuentas = Cuentas(client)
    duena = cuentas.fundar("uid-duena", DUENA, "acme", "Acme")
    ana = cuentas.invitar_y_entrar(duena, "uid-ana", ANA, "admin", persona="Ana Pérez")

    r = client.post("/api/suppliers/", json={
        "name": "Alpina", "contact_name": "Juan Gómez", "phone": TELEFONO, "email": CONTACTO,
        "notes": f"Llamar a Juan al {TELEFONO}; avisar a {ANA}",
    }, headers=ana)
    assert r.status_code == 201, r.text
    proveedor_id = r.json()["id"]

    r = client.put("/api/notifications/contacts", json={
        "gerente": [DUENA], "by_sede": {"NAVE": {"admin": [ANA], "mercaderista": []}}}, headers=duena)
    assert r.status_code == 200, r.text

    operador = cuentas.fundar("uid-op", OPERADOR, "operapla", "Opera Plataforma")
    monkeypatch.setenv("OPERADOR_EMAILS", OPERADOR)
    return SimpleNamespace(cuentas=cuentas, duena=duena, ana=ana, operador=operador, proveedor_id=proveedor_id)


def _textos_de_la_base(slug: str) -> list[str]:
    """Cada valor de texto de cada tabla del supermercado, para buscar a mano."""
    from sqlalchemy import String, Text, select

    from app.clientes import buscar, motor_de
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE

    fuera = []
    with motor_de(buscar(slug)).connect() as cx:
        for nombre in TABLAS_DEL_CLIENTE:
            tabla = Base.metadata.tables[nombre]
            cols = [c for c in tabla.columns if isinstance(c.type, (String, Text))]
            if not cols:
                continue
            for fila in cx.execute(select(*cols)):
                fuera += [v for v in fila if isinstance(v, str)]
    return fuera


def _bitacora_plataforma(accion: str) -> list[str]:
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma

    reg = sesion_registro()
    try:
        return [f.periodo for f in reg.query(BitacoraPlataforma).filter(BitacoraPlataforma.accion == accion)]
    finally:
        reg.close()


def _bitacora_del_cliente(slug: str, accion: str) -> list:
    from app.clientes import buscar, sesion_de
    from app.models.models import AuditEntry

    db = sesion_de(buscar(slug))
    try:
        return [(f.rol, f.detalle) for f in db.query(AuditEntry).filter(AuditEntry.accion == accion)]
    finally:
        db.close()


# ─── Quién puede ──────────────────────────────────────────────────────────────

def test_solo_el_operador_atiende_titulares(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    for cab in (e.duena, e.ana):
        assert client.post("/api/plataforma/titulares/exportar", json={"correo": ANA}, headers=cab).status_code == 403
        assert client.post("/api/plataforma/titulares/suprimir",
                           json={"correo": ANA, "referencia": "x"}, headers=cab).status_code == 403
    assert client.post("/api/plataforma/titulares/exportar", json={"correo": ANA}).status_code == 401


def test_sin_persona_es_422(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    r = client.post("/api/plataforma/titulares/exportar", json={}, headers=e.operador)
    assert r.status_code == 422, r.text


# ─── Exportar ─────────────────────────────────────────────────────────────────

def test_exportar_a_una_usuaria_en_todas_las_bases_y_queda_en_las_bitacoras(client, monkeypatch):
    from app.plataforma_metricas import periodo_actual

    e = _escenario(client, monkeypatch)
    r = client.post("/api/plataforma/titulares/exportar",
                    json={"correo": ANA.upper(), "referencia": "Radicado 12"}, headers=e.operador)
    assert r.status_code == 200, r.text
    cuerpo = r.json()

    # La cuenta, con su membresía y su aceptación de la política.
    assert cuerpo["cuenta"]["correo"] == ANA
    assert cuerpo["cuenta"]["nombre"] == "Ana Pérez"
    assert [m["supermercado"] for m in cuerpo["cuenta"]["membresias"]] == ["acme"]
    assert cuerpo["cuenta"]["aceptaciones_de_la_politica"]
    # En el registro: la invitación que la nombra.
    assert any(o["tabla"] == "invitaciones" for o in cuerpo["registro"])
    # En Acme: la bitácora (lo que hizo), la libreta de avisos y la nota del proveedor.
    acme = cuerpo["supermercados"]["acme"]
    assert any(l["accion"] == "proveedor.alta" for l in acme["acciones_en_la_bitacora"])
    tablas = {(o["tabla"], o["columna"]) for o in acme["ocurrencias"]}
    assert ("app_config", "value") in tablas
    assert ("suppliers", "notes") in tablas
    # La base del operador no la menciona: no aparece.
    assert "operapla" not in cuerpo["supermercados"]

    # La constancia, sin el correo.
    from app.clientes import sesion_registro
    from app.models.terminos import DerechoDeTitular

    reg = sesion_registro()
    try:
        fila = reg.get(DerechoDeTitular, cuerpo["constancia"])
        assert fila.tipo == "export" and fila.atendido_por == OPERADOR
        assert fila.referencia == "Radicado 12"
        assert ANA not in (fila.huella + fila.resumen_json)
    finally:
        reg.close()

    mes = periodo_actual()
    assert set(_bitacora_plataforma("titular_export")) == {f"acme:{mes}", f"_registro_:{mes}"}
    lineas = _bitacora_del_cliente("acme", "titular.exportado")
    assert lineas and lineas[0][0] == "plataforma"
    assert f"#{cuerpo['constancia']}" in lineas[0][1]
    assert ANA not in lineas[0][1]


def test_exportar_el_contacto_de_un_proveedor(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    r = client.post("/api/plataforma/titulares/exportar",
                    json={"cliente": "acme", "proveedor_id": e.proveedor_id}, headers=e.operador)
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert cuerpo["sujeto"] == "contacto"
    assert cuerpo["cuenta"] is None and cuerpo["registro"] == []
    [contacto] = cuerpo["supermercados"]["acme"]["contacto_de_proveedor"]
    assert contacto["contacto"] == "Juan Gómez" and contacto["correo"] == CONTACTO
    # El teléfono escrito en la nota también se encuentra.
    assert any(o["tabla"] == "suppliers" and o["columna"] == "notes"
               for o in cuerpo["supermercados"]["acme"]["ocurrencias"])


# ─── Suprimir ─────────────────────────────────────────────────────────────────

def test_suprimir_sin_referencia_es_422(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    r = client.post("/api/plataforma/titulares/suprimir", json={"correo": ANA}, headers=e.operador)
    assert r.status_code == 422, r.text


def test_suprimir_a_una_usuaria_la_anonimiza_en_todas_las_bases(client, monkeypatch):
    from app.clientes import buscar, sesion_de, sesion_registro
    from app.models.consentimiento import Consentimiento
    from app.models.identidad import Membresia, Usuario
    from app.models.models import AuditEntry
    from app.plataforma_metricas import periodo_actual

    e = _escenario(client, monkeypatch)
    db = sesion_de(buscar("acme"))
    try:
        lineas_antes = db.query(AuditEntry).count()
    finally:
        db.close()
    assert any(ANA in t for t in _textos_de_la_base("acme")), "el escenario no la dejó en la base"

    r = _suprimir(client, e.operador, {"correo": ANA, "referencia": "Correo del 2026-10-30"})
    assert r.status_code == 200, r.text
    resumen = r.json()
    assert "acme" in resumen["supermercados"]
    assert resumen["membresias_apagadas"] == ["acme"]

    # Ni el correo ni el nombre quedan en ninguna columna de texto de Acme.
    textos = _textos_de_la_base("acme")
    assert not any(ANA in t.lower() for t in textos)
    assert any("titular-suprimido-" in t for t in textos)

    # La bitácora NO se borró: se anonimizó, y suma la línea de la supresión.
    db = sesion_de(buscar("acme"))
    try:
        assert db.query(AuditEntry).count() == lineas_antes + 1
        alta = db.query(AuditEntry).filter(AuditEntry.accion == "proveedor.alta").one()
        assert "titular-suprimido-" in alta.detalle
    finally:
        db.close()

    # En el registro: la cuenta queda sin correo ni nombre, la membresía
    # apagada, la constancia de la política intacta (sin correo que la ate).
    reg = sesion_registro()
    try:
        assert reg.query(Usuario).filter(Usuario.email == ANA).first() is None
        u = reg.query(Usuario).filter(Usuario.email.like("suprimido-%")).one()
        assert u.nombre is None and u.firebase_uid.startswith("suprimido-")
        assert reg.query(Membresia).filter(Membresia.usuario_id == u.id).one().activo is False
        assert reg.query(Consentimiento).filter(Consentimiento.usuario_id == u.id).count() >= 1
    finally:
        reg.close()

    # Su sesión deja de abrir Acme.
    assert client.get("/api/spaces/comercial", headers=e.ana).status_code in (401, 403)

    # Las dos bitácoras y el reporte de transparencia de Acme lo dicen.
    mes = periodo_actual()
    assert f"acme:{mes}" in _bitacora_plataforma("titular_supresion")
    assert _bitacora_del_cliente("acme", "titular.suprimido")
    r = client.get("/api/clientes/mi-reporte-plataforma", headers=e.duena)
    assert r.status_code == 200, r.text
    assert any(l["accion"] == "titular_supresion" for l in r.json()["accesos"]["lineas"])

    # Y volver a buscarla ya no encuentra nada en Acme.
    r = client.post("/api/plataforma/titulares/exportar", json={"correo": ANA}, headers=e.operador)
    assert r.status_code == 200
    assert r.json()["cuenta"] is None
    assert "acme" not in r.json()["supermercados"]


def test_suprimir_el_contacto_de_un_proveedor_conserva_al_proveedor(client, monkeypatch):
    from app.clientes import buscar, sesion_de
    from app.models.models import Supplier

    e = _escenario(client, monkeypatch)
    r = _suprimir(client, e.operador, {"cliente": "acme", "proveedor_id": e.proveedor_id, "referencia": "Pedido de Acme"})
    assert r.status_code == 200, r.text
    assert r.json()["registro"] == {}  # el contacto no tiene cuenta: el registro no se toca

    db = sesion_de(buscar("acme"))
    try:
        s = db.get(Supplier, e.proveedor_id)
        assert s.name == "Alpina"
        assert (s.contact_name, s.phone, s.email) == (None, None, None)
        assert TELEFONO not in (s.notes or "")
    finally:
        db.close()
    textos = _textos_de_la_base("acme")
    assert not any(CONTACTO in t.lower() or TELEFONO in t for t in textos)


def test_la_unica_duena_no_se_suprime_sin_confirmarlo(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    revision = _revisar(client, e.operador, {"correo": DUENA, "referencia": "x"})
    assert revision["unica_duena"] == ["acme"]
    r = _suprimir(client, e.operador, {"correo": DUENA, "referencia": "x"})
    assert r.status_code == 409, r.text
    assert r.json()["detail"]["codigo"] == "unica_duena"
    assert r.json()["detail"]["supermercados"] == ["acme"]
    # Nada cambió.
    assert any(DUENA in t for t in _textos_de_la_base("acme"))

    r = _suprimir(client, e.operador, {"correo": DUENA, "referencia": "x", "aunque_sea_la_unica_duena": True})
    assert r.status_code == 200, r.text
    assert not any(DUENA in t.lower() for t in _textos_de_la_base("acme"))


def test_la_lista_de_constancias_no_tiene_correos(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    client.post("/api/plataforma/titulares/exportar", json={"correo": ANA}, headers=e.operador)
    r = client.get("/api/plataforma/titulares", headers=e.operador)
    assert r.status_code == 200, r.text
    assert len(r.json()) == 1
    assert "@acme" not in r.text
    assert _bitacora_plataforma("titulares")


def test_la_supresion_no_escribe_correos_en_el_log(client, monkeypatch, caplog):
    import logging

    e = _escenario(client, monkeypatch)
    with caplog.at_level(logging.DEBUG):
        client.post("/api/plataforma/titulares/exportar", json={"correo": ANA}, headers=e.operador)
        assert _suprimir(client, e.operador, {"correo": ANA, "referencia": "x"}).status_code == 200
    assert ANA not in caplog.text


# ─── La confirmación estricta (2026-12-07) ────────────────────────────────────

def test_revisar_no_borra_nada_y_dice_lo_que_se_borraria(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    antes = _textos_de_la_base("acme")
    revision = _revisar(client, e.operador, {"correo": ANA, "referencia": "R-1"})
    assert revision["clave"] and revision["total"] > 0
    assert "acme" in revision["supermercados"] and revision["membresias_apagadas"] == ["acme"]
    assert revision["no_revisados"] == [] and revision["unica_duena"] == []
    assert revision["confirmar_con"] == "el correo de la persona"
    assert ANA not in json.dumps(revision)
    # Nada cambió: ni la base del supermercado ni su sesión.
    assert _textos_de_la_base("acme") == antes
    assert client.get("/api/spaces/comercial", headers=e.ana).status_code == 200
    # Y revisar pide la referencia, como suprimir.
    r = client.post("/api/plataforma/titulares/revisar-supresion", json={"correo": ANA}, headers=e.operador)
    assert r.status_code == 422


def test_sin_revision_o_sin_escribir_el_correo_no_se_borra(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    cuerpo = {"correo": ANA, "referencia": "R-1"}
    r = client.post("/api/plataforma/titulares/suprimir", json={**cuerpo, "confirmacion": ANA}, headers=e.operador)
    assert r.status_code == 422 and "revisa" in r.text.lower()
    for escrito in (None, "", "ana", "otra@acme.example"):
        r = _suprimir(client, e.operador, cuerpo, confirmacion=escrito if escrito is not None else "")
        assert r.status_code == 422, r.text
    # Mayúsculas y espacios no cuentan.
    assert any(ANA in t for t in _textos_de_la_base("acme"))
    r = _suprimir(client, e.operador, cuerpo, confirmacion=f"  {ANA.upper()} ")
    assert r.status_code == 200, r.text


def test_la_revision_es_de_esa_persona_esa_referencia_y_sirve_una_vez(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    ana = _revisar(client, e.operador, {"correo": ANA, "referencia": "R-1"})
    # Con la clave de Ana no se borra a la dueña.
    r = client.post("/api/plataforma/titulares/suprimir", headers=e.operador, json={
        "correo": DUENA, "referencia": "R-1", "clave": ana["clave"], "confirmacion": DUENA,
        "aunque_sea_la_unica_duena": True})
    assert r.status_code == 409 and r.json()["detail"]["codigo"] == "revisar_de_nuevo"
    # Ni con otra referencia.
    r = client.post("/api/plataforma/titulares/suprimir", headers=e.operador, json={
        "correo": ANA, "referencia": "R-2", "clave": ana["clave"], "confirmacion": ANA})
    assert r.status_code == 409 and r.json()["detail"]["codigo"] == "revisar_de_nuevo"
    assert any(DUENA in t for t in _textos_de_la_base("acme"))
    # La buena borra; la misma clave otra vez ya no (cambió lo que hay).
    cuerpo = {"correo": ANA, "referencia": "R-1", "clave": ana["clave"], "confirmacion": ANA}
    assert client.post("/api/plataforma/titulares/suprimir", json=cuerpo, headers=e.operador).status_code == 200
    r = client.post("/api/plataforma/titulares/suprimir", json=cuerpo, headers=e.operador)
    assert r.status_code == 409, r.text


def test_si_algo_cambio_desde_la_revision_no_se_borra(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    revision = _revisar(client, e.operador, {"correo": ANA, "referencia": "R-1"})
    r = client.post("/api/suppliers/", json={"name": "Colanta", "email": ANA}, headers=e.duena)
    assert r.status_code == 201, r.text
    r = client.post("/api/plataforma/titulares/suprimir", headers=e.operador, json={
        "correo": ANA, "referencia": "R-1", "clave": revision["clave"], "confirmacion": ANA})
    assert r.status_code == 409, r.text
    assert r.json()["detail"]["codigo"] == "cambio"
    assert any(ANA in t for t in _textos_de_la_base("acme"))


def test_la_revision_vence_a_los_diez_minutos(client, monkeypatch):
    import time as reloj

    e = _escenario(client, monkeypatch)
    revision = _revisar(client, e.operador, {"correo": ANA, "referencia": "R-1"})
    real = reloj.time
    monkeypatch.setattr("app.services.titulares.time.time", lambda: real() + 11 * 60)
    r = client.post("/api/plataforma/titulares/suprimir", headers=e.operador, json={
        "correo": ANA, "referencia": "R-1", "clave": revision["clave"], "confirmacion": ANA})
    assert r.status_code == 409 and r.json()["detail"]["codigo"] == "revisar_de_nuevo"
    assert any(ANA in t for t in _textos_de_la_base("acme"))


def test_si_una_base_no_se_puede_revisar_no_hay_clave_ni_borrado(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    revision = _revisar(client, e.operador, {"correo": ANA, "referencia": "R-1"})
    monkeypatch.setattr("app.clientes.esta_degradado", lambda slug: slug == "acme")
    r = client.post("/api/plataforma/titulares/revisar-supresion", json={"correo": ANA, "referencia": "R-1"},
                    headers=e.operador)
    assert r.status_code == 200 and r.json()["clave"] is None and r.json()["no_revisados"] == ["acme"]
    r = client.post("/api/plataforma/titulares/suprimir", headers=e.operador, json={
        "correo": ANA, "referencia": "R-1", "clave": revision["clave"], "confirmacion": ANA})
    assert r.status_code == 409 and r.json()["detail"]["codigo"] == "sin_revisar"
    monkeypatch.undo()
    assert any(ANA in t for t in _textos_de_la_base("acme"))


def test_solo_el_operador_revisa(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    r = client.post("/api/plataforma/titulares/revisar-supresion", json={"correo": ANA, "referencia": "x"},
                    headers=e.duena)
    assert r.status_code in (401, 403), r.text


# ─── Descargar mis datos ──────────────────────────────────────────────────────

def test_descargar_mis_datos(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    r = client.get("/api/auth/mis-datos", headers=e.ana)
    assert r.status_code == 200, r.text
    assert "attachment" in r.headers["content-disposition"]
    cuerpo = r.json()
    assert cuerpo["cuenta"]["correo"] == ANA
    acme = cuerpo["supermercados"]["acme"]
    assert any(l["accion"] == "proveedor.alta" for l in acme["acciones_en_la_bitacora"])
    # La línea de su invitación la nombra («ana…: rol Administrador · duena…»),
    # pero no es algo que hizo ella (ni la IP es la suya): sale como mención.
    assert not any(l["accion"] == "usuario.invitado" for l in acme["acciones_en_la_bitacora"])
    assert any(o["tabla"] == "audit_log" for o in acme["ocurrencias"])
    # El detalle de la bitácora se cuenta, no se copia.
    for o in acme["ocurrencias"]:
        if o["tabla"] == "audit_log":
            assert o["valor"] is None
    # Sólo los supermercados donde tiene acceso: el del operador no.
    assert set(cuerpo["supermercados"]) == {"acme"}
    assert _bitacora_del_cliente("acme", "titular.descarga")
    # La invitación sí es una acción de la dueña, que fue quien invitó.
    r = client.get("/api/auth/mis-datos", headers=e.duena)
    assert r.status_code == 200, r.text
    assert any(l["accion"] == "usuario.invitado"
               for l in r.json()["supermercados"]["acme"]["acciones_en_la_bitacora"])


def test_mis_datos_pide_una_cuenta_personal(client, admin):
    assert client.get("/api/auth/mis-datos", headers=admin).status_code == 403
    assert client.get("/api/auth/mis-datos").status_code == 401


def test_mis_datos_tiene_el_freno_del_export(client, monkeypatch):
    e = _escenario(client, monkeypatch)
    for _ in range(3):
        assert client.get("/api/auth/mis-datos", headers=e.ana).status_code == 200
    assert client.get("/api/auth/mis-datos", headers=e.ana).status_code == 429


# ─── Las columnas que se revisan (hallazgo de la prueba de ataque, 2026-12-07) ──
#
# Un ``Enum`` hereda de ``String``. En Postgres es un tipo propio y
# ``lower(spaces.status)`` no existe: la consulta reventaba, la excepción se
# atajaba y la base ENTERA del supermercado quedaba en ``no_revisados``, en el
# export y en la supresión. En SQLite el enum es un VARCHAR y no se veía.

def test_ningun_enum_entra_a_las_columnas_de_texto():
    from sqlalchemy import Enum

    from app.services import titulares
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    tablas = titulares._tablas(TABLAS_DEL_CLIENTE | TABLAS_DEL_REGISTRO)
    assert tablas
    for tabla in tablas:
        for col in titulares._columnas_de_texto(tabla):
            assert not isinstance(col.type, Enum), f"{tabla.name}.{col.name}"
    espacios = next(t for t in tablas if t.name == "spaces")
    nombres = {c.name for c in titulares._columnas_de_texto(espacios)}
    assert "status" not in nombres and "notes" in nombres


import os  # noqa: E402

import pytest  # noqa: E402

PG = os.environ.get("DATABASE_URL_PG_PRUEBA", "")


@pytest.mark.skipif(not PG.startswith("postgresql"), reason="se prueba contra un Postgres descartable")
def test_en_postgres_la_base_del_supermercado_se_revisa_y_se_anonimiza():
    """Las tablas del supermercado en un esquema propio de un Postgres de verdad:
    con un espacio (que tiene el enum) y el contacto de un proveedor."""
    import uuid

    from sqlalchemy import create_engine, text

    from app.database import Base
    from app.models.models import Space, SpaceStatus, Supplier
    from app.services import titulares
    from app.services.traspaso import TABLAS_DEL_CLIENTE

    esquema = f"titulares_{uuid.uuid4().hex[:10]}"
    with create_engine(PG).begin() as cx:
        cx.execute(text(f'CREATE SCHEMA "{esquema}"'))
    motor = create_engine(PG, connect_args={"options": f"-csearch_path={esquema}"})
    try:
        tablas = titulares._tablas(TABLAS_DEL_CLIENTE)
        Base.metadata.create_all(motor, tables=tablas)
        with motor.begin() as cx:
            cx.execute(Supplier.__table__.insert().values(
                name="Alpina", contact_name="Juan Gómez", email=CONTACTO, notes=f"Avisar a {CONTACTO}"))
            cx.execute(Space.__table__.insert().values(
                code="NAVE-GON-01", svg_id="NAVE-GON-01", name="Góndola", zone="gondola", sede="NAVE",
                area_m2=1.0, status=SpaceStatus.free, notes=f"Lo armó {CONTACTO}"))
        persona = titulares.Persona(correos=[CONTACTO])
        with motor.begin() as cx:
            vistas = titulares.ocurrencias(cx, tablas, persona)
        assert {(o["tabla"], o["columna"]) for o in vistas} >= {
            ("suppliers", "email"), ("suppliers", "notes"), ("spaces", "notes")}
        with motor.begin() as cx:
            tocadas = titulares._anonimizar(cx, tablas, persona)
        assert tocadas.get("suppliers") and tocadas.get("spaces")
        with motor.begin() as cx:
            assert titulares.ocurrencias(cx, tablas, persona) == []
            assert cx.execute(text("SELECT status::text FROM spaces")).scalar() == "free"
    finally:
        motor.dispose()
        with create_engine(PG).begin() as cx:
            cx.execute(text(f'DROP SCHEMA "{esquema}" CASCADE'))
