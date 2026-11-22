"""Pulido para producción, frente del dueño (2026-11-22).

· **Invitaciones**: no había cómo cancelar una pendiente, y reinvitar al mismo
  correo dejaba las dos vivas —el canje tomaba la PRIMERA, así que quien se
  reinvitaba como Trabajador después de Administrador entraba Administrador—.
  Ahora «Cancelar invitación» (con bitácora), una nueva reemplaza a las
  pendientes y el enlace viejo dice qué pasó. El correo dice quién invitó.
· **El reporte de transparencia** tiene su propio freno: compartía el de 3 por
  hora con las descargas y mirarlo dejaba a la dueña sin poder descargar (y al
  revés), con un mensaje que hablaba de un «export» que no había hecho.
· **La bitácora** anota la descarga de los datos del supermercado y la
  solicitud de supresión, y no dice «1 sede(s)».
· **Los datos de facturación** de la dueña: razón social y NIT obligatorios.

Mismo andamiaje que ``test_invitacion_enlace.py``.
"""
from datetime import datetime, timedelta, timezone

from tests.test_invitacion_enlace import (
    _cab, _claims, _fundar, _invitar, _oauth, _token_de_la_invitacion, _usar_verificador,
)


def _pendientes(client, cab):
    return client.get("/api/usuarios", headers=cab).json()["invitaciones"]


# ─── Invitaciones ─────────────────────────────────────────────────────────────

def test_reinvitar_reemplaza_la_pendiente_y_manda_el_rol_de_la_ultima(client):
    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    _invitar(client, cab, "sofia@acme.co", rol="admin")
    primera = _token_de_la_invitacion("sofia@acme.co", "acme")
    _invitar(client, cab, "sofia@acme.co", rol="worker")
    segunda = _token_de_la_invitacion("sofia@acme.co", "acme")
    assert primera != segunda

    # Una sola pendiente, la última, con su rol.
    assert [(i["email"], i["rol"]) for i in _pendientes(client, cab)] == [("sofia@acme.co", "worker")]

    # El enlace viejo dice que se reemplazó, y no sirve para entrar.
    assert client.get(f"/api/auth/invitacion/{primera}").json()["estado"] == "reemplazada"
    _usar_verificador(client, {"s": _claims("uid-s", "sofia@acme.co")})
    r = _oauth(client, "s", invitacion=primera)
    assert r.status_code == 410, r.text
    assert r.json()["detail"]["codigo"] == "invitacion_anulada"
    assert "se reemplazó por una más nueva" in r.json()["detail"]["mensaje"]

    # Con el enlace nuevo entra, como Trabajador (antes quedaba Administrador).
    r = _oauth(client, "s", invitacion=segunda)
    assert r.status_code == 200, r.text
    assert r.json()["rol_cliente"] == "worker"
    miembros = {m["email"]: m["rol"] for m in client.get("/api/usuarios", headers=cab).json()["miembros"]}
    assert miembros["sofia@acme.co"] == "worker"

    # La bitácora dice que la nueva reemplaza a la anterior.
    lineas = client.get("/api/bitacora/?accion=usuario.invitado", headers=cab).json()
    assert lineas[0]["detalle"] == "sofia@acme.co: rol Trabajador (reemplaza la invitación anterior) · duenia@acme.co"


def test_sin_enlace_el_ingreso_tampoco_canjea_la_reemplazada(client):
    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    _invitar(client, cab, "sofia@acme.co", rol="admin")
    _invitar(client, cab, "sofia@acme.co", rol="worker")
    _usar_verificador(client, {"s": _claims("uid-s", "sofia@acme.co")})
    r = _oauth(client, "s")
    assert r.status_code == 200, r.text
    assert r.json()["rol_cliente"] == "worker"


def test_cancelar_una_invitacion_corta_el_enlace_y_queda_en_la_bitacora(client):
    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    _invitar(client, cab, "equivocado@acme.co", rol="owner")
    token = _token_de_la_invitacion("equivocado@acme.co", "acme")
    [inv] = _pendientes(client, cab)

    r = client.delete(f"/api/usuarios/invitaciones/{inv['id']}", headers=cab)
    assert r.status_code == 200, r.text
    assert _pendientes(client, cab) == []
    assert client.get(f"/api/auth/invitacion/{token}").json()["estado"] == "cancelada"

    _usar_verificador(client, {"e": _claims("uid-e", "equivocado@acme.co")})
    r = _oauth(client, "e", invitacion=token)
    assert r.status_code == 410 and "se canceló" in r.json()["detail"]["mensaje"]
    # Sin el enlace, tampoco: no tiene acceso a nada.
    assert _oauth(client, "e").status_code == 403

    [linea] = client.get("/api/bitacora/?accion=invitacion.baja", headers=cab).json()
    assert linea["titulo"] == "Invitación cancelada"
    assert linea["detalle"] == "equivocado@acme.co: rol Dueño · duenia@acme.co"
    assert linea["rol"] == "owner"

    # Cancelar dos veces, o una que no existe: 404 con el motivo.
    r = client.delete(f"/api/usuarios/invitaciones/{inv['id']}", headers=cab)
    assert r.status_code == 404 and "ya no está pendiente" in r.json()["detail"]
    assert client.delete("/api/usuarios/invitaciones/999999", headers=cab).status_code == 404


def test_la_invitacion_de_un_duenio_la_cancela_solo_un_duenio_y_la_de_otro_supermercado_nadie(client):
    cab_duenia = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    _invitar(client, cab_duenia, "admin@acme.co", rol="admin")
    _usar_verificador(client, {"a": _claims("uid-a", "admin@acme.co")})
    cab_admin = _cab(_oauth(client, "a").json()["token"])
    _invitar(client, cab_duenia, "socia@acme.co", rol="owner")
    _invitar(client, cab_duenia, "peon@acme.co", rol="worker")
    por_correo = {i["email"]: i["id"] for i in _pendientes(client, cab_duenia)}

    r = client.delete(f"/api/usuarios/invitaciones/{por_correo['socia@acme.co']}", headers=cab_admin)
    assert r.status_code == 403 and "Sólo un dueño" in r.json()["detail"]
    # La de un trabajador, la cancela la administradora.
    assert client.delete(f"/api/usuarios/invitaciones/{por_correo['peon@acme.co']}",
                         headers=cab_admin).status_code == 200

    # Otro supermercado no ve ni toca las invitaciones de Acme.
    cab_otro = _fundar(client, "uid-o", "otro@beta.co", "beta", "Beta")
    r = client.delete(f"/api/usuarios/invitaciones/{por_correo['socia@acme.co']}", headers=cab_otro)
    assert r.status_code == 404
    assert [i["email"] for i in _pendientes(client, cab_duenia)] == ["socia@acme.co"]


def test_la_vencida_no_se_cancela_y_la_usada_tampoco(client):
    from app.clientes import sesion_registro
    from app.models.identidad import Invitacion

    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    _invitar(client, cab, "tarde@acme.co")
    [inv] = _pendientes(client, cab)
    reg = sesion_registro()
    try:
        fila = reg.query(Invitacion).filter(Invitacion.id == inv["id"]).first()
        fila.expira_en = datetime.now(timezone.utc) - timedelta(days=1)
        reg.commit()
    finally:
        reg.close()
    assert client.delete(f"/api/usuarios/invitaciones/{inv['id']}", headers=cab).status_code == 404


def test_el_correo_de_invitacion_dice_quien_invito(client, monkeypatch):
    capturado = {}
    import app.routers.usuarios as usuarios_router

    monkeypatch.setattr(usuarios_router, "send_mail_to_bg",
                        lambda d, a, h: capturado.update(html=h) or True)
    _usar_verificador(client, {"uid-d": _claims("uid-d", "duenia@acme.co", nombre="Diana <b>Prueba</b>")})
    r = client.post("/api/clientes/alta",
                    json={"id_token": "uid-d", "slug": "acme", "nombre": "Acme", "acepta_politica": True})
    assert r.status_code == 200, r.text
    _invitar(client, _cab(r.json()["token"]), "nueva@acme.co")
    html = capturado["html"]
    assert "Te invitó" in html
    assert "Diana &lt;b&gt;Prueba&lt;/b&gt; (duenia@acme.co)" in html


def test_con_la_clave_de_la_instalacion_el_correo_no_inventa_quien_invito(client, admin, monkeypatch):
    capturado = {}
    import app.routers.usuarios as usuarios_router

    monkeypatch.setattr(usuarios_router, "send_mail_to_bg",
                        lambda d, a, h: capturado.update(html=h) or True)
    _invitar(client, admin, "nueva@acme.co")
    assert "Te invitó" not in capturado["html"]


# ─── El reporte cuenta aparte de las descargas ────────────────────────────────

def test_mirar_el_reporte_no_gasta_las_descargas_y_el_mensaje_dice_lo_que_paso(client):
    from app.routers.derechos import EXPORT_MAX_POR_HORA, REPORTE_MAX_POR_HORA

    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    # El recorrido de la auditoría: bajar los datos, bajar los propios y mirar
    # el reporte con varias ventanas.
    assert client.get("/api/clientes/mi-export", headers=cab).status_code == 200
    assert client.get("/api/auth/mis-datos", headers=cab).status_code == 200
    for meses in (12, 6, 3, 24, 12):
        r = client.get(f"/api/clientes/mi-reporte-plataforma?meses={meses}", headers=cab)
        assert r.status_code == 200, r.text
    # La tercera descarga de la hora sigue andando: el reporte no la gastó.
    assert client.get("/api/clientes/mi-export", headers=cab).status_code == 200
    r = client.get("/api/clientes/mi-export", headers=cab)
    assert r.status_code == 429
    detalle = r.json()["detail"]
    assert f"Ya hiciste {EXPORT_MAX_POR_HORA} descargas de datos en la última hora" in detalle
    assert "export" not in detalle.lower()
    assert "desde las " in detalle and ("a. m." in detalle or "p. m." in detalle)
    # Y el reporte sigue abriendo, hasta su propio tope.
    for _ in range(REPORTE_MAX_POR_HORA - 5):
        assert client.get("/api/clientes/mi-reporte-plataforma", headers=cab).status_code == 200
    r = client.get("/api/clientes/mi-reporte-plataforma", headers=cab)
    assert r.status_code == 429
    assert r.json()["detail"].startswith(f"Abriste el reporte de transparencia {REPORTE_MAX_POR_HORA} veces")


def test_la_hora_del_freno_es_la_de_colombia():
    from app.routers.derechos import _hora_en_colombia

    assert _hora_en_colombia(datetime(2026, 11, 22, 21, 5, tzinfo=timezone.utc)) == "4:05 p. m."
    assert _hora_en_colombia(datetime(2026, 11, 22, 5, 30, tzinfo=timezone.utc)) == "12:30 a. m."
    assert _hora_en_colombia(datetime(2026, 11, 22, 17, 0, tzinfo=timezone.utc)) == "12:00 p. m."


# ─── La bitácora del dueño ────────────────────────────────────────────────────

def test_bajar_los_datos_y_pedir_la_supresion_quedan_en_la_bitacora(client):
    cab = _fundar(client, "uid-d", "duenia@acme.co", "acme", "Acme")
    assert client.get("/api/clientes/mi-export", headers=cab).status_code == 200
    r = client.post("/api/clientes/solicitar-supresion", json={"motivo": "Cerramos"}, headers=cab)
    assert r.status_code == 201, r.text

    [descarga] = client.get("/api/bitacora/?accion=datos.descarga", headers=cab).json()
    assert descarga["titulo"] == "Datos del supermercado descargados"
    assert descarga["detalle"] == "0 contratos · 0 proveedores · duenia@acme.co"
    assert descarga["rol"] == "owner"
    [pedido] = client.get("/api/bitacora/?accion=supresion.solicitud", headers=cab).json()
    assert pedido["titulo"] == "Supresión de los datos del supermercado solicitada"
    assert pedido["detalle"] == f"Solicitud n.º {r.json()['id']} · duenia@acme.co"
    assert "Cerramos" not in pedido["detalle"]


def test_la_bitacora_no_dice_sede_s(client, admin):
    from app.services.bitacora import plural

    assert plural(1, "sede", "sedes") == "1 sede" and plural(3, "sede", "sedes") == "3 sedes"
    assert plural(0, "mueble", "muebles") == "0 muebles"
    r = client.get("/api/layout/settings", headers=admin)
    assert r.status_code == 200, r.text
    base = r.json().get("updated_at")
    r = client.put("/api/layout/settings", headers=admin,
                   json={"sedes": ["CENTRO"], "catalog_labels": {}, "base_updated_at": base})
    assert r.status_code == 200, r.text
    [linea] = client.get("/api/bitacora/?accion=ajustes.sedes", headers=admin).json()
    assert linea["detalle"] == "1 sede"


def test_ninguna_linea_de_la_bitacora_se_arma_con_s_entre_parentesis():
    """Un guardián de fuente: los `detalle=` de `anotar` no llevan «(s)»."""
    import re
    from pathlib import Path

    raiz = Path(__file__).resolve().parents[1] / "app"
    malas = []
    for archivo in raiz.rglob("*.py"):
        texto = archivo.read_text(encoding="utf-8")
        for m in re.finditer(r"anotar\((?:[^()]|\([^()]*\))*\)", texto, re.S):
            if re.search(r"\w\((?:s|es)\)", m.group(0)):
                malas.append(f"{archivo.name}: {m.group(0)[:80]}")
    assert malas == []


# ─── Datos de facturación ─────────────────────────────────────────────────────

from tests.test_cobranza_escalera import _suscribir, escena  # noqa: E402,F401  (fixture)


def test_la_duenia_no_guarda_la_facturacion_sin_razon_social_ni_con_un_nit_mal_escrito(client, escena):
    _suscribir(client, escena.operadora)
    ruta = "/api/clientes/mi-suscripcion/facturacion"
    base = {"razon_social": "Acme Hnos S.A.S.", "nit": "900.123.456-7",
            "correo_facturacion": "pagos@acme.co", "municipio": "Palmira"}

    r = client.put(ruta, headers=escena.duena, json={**base, "razon_social": "   "})
    assert r.status_code == 422 and r.json()["detail"].startswith("Falta la razón social")
    r = client.put(ruta, headers=escena.duena, json={**base, "nit": ""})
    assert r.status_code == 422 and r.json()["detail"] == "Falta el NIT."
    for malo in ("ABC", "900-123-456", "12", "900123456-78"):
        r = client.put(ruta, headers=escena.duena, json={**base, "nit": malo})
        assert r.status_code == 422 and r.json()["detail"].startswith("El NIT va con números"), malo
    # Lo que se guardó sigue siendo lo de la suscripción.
    sus = client.get("/api/clientes/mi-suscripcion", headers=escena.duena).json()["suscripcion"]
    assert (sus["razon_social"], sus["nit"]) == ("Acme S.A.S.", "900123456-7")

    for bueno in ("900.123.456-7", "900123456", "1234567"):
        r = client.put(ruta, headers=escena.duena, json={**base, "nit": bueno})
        assert r.status_code == 200, (bueno, r.text)
    # La operadora, al registrar la suscripción, no pasa por esta regla.
    _suscribir(client, escena.operadora, razon_social=None, nit=None)
