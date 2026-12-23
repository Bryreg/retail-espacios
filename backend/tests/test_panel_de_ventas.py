"""Lo que el Panel de ventas (etapa 5 A del rediseño) le pide al servidor.

La etapa no cambia la base: lee y escribe en tablas que ya existían.

· ``GET /api/ventas?sede=``: a qué venta pertenece cada contrato o reserva
  (sólo ids). Lo de antes de las ventas no sale: es una «venta de uno».
· ``GET /api/bitacora/?desde=&sede=``: «Hecho hoy», lo de la sede desde hoy,
  con quién lo hizo.
· ``POST /api/montajes/{lease_id}/recordar``: «Recordarle a …», sólo a quien
  monta, sin precios, una vez al día; sin nadie a quien avisar, 409.
· ``POST /api/mounts/desde-la-oficina``: «Subir la foto tú»; se deshace
  durante 10 minutos (``DELETE /api/mounts/{id}``), como «Aprobar»
  (``DELETE /api/mounts/{id}/verificacion``). «Pedir otra foto» no.
"""
import pytest

from tests import test_participaciones as tp
from tests import test_vender_contrato as tv
from tests import test_ventas as tvv

RELOJ = tp.RELOJ
D = tp.D
FOTO = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
CORRIENDO = {"desde": D(2026, 10, 1), "hasta": D(2026, 12, 31)}


def _un_contrato(client, admin, espacio="GON-02", **extra):
    r = tv._vender(client, admin, tv._pedido(tv._entera(espacio, 130_000), **{**CORRIENDO, **extra}))
    (lease_id,) = [c["lease_id"] for c in r["contratos"]]
    return lease_id


def _armado_que_salio(client, admin, monkeypatch, espacio="GON-02"):
    """Un contrato que corre, con su planometría: el armado ya le llegó a quien monta."""
    enviados = tv._correos(monkeypatch, client, admin)
    lease_id = _un_contrato(client, admin, espacio)
    tv._planometria(client, admin, lease_id)
    return lease_id, enviados


@RELOJ
def test_las_ventas_de_la_sede_solo_ids_y_lo_de_antes_no_sale(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    tv._correos(monkeypatch, client, admin)
    suelto = _un_contrato(client, admin, "NEV-03-PU1")
    r = tvv._vender(client, admin, tvv._venta(
        tvv._pedido(tv._entera("GON-02", 130_000), tv._entera("GON-02-B", 120_000)),
        tvv._pedido(tv._entera("NEV-03-PU2", 90_000), proveedor="Café (ejemplo)", correo="m@cafe.ejemplo"),
    ))
    ids = sorted(c["lease_id"] for p in r["pedidos"] for c in p["contratos"])

    leidas = client.get("/api/ventas", params={"sede": "nave"}, headers=admin)
    assert leidas.status_code == 200, leidas.text
    lineas = leidas.json()["lineas"]
    assert sorted(x["lease_id"] for x in lineas) == ids
    assert {x["venta_id"] for x in lineas} == {r["venta_id"]}
    assert suelto not in [x["lease_id"] for x in lineas], "un contrato de antes es una venta de uno"
    # Sólo ids: ni plata ni proveedor.
    assert all(set(x) == {"venta_id", "lease_id", "reserva_id", "participacion_id"} for x in lineas)
    assert "130" not in leidas.text and "Café" not in leidas.text
    # Otra sede no ve las de NAVE; quien monta no entra.
    assert client.get("/api/ventas", params={"sede": "OTRA"}, headers=admin).json() == {"lineas": []}
    assert client.get("/api/ventas", params={"sede": "NAVE"}, headers=worker).status_code == 403


@RELOJ
def test_hecho_hoy_es_lo_de_la_sede_desde_hoy_con_quien_lo_hizo(client, admin, monkeypatch):
    tp._plano(client, admin)
    tv._correos(monkeypatch, client, admin)
    lease_id = _un_contrato(client, admin)
    from app.models.models import AuditEntry
    from datetime import datetime, timezone

    db = tp._bd()
    try:
        # Una de ayer y una de otra sede: ninguna es de «Hecho hoy» en NAVE.
        db.add(AuditEntry(at=datetime(2026, 10, 16, 15, 0, tzinfo=timezone.utc), rol="admin", ip="-",
                          accion="contrato.alta", entidad="espacio", entidad_id="NAVE-PUN-01", detalle="NAVE-PUN-01 · ayer"))
        db.add(AuditEntry(at=datetime(2026, 10, 17, 14, 0, tzinfo=timezone.utc), rol="admin", ip="-",
                          accion="contrato.alta", entidad="espacio", entidad_id="CENTRO-PUN-01",
                          detalle="CENTRO-PUN-01 · otra sede · andres@super.ejemplo"))
        db.commit()
    finally:
        db.close()

    r = client.get("/api/bitacora/", params={"desde": "2026-10-17T05:00:00Z", "sede": "NAVE"}, headers=admin)
    assert r.status_code == 200, r.text
    lineas = r.json()
    assert lineas, "el contrato de hoy en NAVE"
    assert all("NAVE-" in ((x["entidad_id"] or "") + (x["detalle"] or "")) for x in lineas)
    assert not any("ayer" in (x["detalle"] or "") for x in lineas)
    assert not any("CENTRO" in (x["detalle"] or "") for x in lineas)
    assert {"quien", "tuyo"} <= set(lineas[0])
    # Sin filtros, lo de siempre: también lo de otra sede, con quién lo hizo.
    todas = client.get("/api/bitacora/", headers=admin).json()
    (centro,) = [x for x in todas if (x["entidad_id"] or "") == "CENTRO-PUN-01"]
    assert centro["quien"] == "andres@super.ejemplo" and centro["tuyo"] is False
    assert lease_id


@RELOJ
def test_recordarle_solo_a_quien_monta_sin_precios_una_vez_al_dia(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    lease_id, enviados = _armado_que_salio(client, admin, monkeypatch)
    assert client.post(f"/api/montajes/{lease_id}/recordar", headers=worker).status_code == 403
    antes = len(enviados)

    r = client.post(f"/api/montajes/{lease_id}/recordar", headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["a"] == ["m@x.co"]
    salieron = enviados[antes:]
    assert [to for to, _a, _h in salieron] == [["m@x.co"]], "sólo a quien monta"
    assert "$" not in salieron[0][2] and "130.000" not in salieron[0][2]
    bit = client.get("/api/bitacora/", params={"accion": "montaje.recordado"}, headers=admin).json()
    assert len(bit) == 1 and bit[0]["titulo"] == "Armado recordado a quien monta"

    otra = client.post(f"/api/montajes/{lease_id}/recordar", headers=admin)
    assert otra.status_code == 409 and otra.json()["detail"]["code"] == "ya_recordado"
    assert len(enviados) == antes + 1


@RELOJ
def test_recordarle_sin_a_quien_avisar_o_sin_armado_no_manda_nada(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    sin_armado = _un_contrato(client, admin)
    r = client.post(f"/api/montajes/{sin_armado}/recordar", headers=admin)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "sin_armado"

    tv._planometria(client, admin, sin_armado)
    assert client.put("/api/notifications/contacts", json={"gerente": ["g@x.co"], "by_sede": {}},
                      headers=admin).status_code == 200
    antes = len(enviados)
    r = client.post(f"/api/montajes/{sin_armado}/recordar", headers=admin)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "sin_a_quien"
    assert "Configuración › Equipo" in r.json()["detail"]["message"]
    assert len(enviados) == antes
    assert client.get("/api/bitacora/", params={"accion": "montaje.recordado"}, headers=admin).json() == []


@RELOJ
def test_subir_la_foto_tu_aprueba_y_se_deshace(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    lease_id, enviados = _armado_que_salio(client, admin, monkeypatch)
    antes = len(enviados)
    datos = {"space_code": "NAVE-GON-02", "sede": "NAVE", "aprobada": "true"}
    foto = {"foto": ("foto.jpg", FOTO, "image/jpeg")}
    assert client.post("/api/mounts/desde-la-oficina", headers=worker, data=datos, files=foto).status_code == 403

    r = client.post("/api/mounts/desde-la-oficina", headers=admin, data=datos, files=foto)
    assert r.status_code == 201, r.text
    m = r.json()
    assert m["estado"] == "montado" and m["verificacion"]["resultado"] == "coincide"
    assert len(enviados) == antes, "a quien monta se le quita la tarea, sin correo"
    assert client.get("/api/bitacora/", params={"accion": "montaje.subido"}, headers=admin).json()[0]["texto"]

    assert client.delete(f"/api/mounts/{m['id']}", headers=worker).status_code == 403
    d = client.delete(f"/api/mounts/{m['id']}", headers=admin)
    assert d.status_code == 200, d.text
    assert m["id"] not in [x["id"] for x in client.get("/api/mounts/", headers=admin).json()]
    assert client.delete(f"/api/mounts/{m['id']}", headers=admin).status_code == 404
    assert lease_id


@RELOJ
def test_aprobar_se_deshace_pedir_otra_foto_no(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    _armado_que_salio(client, admin, monkeypatch)
    m = client.post("/api/mounts/", headers=worker, data={"space_code": "NAVE-GON-02", "estado": "montado", "sede": "NAVE"},
                    files={"foto": ("m.jpg", FOTO, "image/jpeg")}).json()
    assert client.post(f"/api/mounts/{m['id']}/verificar", headers=admin, json={"resultado": "coincide"}).status_code == 200
    d = client.delete(f"/api/mounts/{m['id']}/verificacion", headers=admin)
    assert d.status_code == 200, d.text
    (de_nuevo,) = [x for x in client.get("/api/mounts/", headers=admin).json() if x["id"] == m["id"]]
    assert de_nuevo["verificacion"] is None, "vuelve a «Foto por revisar»"

    assert client.post(f"/api/mounts/{m['id']}/verificar", headers=admin,
                       json={"resultado": "no_coincide", "nota": "Falta el cartel"}).status_code == 200
    r = client.delete(f"/api/mounts/{m['id']}/verificacion", headers=admin)
    assert r.status_code == 409 and "no se deshace" in r.text
    # La subida de quien monta no se deshace desde acá.
    assert client.delete(f"/api/mounts/{m['id']}", headers=admin).status_code == 409


@RELOJ
def test_pasados_10_minutos_ya_no_se_deshace(client, admin, monkeypatch):
    from datetime import datetime, timedelta, timezone

    from app.models.models import MountConfirmation
    from app.models.vender import VerificacionDeMontaje

    tp._plano(client, admin)
    _armado_que_salio(client, admin, monkeypatch)
    m = client.post("/api/mounts/desde-la-oficina", headers=admin,
                    data={"space_code": "NAVE-GON-02", "sede": "NAVE", "aprobada": "true"},
                    files={"foto": ("foto.jpg", FOTO, "image/jpeg")}).json()
    db = tp._bd()
    try:
        hace = datetime.now(timezone.utc) - timedelta(minutes=11)
        db.get(MountConfirmation, m["id"]).confirmado_en = hace
        db.query(VerificacionDeMontaje).filter(VerificacionDeMontaje.montaje_id == m["id"]).update({"verificada_en": hace})
        db.commit()
    finally:
        db.close()
    for url in (f"/api/mounts/{m['id']}", f"/api/mounts/{m['id']}/verificacion"):
        r = client.delete(url, headers=admin)
        assert r.status_code == 409 and "Ya no se puede deshacer" in r.text, url


@pytest.mark.parametrize("metodo,ruta", [
    ("POST", "/api/montajes/{lease_id}/recordar"),
    ("POST", "/api/mounts/desde-la-oficina"),
    ("DELETE", "/api/mounts/{montaje_id}"),
    ("DELETE", "/api/mounts/{montaje_id}/verificacion"),
])
def test_las_rutas_nuevas_que_escriben_son_de_administracion(client, metodo, ruta):
    from app.auth import require_admin
    from tests.test_bitacora_en_toda_escritura import _dependencias, _planas

    from app.main import app

    (r,) = [r for p, r in _planas(app.routes) if p == ruta and metodo in r.methods]
    assert require_admin in set(_dependencias(r.dependant)), ruta
