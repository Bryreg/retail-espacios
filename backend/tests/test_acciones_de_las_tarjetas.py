"""Las acciones de las tarjetas del Panel de ventas (etapa 5 C del rediseño;
MAPA §3.1, §3.3 y la tabla de la ronda 16). La base no cambia: se escribe en
tablas que ya existían.

Lo que no le avisa a nadie se deshace durante 10 minutos (decisión del dueño
del 23 dic 2026); lo que manda un correo, no:

· ``PATCH /api/reservas/{id}/caduca``: «Darle 7 días más» (sin pasar del
  último día de lo apartado). Se deshace.
· ``POST /api/reservas/{id}/soltar``: «Soltarlo ya». Se deshace.
· ``DELETE /api/reservas/{id}?motivo=``: «Cancelar el apartado…», el motivo
  sólo a la bitácora. Se deshace.
· ``POST /api/reservas/{id}/deshacer``: lo último de ese apartado, si fue hace
  10 minutos o menos; volver a apartar revisa que nadie haya vendido el espacio.
· ``DELETE /api/cobros/{lease_id}/cortes/{periodo_desde}``: el «Deshacer» de
  «Anotar las ventas».
· ``POST /api/montajes/{lease_id}/rearmar``: «Volver a mandarlo a armar»: el
  «no se pudo» queda archivado y a quien monta le llega el armado otra vez, sin
  precios. Avisa: no se deshace.

Ninguna le manda nada al proveedor; todas son de administración y dejan su
línea en la bitácora, con título.
"""
from datetime import date, datetime, timedelta, timezone

import pytest

from tests import test_participaciones as tp
from tests import test_vender_contrato as tv
from tests.test_reservas_de_espacio import _reservar

RELOJ = tp.RELOJ
D = tp.D
FOTO = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"


def _reserva(reserva_id):
    from app.models.vender import ReservaDeEspacio

    db = tp._bd()
    try:
        r = db.get(ReservaDeEspacio, reserva_id)
        return (r.estado, r.caduca)
    finally:
        db.close()


def _bitacora(client, admin, accion):
    return client.get("/api/bitacora/", params={"accion": accion}, headers=admin).json()


@RELOJ
def test_darle_7_dias_mas_y_deshacerlo_sin_correos(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000))  # 1 – 30 nov, caduca el 25 oct
    rid = r["reserva_id"]
    assert client.patch(f"/api/reservas/{rid}/caduca", json={"dias": 7}, headers=worker).status_code == 403

    d = client.patch(f"/api/reservas/{rid}/caduca", json={"dias": 7}, headers=admin)
    assert d.status_code == 200, d.text
    assert d.json()["caduca"] == "2026-11-01"
    assert _reserva(rid) == ("viva", date(2026, 11, 1))
    (b,) = _bitacora(client, admin, "reserva_espacio.prorrogada")
    assert b["titulo"] == "Apartado con más días" and "2026-10-25→2026-11-01" in b["detalle"]
    assert "NAVE-GON-02" in b["detalle"], "«Hecho hoy» lo lee por el espacio de la sede"

    u = client.post(f"/api/reservas/{rid}/deshacer", headers=admin)
    assert u.status_code == 200, u.text
    assert u.json()["deshecho"] == "prorrogado"
    assert _reserva(rid) == ("viva", date(2026, 10, 25))
    (b,) = _bitacora(client, admin, "reserva_espacio.deshecha")
    assert b["titulo"] == "Cambio de un apartado, deshecho"
    # Lo último ya se deshizo: no hay nada más que deshacer.
    assert client.post(f"/api/reservas/{rid}/deshacer", headers=admin).status_code == 409
    # Ni al proveedor ni a nadie: no sale ningún correo.
    assert enviados == []


@RELOJ
def test_no_pasa_del_ultimo_dia_de_lo_apartado(client, admin):
    tp._plano(client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000), caduca=D(2026, 11, 27))
    d = client.patch(f"/api/reservas/{r['reserva_id']}/caduca", json={"dias": 7}, headers=admin)
    assert d.status_code == 200 and d.json()["caduca"] == "2026-11-30"
    otra = client.patch(f"/api/reservas/{r['reserva_id']}/caduca", json={"dias": 7}, headers=admin)
    assert otra.status_code == 409 and otra.json()["detail"]["code"] == "sin_mas_dias"
    assert client.patch(f"/api/reservas/{r['reserva_id']}/caduca", json={"dias": 90}, headers=admin).status_code == 422


@RELOJ
def test_soltarlo_ya_libera_hoy_y_se_deshace(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000))
    rid = r["reserva_id"]
    s = client.post(f"/api/reservas/{rid}/soltar", headers=admin)
    assert s.status_code == 200, s.text
    assert _reserva(rid) == ("viva", date(2026, 10, 16)), "caduca ayer: ya no toma nada"
    assert rid not in [x["id"] for x in client.get("/api/reservas", params={"sede": "NAVE"}, headers=admin).json()]
    (b,) = _bitacora(client, admin, "reserva_espacio.soltada")
    assert b["titulo"] == "Apartado soltado"

    u = client.post(f"/api/reservas/{rid}/deshacer", headers=admin)
    assert u.status_code == 200 and u.json()["deshecho"] == "soltado", u.text
    assert _reserva(rid) == ("viva", date(2026, 10, 25))
    assert enviados == []


@RELOJ
def test_cancelar_el_apartado_con_su_motivo_y_deshacerlo(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000))
    rid = r["reserva_id"]
    c = client.delete(f"/api/reservas/{rid}", params={"motivo": "El proveedor desistió"}, headers=admin)
    assert c.status_code == 204, c.text
    assert _reserva(rid)[0] == "cancelada"
    (b,) = _bitacora(client, admin, "reserva_espacio.baja")
    assert b["detalle"].startswith("NAVE-GON-02 · Lácteos del Valle · motivo: El proveedor desistió")

    u = client.post(f"/api/reservas/{rid}/deshacer", headers=admin)
    assert u.status_code == 200 and u.json()["deshecho"] == "cancelado", u.text
    assert _reserva(rid) == ("viva", date(2026, 10, 25))
    assert enviados == []


@RELOJ
def test_no_se_vuelve_a_apartar_si_entretanto_se_vendio(client, admin, monkeypatch):
    tp._plano(client, admin)
    tv._correos(monkeypatch, client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000))
    rid = r["reserva_id"]
    assert client.post(f"/api/reservas/{rid}/soltar", headers=admin).status_code == 200
    # Suelto, otro se lo lleva en las mismas fechas.
    tv._vender(client, admin, tv._pedido(tv._entera("GON-02", 500_000), proveedor="Café (ejemplo)"))
    u = client.post(f"/api/reservas/{rid}/deshacer", headers=admin)
    assert u.status_code == 409 and u.json()["detail"]["code"] == "choca", u.text
    assert _reserva(rid) == ("viva", date(2026, 10, 16)), "sigue suelto"


@RELOJ
def test_pasados_10_minutos_el_apartado_ya_no_se_deshace(client, admin):
    from app.models.models import AuditEntry

    tp._plano(client, admin)
    (r,) = _reservar(client, admin, tv._entera("GON-02", 400_000))
    rid = r["reserva_id"]
    assert client.patch(f"/api/reservas/{rid}/caduca", json={"dias": 7}, headers=admin).status_code == 200
    db = tp._bd()
    try:
        for accion, minutos in (("reserva_espacio.alta", 20), ("reserva_espacio.prorrogada", 11)):
            db.query(AuditEntry).filter(AuditEntry.accion == accion).update(
                {"at": datetime.now(timezone.utc) - timedelta(minutes=minutos)})
        db.commit()
    finally:
        db.close()
    u = client.post(f"/api/reservas/{rid}/deshacer", headers=admin)
    assert u.status_code == 409 and "Ya no se puede deshacer" in u.text


@RELOJ
def test_anotar_las_ventas_se_deshace_10_minutos(client, admin, worker):
    from app.models.vender import CorteDeVenta

    tp._plano(client, admin)
    r = tv._vender(client, admin, tv._pedido({"espacio": "GON-02", "valor": 0},
                                             cobro={"modo": "ventas", "porcentaje": 8, "corte": "mensual"},
                                             desde=D(2026, 9, 19), hasta=D(2026, 11, 10)))
    lease_id = r["contratos"][0]["lease_id"]
    corte = {"periodo_desde": "2026-09-19", "periodo_hasta": "2026-09-30", "ventas": 1_234_567}
    assert client.post(f"/api/cobros/{lease_id}/cortes", json=corte, headers=admin).status_code == 201
    (b,) = _bitacora(client, admin, "cobro.corte")
    assert b["detalle"].startswith("NAVE-GON-02 · 2026-09-19→2026-09-30"), "nombra su espacio"

    assert client.delete(f"/api/cobros/{lease_id}/cortes/2026-09-19", headers=worker).status_code == 403
    d = client.delete(f"/api/cobros/{lease_id}/cortes/2026-09-19", headers=admin)
    assert d.status_code == 200, d.text
    pendientes = client.get("/api/cobros/pendientes", params={"sede": "NAVE"}, headers=admin).json()
    assert [p["periodo_desde"] for p in pendientes] == ["2026-09-19"], "vuelve a estar por anotar"
    (b,) = _bitacora(client, admin, "cobro.corte_deshecho")
    assert b["titulo"] == "Corte de ventas cargado, deshecho"
    assert client.delete(f"/api/cobros/{lease_id}/cortes/2026-09-19", headers=admin).status_code == 404

    # Pasados 10 minutos, ya no.
    assert client.post(f"/api/cobros/{lease_id}/cortes", json=corte, headers=admin).status_code == 201
    db = tp._bd()
    try:
        db.query(CorteDeVenta).update({"cargado_en": datetime.now(timezone.utc) - timedelta(minutes=11)})
        db.commit()
    finally:
        db.close()
    tarde = client.delete(f"/api/cobros/{lease_id}/cortes/2026-09-19", headers=admin)
    assert tarde.status_code == 409 and "Ya no se puede deshacer" in tarde.text


@RELOJ
def test_volver_a_mandarlo_a_armar_archiva_el_no_se_pudo_y_avisa_sin_precios(client, admin, worker, monkeypatch):
    from app.models.models import MountConfirmation

    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    r = tv._vender(client, admin, tv._pedido(tv._entera("GON-02", 130_000), desde=D(2026, 10, 1), hasta=D(2026, 12, 31)))
    lease_id = r["contratos"][0]["lease_id"]
    tv._planometria(client, admin, lease_id)
    # Sin «no se pudo», no hay nada que volver a mandar.
    assert client.post(f"/api/montajes/{lease_id}/rearmar", headers=admin).status_code == 409
    m = client.post("/api/mounts/", headers=worker, data={"space_code": "NAVE-GON-02", "estado": "no_montado",
                                                         "motivo": "sin_material", "sede": "NAVE"})
    assert m.status_code == 201, m.text
    assert client.post(f"/api/montajes/{lease_id}/rearmar", headers=worker).status_code == 403
    antes = len(enviados)

    v = client.post(f"/api/montajes/{lease_id}/rearmar", headers=admin)
    assert v.status_code == 200, v.text
    assert v.json()["a"] == ["m@x.co"]
    salieron = enviados[antes:]
    assert [to for to, _a, _h in salieron] == [["m@x.co"]], "sólo a quien monta"
    assert "$" not in salieron[0][2] and "130.000" not in salieron[0][2]
    db = tp._bd()
    try:
        assert db.get(MountConfirmation, m.json()["id"]).archivado_en is not None, "el «no se pudo» queda archivado"
    finally:
        db.close()
    (b,) = _bitacora(client, admin, "montaje.rearmado")
    assert b["titulo"] == "Armado mandado otra vez a quien monta"
    # Ya no dice «no se pudo»: otra vez, 409.
    assert client.post(f"/api/montajes/{lease_id}/rearmar", headers=admin).status_code == 409


@pytest.mark.parametrize("metodo,ruta", [
    ("PATCH", "/api/reservas/{reserva_id}/caduca"),
    ("POST", "/api/reservas/{reserva_id}/soltar"),
    ("POST", "/api/reservas/{reserva_id}/deshacer"),
    ("DELETE", "/api/cobros/{lease_id}/cortes/{periodo_desde}"),
    ("POST", "/api/montajes/{lease_id}/rearmar"),
])
def test_las_rutas_nuevas_son_de_administracion(client, metodo, ruta):
    from app.auth import require_admin
    from tests.test_bitacora_en_toda_escritura import _dependencias, _planas

    from app.main import app

    (r,) = [r for p, r in _planas(app.routes) if p == ruta and metodo in r.methods]
    assert require_admin in set(_dependencias(r.dependant)), ruta
