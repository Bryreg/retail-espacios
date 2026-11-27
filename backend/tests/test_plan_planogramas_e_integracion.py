"""Los planogramas y la integración con el ERP pasan al plan pago (decisión del
dueño, 2026-11-26): «La integración va incluida, pero armar planogramas también
es pago».

Lo que fijan estas pruebas, con el mismo criterio que los contratos:

* **Planogramas.** En plan gratis, guardar uno —borrador, publicar, destinos,
  quién publica— contesta 402 con ``X-Plan: gratis``. Lo que ya había se ve
  (la cara, sus versiones, el resumen del plano) y sigue corriendo (su guía
  publicada se lee, se copia el enlace, se descarta un borrador). Con el plan
  activo, lo de siempre; sin fila de plan (Galerías, los de antes), nada cambia.
* **Integración.** En plan gratis generar una llave contesta 402; revocar,
  siempre. La API con llave contesta 402 con un ``detail`` en español en
  lecturas y escrituras, salvo ``GET /estado``, que contesta y dice el plan. Al
  bajar a gratis las llaves no se borran: vuelven a servir al volver a pago.
* **Lo que se le dice al cliente**: la lista de lo que incluye cada plan.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import pytest

from plan_ayudas import fundar, hoy, miembro, operadora

INT_01 = {"id": "f-INT-01", "code": "INT-01", "sede": "NAVE", "type": "metro", "label": "INT-01",
          "cx": 2, "cz": 2, "rotY": 0, "w": 1, "d": 1, "h": 0.05, "color": "#818cf8", "rentable": False}


def _plano(client, h):
    r = client.put("/api/layout/NAVE", headers=h, json={"fixtures": [INT_01], "base_updated_at": None})
    assert r.status_code == 200, r.text


def _rect(u0, u1):
    return [[u0, 0.0], [u1, 0.0], [u1, 1.0], [u0, 1.0]]


def _destino(client, h, nombre="Lácteos"):
    return client.post("/api/planogramas/destinos", headers=h,
                       json={"sede": "NAVE", "nombre": nombre, "tipo": "categoria", "color": "d1"})


def _cara(client, h):
    return client.get("/api/planogramas/cara", headers=h, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"})


def _borrador(client, h, destino_id, version, u1=0.5):
    return client.put("/api/planogramas/borrador", headers=h, json={
        "sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "version": version,
        "piezas": [{"destino_id": destino_id, "pb": int(u1 * 10000), "vertices": _rect(0, u1)}]})


def _publicar(client, h, version):
    return client.post("/api/planogramas/publicar", headers=h, json={
        "sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "version": version, "rige_desde": hoy().isoformat()})


def _bajar(client, op, slug="mercadonuevo"):
    r = client.put(f"/api/plataforma/clientes/{slug}/plan", headers=op, json={"plan": "gratis", "motivo": "No renovó"})
    assert r.status_code == 200, r.text


def _activar(slug="mercadonuevo", ref="TRF-9"):
    from app.services import plan as plan_srv

    plan_srv.activar_plan(slug, origen="operadora", referencia_pago=ref, actor="op@x.example")


def _es_del_plan(r) -> bool:
    return r.status_code == 402 and r.headers.get("x-plan") == "gratis"


# ════════════════════════════════════════════════════════════════════════════
# Planogramas
# ════════════════════════════════════════════════════════════════════════════

def test_en_gratis_se_lee_la_cara_pero_no_se_guarda_nada(gratis):
    from app.plan import PLANOGRAMAS_SON_DEL_PLAN_PAGO

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    _plano(gratis, duena)
    cara = _cara(gratis, duena)
    assert cara.status_code == 200 and cara.json()["permisos"]["planificar"] is True
    assert gratis.get("/api/planogramas/resumen", headers=duena, params={"sede": "NAVE"}).status_code == 200
    assert gratis.get("/api/planogramas/caras", headers=duena, params={"sede": "NAVE"}).status_code == 200
    assert gratis.get("/api/planogramas/destinos", headers=duena, params={"sede": "NAVE"}).status_code == 200

    r = _destino(gratis, duena)
    assert _es_del_plan(r) and r.json()["detail"] == PLANOGRAMAS_SON_DEL_PLAN_PAGO
    assert _es_del_plan(_borrador(gratis, duena, 1, 0))
    assert _es_del_plan(_publicar(gratis, duena, 0))
    assert _es_del_plan(gratis.put("/api/planogramas/ajustes", headers=duena, json={"quien_publica": "equipo"}))
    # Nada quedó escrito.
    assert _cara(gratis, duena).json()["planograma"]["version"] == 0
    assert gratis.get("/api/planogramas/destinos", headers=duena, params={"sede": "NAVE"}).json() == []


def test_con_el_plan_activo_es_lo_de_siempre_y_al_bajar_lo_publicado_sigue_corriendo(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    _plano(gratis, duena)

    # En pago: destino, borrador y publicar, como hoy.
    d = _destino(gratis, duena)
    assert d.status_code == 201, d.text
    destino = d.json()["id"]
    assert _borrador(gratis, duena, destino, 0).status_code == 200
    pub = _publicar(gratis, duena, 1)
    assert pub.status_code == 200, pub.text
    version_id = pub.json()["planograma"]["vigente"]["id"]
    assert _borrador(gratis, duena, destino, 2, u1=0.4).status_code == 200  # un borrador de la siguiente

    _bajar(gratis, op)

    # Lo que había se ve: la cara con su vigente y su borrador, la versión, el resumen.
    cara = _cara(gratis, duena).json()
    assert cara["planograma"]["vigente"]["numero"] == 1 and cara["planograma"]["borrador"] is not None
    assert gratis.get("/api/planogramas/version", headers=duena, params={"id": version_id}).status_code == 200
    assert gratis.get("/api/planogramas/resumen", headers=duena, params={"sede": "NAVE"}).json()["caras"]
    # Y sigue corriendo: la guía publicada se lee, se saca su enlace y ése abre
    # la hoja sin sesión; su ficha de montaje se lee.
    assert gratis.get("/api/guia", headers=duena, params={"version": version_id}).status_code == 200
    enlace = gratis.post("/api/planogramas/guia/enlace", headers=duena, json={"version_id": version_id})
    assert enlace.status_code == 200, enlace.text
    token = enlace.json()["url"].split("&t=")[1]
    from urllib.parse import unquote

    assert gratis.get("/api/guia", headers={"Authorization": f"Bearer {unquote(token)}"}).status_code == 200
    assert gratis.get("/api/planogramas/supervision/version", headers=duena, params={"id": version_id}).status_code == 200
    r = gratis.post("/api/planogramas/supervision/revisar", headers=duena,
                    json={"version_id": version_id, "resultado": "coincide", "en_la_tienda": True})
    assert r.status_code == 200, r.text

    # Guardar, no.
    version = _cara(gratis, duena).json()["planograma"]["version"]
    assert _es_del_plan(_borrador(gratis, duena, destino, version, u1=0.3))
    assert _es_del_plan(_publicar(gratis, duena, version))
    assert _es_del_plan(gratis.patch(f"/api/planogramas/destinos/{destino}", headers=duena, json={"nombre": "Otro"}))
    # Descartar el borrador que quedó, sí: no guarda nada nuevo.
    r = gratis.post("/api/planogramas/descartar", headers=duena,
                    json={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "version": version})
    assert r.status_code == 200, r.text
    assert _cara(gratis, duena).json()["planograma"]["vigente"]["numero"] == 1

    # De vuelta en pago, se guarda otra vez.
    _activar()
    version = _cara(gratis, duena).json()["planograma"]["version"]
    assert _borrador(gratis, duena, destino, version, u1=0.3).status_code == 200
    assert _publicar(gratis, duena, version + 1).status_code == 200


def test_el_equipo_en_gratis_recibe_el_402_sin_plata_y_quien_publica_le_sigue_siendo_ajeno(gratis):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    _plano(gratis, duena)
    tito = miembro(gratis, "mercadonuevo", "tito@mercado.example", "worker")
    r = _borrador(gratis, tito, 1, 0)
    assert _es_del_plan(r)
    assert "$" not in r.text
    # «Quién publica» es de administración: al trabajador, el 403 de siempre, no un 402.
    r = gratis.put("/api/planogramas/ajustes", headers=tito, json={"quien_publica": "equipo"})
    assert r.status_code == 403 and "x-plan" not in r.headers


def test_sin_fila_de_plan_nada_cambia(client, admin):
    """Galerías (la base principal, sin fila de plan): planifica y publica como siempre."""
    _plano(client, admin)
    d = _destino(client, admin)
    assert d.status_code == 201, d.text
    assert _borrador(client, admin, d.json()["id"], 0).status_code == 200
    assert _publicar(client, admin, 1).status_code == 200
    assert client.put("/api/planogramas/ajustes", headers=admin, json={"quien_publica": "admin"}).status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# La integración con el ERP
# ════════════════════════════════════════════════════════════════════════════

@pytest.fixture()
def erp(monkeypatch):
    monkeypatch.setenv("INTEGRACION_ERP", "1")


def _llave(client, h, nombre="ERP"):
    return client.post("/api/integracion/app/llaves", headers=h, json={"nombre": nombre})


def _con(secreto):
    return {"Authorization": f"Bearer {secreto}"}


def test_en_gratis_no_se_genera_una_llave_y_la_tarjeta_dice_el_plan(gratis, erp):
    from app.plan import INTEGRACION_ES_DEL_PLAN_PAGO

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    r = _llave(gratis, duena)
    assert _es_del_plan(r) and r.json()["detail"] == INTEGRACION_ES_DEL_PLAN_PAGO
    t = gratis.get("/api/integracion/app/tarjeta", headers=duena)
    assert t.status_code == 200 and t.json()["plan"] == "gratis" and t.json()["llaves"] == []
    # Un administrador que no es dueño: el 403 de siempre, antes que el plan.
    beto = miembro(gratis, "mercadonuevo", "beto@mercado.example", "admin")
    r = _llave(gratis, beto)
    assert r.status_code == 403 and "x-plan" not in r.headers


def test_bajar_a_gratis_deja_las_llaves_sin_servir_salvo_el_estado_y_al_volver_sirven(gratis, erp, monkeypatch):
    from app.plan import INTEGRACION_API_ES_DEL_PLAN_PAGO

    op = operadora(gratis, monkeypatch)
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    _plano(gratis, duena)
    una = _llave(gratis, duena, "Postman").json()
    otra = _llave(gratis, duena, "ERP").json()
    estado = gratis.get("/api/integracion/v1/estado", headers=_con(una["llave"]))
    assert estado.status_code == 200 and estado.json()["plan"] == "pago" and estado.json()["integracion_activa"] is True
    assert "aviso" not in estado.json()
    assert gratis.get("/api/integracion/v1/sedes", headers=_con(una["llave"])).status_code == 200

    _bajar(gratis, op)

    # El «ping» contesta y dice por qué no pasa lo demás.
    e = gratis.get("/api/integracion/v1/estado", headers=_con(una["llave"]))
    assert e.status_code == 200, e.text
    assert e.json()["plan"] == "gratis" and e.json()["integracion_activa"] is False
    assert e.json()["aviso"] == INTEGRACION_API_ES_DEL_PLAN_PAGO
    # Lo demás, lecturas y escrituras: 402 con un texto que se entiende en Postman.
    pedidos = [
        ("GET", "/api/integracion/v1/sedes", None),
        ("GET", "/api/integracion/v1/proveedores", None),
        ("GET", "/api/integracion/v1/productos", None),
        ("PUT", "/api/integracion/v1/productos", {"productos": [{"id_externo": "1", "nombre": "Leche"}]}),
        ("DELETE", "/api/integracion/v1/productos/1", None),
        ("GET", "/api/integracion/v1/ventas", None),
        ("PUT", "/api/integracion/v1/ventas", {"ventas": []}),
        ("GET", "/api/integracion/v1/cobros", None),
        ("POST", "/api/integracion/v1/cobros/C-1/resultado", {"estado": "registrado", "documento": "1"}),
    ]
    for metodo, ruta, cuerpo in pedidos:
        r = gratis.request(metodo, ruta, headers=_con(una["llave"]), json=cuerpo)
        assert _es_del_plan(r), (metodo, ruta, r.status_code, r.text)
        assert r.json()["detail"] == INTEGRACION_API_ES_DEL_PLAN_PAGO
    # Las llaves no se borraron; generar no se puede; revocar, sí.
    t = gratis.get("/api/integracion/app/tarjeta", headers=duena).json()
    assert t["plan"] == "gratis" and {l["nombre"] for l in t["llaves"]} == {"Postman", "ERP"}
    assert _es_del_plan(_llave(gratis, duena, "Nueva"))
    assert gratis.delete(f"/api/integracion/app/llaves/{otra['id']}", headers=duena).status_code == 200
    # Una llave revocada sigue siendo un 401, en gratis también.
    assert gratis.get("/api/integracion/v1/estado", headers=_con(otra["llave"])).status_code == 401

    _activar()
    assert gratis.get("/api/integracion/v1/sedes", headers=_con(una["llave"])).status_code == 200
    assert gratis.get("/api/integracion/v1/estado", headers=_con(una["llave"])).json()["plan"] == "pago"
    assert _llave(gratis, duena, "Nueva").status_code == 200


def test_apagada_sigue_siendo_404_tambien_en_gratis(gratis, monkeypatch):
    """El interruptor manda antes que el plan: apagada no existe para nadie."""
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.delenv("INTEGRACION_ERP", raising=False)
    assert _llave(gratis, duena).status_code == 404
    assert gratis.get("/api/integracion/app/tarjeta", headers=duena).status_code == 404


# ════════════════════════════════════════════════════════════════════════════
# Lo que se le dice al cliente
# ════════════════════════════════════════════════════════════════════════════

def test_la_lista_de_cada_plan_dice_la_verdad_nueva(gratis, monkeypatch):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.delenv("INTEGRACION_ERP", raising=False)
    p = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert not any("planograma" in x.lower() for x in p["incluye_gratis"])
    assert any("planograma" in x.lower() for x in p["incluye_pago"])
    # Apagada, la integración no se promete.
    assert not any("erp" in x.lower() for x in p["incluye_pago"] + p["incluye_gratis"])
    monkeypatch.setenv("INTEGRACION_ERP", "1")
    p = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert any("ERP" in x and "sin costo aparte" in x for x in p["incluye_pago"])
    assert not any("erp" in x.lower() for x in p["incluye_gratis"])
