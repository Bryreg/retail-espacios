"""«Retirar el planograma publicado» (decisión del dueño, 2026-11-28) y la sede
de ejemplo con el cobro por sede.

· Retirar: la vigente y las programadas dejan de regir (estado «retirada»),
  no se borran, la cara queda sin planograma publicado y lo retirado queda de
  borrador para volver a publicarlo. Es dar de baja: no pide que la sede esté
  en el plan (se puede retirar en una sede fuera del plan); con el cobro por
  sede, la sede deja de contarse en uso. Sólo quien administra. La guía de esa
  versión: el enlace contesta 410; con sesión se lee, «retirada». Existe con o
  sin `COBRO_POR_SEDE`. En plan gratis contesta lo de toda baja (402, salvo
  `PLAN_GRATIS_DEJA_CANCELAR`).
· La sede de ejemplo, con la regla: nunca en el plan, no se agrega ni se paga,
  no cuenta en uso y no guarda nada nuevo (el aviso dice que es para
  practicar). En plan gratis, como hoy.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
from datetime import date, timedelta

import pytest

from plan_ayudas import fundar, hoy, miembro, operadora, pedido, plano

PRECIOS = {"PLAN_PRECIO_COP": "490000", "PLAN_PRECIO_UNIDAD": "sede_mes", "PLAN_DESCUENTO_DESDE_SEDE": "6",
           "PLAN_DESCUENTO_PCT": "20", "PLAN_COTIZAR_MAS_DE_SEDES": "10"}
SUSCRIPCION = {"modo": "manual", "valor_cop": 490_000, "unidad": "sede_mes", "cantidad": 1}


def _muro(sede: str) -> dict:
    return {"id": f"f-{sede}-INT-01", "code": "INT-01", "sede": sede, "type": "metro", "label": "INT-01",
            "cx": 2, "cz": 2, "rotY": 0, "w": 1, "d": 1, "h": 0.05, "color": "#818cf8", "rentable": False}


def _con_muro(client, cab, sede):
    r = client.put(f"/api/layout/{sede}", headers=cab, json={"fixtures": [_muro(sede)], "base_updated_at": None})
    assert r.status_code == 200, r.text


def _publicar(client, cab, sede, version=0):
    d = client.post("/api/planogramas/destinos", headers=cab, json={"sede": sede, "nombre": "Lácteos", "tipo": "categoria",
                                                                     "color": "d1"})
    assert d.status_code == 201, d.text
    base = {"sede": sede, "fixture_id": f"f-{sede}-INT-01", "cara": "A"}
    r = client.put("/api/planogramas/borrador", headers=cab, json={**base, "version": version, "piezas": [
        {"destino_id": d.json()["id"], "pb": 4000, "vertices": [[0, 0], [0.4, 0], [0.4, 1], [0, 1]]}]})
    assert r.status_code == 200, r.text
    r = client.post("/api/planogramas/publicar", headers=cab, json={**base, "version": version + 1,
                                                                    "rige_desde": hoy().isoformat()})
    assert r.status_code == 200, r.text
    # Lo que manda la pantalla para retirar: la cara y su versión optimista.
    return {**base, "version": r.json()["planograma"]["version"]}, r.json()


def _en_uso(slug):
    from app.clientes import buscar, sesion_de
    from app.services import cobro_por_sede

    db = sesion_de(buscar(slug))
    try:
        return cobro_por_sede.en_uso(db)
    finally:
        db.close()


@pytest.fixture()
def encendido(gratis, monkeypatch):
    for k, v in PRECIOS.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setenv("COBRO_POR_SEDE", "1")
    return gratis


def _activo(client, monkeypatch, *, ejemplo=False):
    if not ejemplo:
        monkeypatch.setenv("SEDE_DE_EJEMPLO", "0")
    op = operadora(client, monkeypatch)
    duena = fundar(client, "uid-m", "ana@mercado.example", "mercado", "Mercado")
    _con_muro(client, duena, "NORTE")
    plano(client, duena, "SUR")
    r = client.post("/api/plataforma/clientes/mercado/plan/activar", headers=op,
                    json={"referencia_pago": "TRF-1", "sede": "NORTE", "suscripcion": SUSCRIPCION})
    assert r.status_code == 200, r.text
    return duena, op


def test_retirar_en_una_sede_fuera_del_plan_y_la_sede_deja_de_estar_en_uso(encendido, monkeypatch):
    duena, op = _activo(encendido, monkeypatch)
    base, _ = _publicar(encendido, duena, "NORTE")
    assert _en_uso("mercado")["NORTE"]["planogramas"] == 1
    # NORTE sale del plan (lo pagado queda marcado): guardar no, retirar sí.
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SedeDelPlan

    reg = sesion_registro()
    try:
        reg.query(SedeDelPlan).filter(SedeDelPlan.nombre_sede == "NORTE").update({SedeDelPlan.en_papelera: True})
        reg.commit()
    finally:
        reg.close()
    r = encendido.post("/api/planogramas/destinos", headers=duena, json={"sede": "NORTE", "nombre": "X", "tipo": "categoria", "color": "d1"})
    assert r.status_code == 402
    r = encendido.post("/api/planogramas/retirar", headers=duena, json=base)
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert cuerpo["planograma"]["vigente"] is None and cuerpo["planograma"]["programadas"] == []
    assert [v["estado"] for v in cuerpo["planograma"]["versiones"]] == ["retirada"]
    assert "NORTE" not in _en_uso("mercado")
    # En la cuenta del mes siguiente NORTE no se cuenta (sin otro uso).
    from app.services import cobro_por_sede

    siguiente = cobro_por_sede.fin_del_mes(hoy()) + timedelta(days=1)
    monkeypatch.setattr(cobro_por_sede, "hoy", lambda: siguiente)
    prop = cobro_por_sede.contar("mercado")
    assert prop is not None and prop["sedes_en_uso"] == 0 and prop["estado"] == "sin_cobro"
    # Retirar dos veces: no hay nada publicado.
    base = {**base, "version": cuerpo["planograma"]["version"]}
    assert encendido.post("/api/planogramas/retirar", headers=duena, json=base).status_code == 409
    # Queda en la bitácora del supermercado.
    from app.clientes import buscar, sesion_de
    from app.models.models import AuditEntry

    db = sesion_de(buscar("mercado"))
    try:
        assert db.query(AuditEntry).filter(AuditEntry.accion == "planograma.retirado").count() == 1
    finally:
        db.close()


def test_volver_a_publicar_lo_retirado(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    base, _ = _publicar(encendido, duena, "NORTE")
    r = encendido.post("/api/planogramas/retirar", headers=duena, json=base)
    assert r.status_code == 200
    # Lo que regía quedó de borrador: se publica otra vez con un toque.
    assert len(r.json()["planograma"]["borrador"]["piezas"]) == 1
    version = r.json()["planograma"]["version"]
    r = encendido.post("/api/planogramas/publicar", headers=duena, json={**base, "version": version,
                                                                         "rige_desde": hoy().isoformat()})
    assert r.status_code == 200, r.text
    assert r.json()["publicada"] == 2 and r.json()["planograma"]["vigente"]["numero"] == 2
    assert _en_uso("mercado")["NORTE"]["planogramas"] == 1


def test_el_trabajador_no_puede_retirar_y_la_guia_del_enlace_deja_de_mostrarse(client, monkeypatch, admin):
    """Sin `COBRO_POR_SEDE` (y sin fila de plan): retirar existe igual."""
    monkeypatch.delenv("COBRO_POR_SEDE", raising=False)
    _con_muro(client, admin, "NAVE")
    base, pub = _publicar(client, admin, "NAVE")
    vid = pub["planograma"]["vigente"]["id"]
    enlace = client.post("/api/planogramas/guia/enlace", headers=admin, json={"version_id": vid})
    assert enlace.status_code == 200, enlace.text
    from urllib.parse import parse_qs, urlparse

    token = parse_qs(urlparse(enlace.json()["url"]).query)["t"][0]
    guia = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/guia", headers=guia).status_code == 200
    trab = client.post("/api/auth/login", json={"username": "worker", "password": "clave-worker"}).json()
    if "access_token" in trab:
        r = client.post("/api/planogramas/retirar", headers={"Authorization": f"Bearer {trab['access_token']}"}, json=base)
        assert r.status_code == 403, r.text
    r = client.post("/api/planogramas/retirar", headers=admin, json=base)
    assert r.status_code == 200, r.text
    r = client.get("/api/guia", headers=guia)
    assert r.status_code == 410 and "se retiró" in r.json()["detail"]
    assert client.post("/api/guia/aviso", headers=guia, json={"estado": "montada"}).status_code == 410
    con_sesion = client.get(f"/api/guia?version={vid}", headers=admin)
    assert con_sesion.status_code == 200 and con_sesion.json()["version"]["estado"] == "retirada"


def test_el_trabajador_recibe_403(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    base, _ = _publicar(encendido, duena, "NORTE")
    trab = miembro(encendido, "mercado", "trab@mercado.example", "worker")
    assert encendido.post("/api/planogramas/retirar", headers=trab, json=base).status_code == 403
    assert _en_uso("mercado")["NORTE"]["planogramas"] == 1


def test_en_plan_gratis_retirar_contesta_lo_de_toda_baja(gratis, monkeypatch):
    duena = fundar(gratis, "uid-g", "ana@gratis.example", "gratismk", "Gratis")
    _con_muro(gratis, duena, "NORTE")
    base = {"sede": "NORTE", "fixture_id": "f-NORTE-INT-01", "cara": "A", "version": 0}
    r = gratis.post("/api/planogramas/retirar", headers=duena, json=base)
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis"
    monkeypatch.setenv("PLAN_GRATIS_DEJA_CANCELAR", "1")
    r = gratis.post("/api/planogramas/retirar", headers=duena, json=base)
    assert r.status_code == 409  # pasa la compuerta: no hay nada publicado


# ════════════════════════════════════════════════════════════════════════════
# La sede de ejemplo con el cobro por sede
# ════════════════════════════════════════════════════════════════════════════

def test_la_sede_de_ejemplo_no_se_cobra_ni_se_agrega_ni_guarda(encendido, monkeypatch):
    monkeypatch.delenv("SEDE_DE_EJEMPLO", raising=False)
    duena, _op = _activo(encendido, monkeypatch, ejemplo=True)
    from app.clientes import buscar, sesion_de
    from app.services import cobro_por_sede, sede_de_ejemplo

    db = sesion_de(buscar("mercado"))
    try:
        ejemplo = sede_de_ejemplo.nombre(db)
    finally:
        db.close()
    assert ejemplo
    # Sus contratos sembrados no la ponen en uso (no se cobran).
    assert ejemplo not in _en_uso("mercado")
    # No guarda nada nuevo: el aviso dice que es para practicar.
    r = encendido.post("/api/planogramas/destinos", headers=duena,
                       json={"sede": ejemplo, "nombre": "X", "tipo": "categoria", "color": "d1"})
    assert r.status_code == 402 and r.headers["x-plan"] == "sede"
    assert r.json()["ejemplo"] == ejemplo and "para practicar" in r.json()["detail"]
    assert "sede propia" in r.json()["detail"] and "se puede borrar" in r.json()["detail"]
    # No se agrega ni se paga.
    for ruta in ("/api/clientes/mi-plan/sedes/solicitud", "/api/clientes/mi-plan/sedes/pago-en-linea"):
        r = encendido.post(ruta, headers=duena, json={"sede": ejemplo})
        assert r.status_code in (404, 409), (ruta, r.status_code)
    r = encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=duena, json={"sede": ejemplo})
    assert r.status_code == 409 and "para practicar" in r.json()["detail"]
    pantalla = encendido.get("/api/clientes/mi-plan/sedes", headers=duena).json()
    assert pantalla["sede_de_ejemplo"] == ejemplo
    assert ejemplo not in [s["sede"] for s in pantalla["sedes"]]
    # Y no entra en la cuenta del mes siguiente.
    siguiente = cobro_por_sede.fin_del_mes(hoy()) + timedelta(days=1)
    monkeypatch.setattr(cobro_por_sede, "hoy", lambda: siguiente)
    prop = cobro_por_sede.contar("mercado")
    assert ejemplo not in [d["sede"] for d in prop["detalle"]]


def test_en_plan_gratis_la_sede_de_ejemplo_sigue_como_hoy(encendido, monkeypatch):
    monkeypatch.delenv("SEDE_DE_EJEMPLO", raising=False)
    duena = fundar(encendido, "uid-e", "ana@ej.example", "ejgratis", "Ej Gratis")
    from app.clientes import buscar, sesion_de
    from app.services import sede_de_ejemplo

    db = sesion_de(buscar("ejgratis"))
    try:
        ejemplo = sede_de_ejemplo.nombre(db)
    finally:
        db.close()
    r = encendido.post("/api/planogramas/destinos", headers=duena,
                       json={"sede": ejemplo, "nombre": "X", "tipo": "categoria", "color": "d1"})
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis"  # el de siempre
