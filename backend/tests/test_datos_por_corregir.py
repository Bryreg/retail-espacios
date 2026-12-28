"""«Datos por corregir» del Panel de ventas (etapa 5 D del rediseño; MAPA §3.7,
ronda 16, dibujos 01 a 04). La base no cambia: se escribe en tablas que ya
existían.

Lo que no le avisa a nadie se deshace durante 10 minutos (decisión 1 del dueño):

· ``POST /api/corregir/plano/{espacio}``: «Pasarlo a la base» de UN contrato
  que sólo vive en el plano; lo demás queda. ``…/deshacer``: sale de la base
  (si nada se le colgó) y vuelve a ser «sólo en el plano».
· ``POST /api/corregir/estado/{id}/deshacer``: el «Deshacer» de «Dejarla libre»
  y «Liberarla» (``PATCH /spaces/{id}/status``): vuelve el estado de antes.
· ``POST /api/corregir/sin-termino/{lease_id}``: «Ponerle su %» o «Es la cara
  entera» de un contrato ``…-PC<n>`` sin término; ``…/deshacer`` lo quita.

Todo es de administración y deja su línea en la bitácora, con título.
"""
from datetime import date, datetime, timedelta, timezone

from tests import test_importacion_endpoint as ti
from tests import test_participaciones as tp

RELOJ = tp.RELOJ
D = tp.D


def _bitacora(client, admin, accion):
    return client.get("/api/bitacora/", params={"accion": accion}, headers=admin).json()


def _huerfano(code="NAVE-GON-01-PC4", desde=date(2026, 11, 1), hasta=date(2026, 11, 30), proveedor="Snacks (ejemplo)") -> int:
    """Un contrato de participación sin término (como los que dejaron un script o un archivo viejo)."""
    from app.models.models import Space, SpaceLease, SpaceStatus, Supplier

    db = tp._bd()
    try:
        pc = Space(code=code, svg_id=code, name="x", zone="gondola", sede="NAVE", area_m2=0.0, status=SpaceStatus.free)
        sup = db.query(Supplier).filter(Supplier.name == proveedor).first() or Supplier(name=proveedor)
        db.add_all([pc, sup])
        db.flush()
        lease = SpaceLease(space_id=pc.id, supplier_id=sup.id, start_date=desde, end_date=hasta, monthly_rent=1, is_active=True)
        db.add(lease)
        db.commit()
        return lease.id
    finally:
        db.close()


def _resumen(client, admin):
    r = client.get("/api/participaciones/resumen", headers=admin, params={"sede": "NAVE"})
    assert r.status_code == 200, r.text
    return r.json()


@RELOJ
def test_ponerle_su_pct_y_la_cara_entera_se_deshacen(client, admin, worker):
    tp._plano(client, admin)
    lease_id = _huerfano()
    assert _resumen(client, admin)["totales"]["huerfanos"] == 1
    assert client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 3000}, headers=worker).status_code == 403

    r = client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 3000}, headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["puntos_basicos"] == 3000
    assert _resumen(client, admin)["totales"]["huerfanos"] == 0
    cara = tp._cara(client, admin, espacio="GON-01", desde=D(2026, 11, 1), hasta=D(2026, 11, 30))
    assert cara["capacidad"]["periodo"]["disponible_pb"] == 7000, "el resto de la cara queda libre para vender"
    (b,) = _bitacora(client, admin, "participacion.termino_puesto")
    assert b["titulo"] and b["detalle"].startswith("NAVE-GON-01-PC4 · 30")
    # Dos veces no: ya tiene su %.
    otra = client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 2000}, headers=admin)
    assert otra.status_code == 409 and otra.json()["detail"]["code"] == "ya_tiene_termino"

    assert client.post(f"/api/corregir/sin-termino/{lease_id}/deshacer", headers=worker).status_code == 403
    u = client.post(f"/api/corregir/sin-termino/{lease_id}/deshacer", headers=admin)
    assert u.status_code == 200, u.text
    assert _resumen(client, admin)["totales"]["huerfanos"] == 1, "vuelve a contar como la cara entera"
    assert _bitacora(client, admin, "participacion.termino_deshecho")[0]["titulo"]
    assert client.post(f"/api/corregir/sin-termino/{lease_id}/deshacer", headers=admin).status_code == 409

    # «Es la cara entera»: el 100 %.
    e = client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 10000}, headers=admin)
    assert e.status_code == 200, e.text
    assert _resumen(client, admin)["totales"]["huerfanos"] == 0


@RELOJ
def test_su_pct_revisa_la_capacidad_y_solo_va_en_una_participacion(client, admin):
    tp._plano(client, admin)
    tp._alta(client, admin, espacio="GON-01", pb=8000, desde=D(2026, 11, 1), hasta=D(2026, 11, 30))
    lease_id = _huerfano(code="NAVE-GON-01-PC9")
    r = client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 3000}, headers=admin)
    assert r.status_code == 409, "30 % no entra donde ya hay un 80 %"
    assert client.post(f"/api/corregir/sin-termino/{lease_id}", json={"puntos_basicos": 2000}, headers=admin).status_code == 200
    # Un contrato de una cara entera no es de una participación.
    entero = _huerfano(code="NAVE-PUN-77")
    n = client.post(f"/api/corregir/sin-termino/{entero}", json={"puntos_basicos": 3000}, headers=admin)
    assert n.status_code == 409 and n.json()["detail"]["code"] == "no_es_participacion"


def test_pasar_uno_a_la_base_y_deshacerlo(client, admin, worker):
    from app.models.models import AuditEntry

    ti._plano_viejo([ti._vendido("PUN-07", prov="Galletas (ejemplo)"), ti._vendido("PUN-08", prov="Dulces (ejemplo)")])
    assert {x["espacio"] for x in ti._previo(client, admin)["importables"]} == {"NAVE-PUN-07", "NAVE-PUN-08"}
    assert client.post("/api/corregir/plano/NAVE-PUN-07", headers=worker).status_code == 403

    r = client.post("/api/corregir/plano/NAVE-PUN-07", headers=admin)
    assert r.status_code == 200, r.text
    assert r.json()["proveedor"] == "Galletas (ejemplo)"
    previo = ti._previo(client, admin)
    assert [x["espacio"] for x in previo["importables"]] == ["NAVE-PUN-08"], "sólo ése: lo demás queda"
    assert ti._comercial(client, admin)["NAVE-PUN-07"]["supplierName"] == "Galletas (ejemplo)"
    (b,) = _bitacora(client, admin, "contrato.importado")
    assert b["entidad_id"] == "NAVE-PUN-07"
    # Lo que ya pasó no se pasa de nuevo.
    assert client.post("/api/corregir/plano/NAVE-PUN-07", headers=admin).status_code == 409

    assert client.post("/api/corregir/plano/NAVE-PUN-07/deshacer", headers=worker).status_code == 403
    u = client.post("/api/corregir/plano/NAVE-PUN-07/deshacer", headers=admin)
    assert u.status_code == 200, u.text
    assert {x["espacio"] for x in ti._previo(client, admin)["importables"]} == {"NAVE-PUN-07", "NAVE-PUN-08"}, "vuelve a ser «sólo en el plano»"
    assert "NAVE-PUN-07" not in ti._comercial(client, admin) or ti._comercial(client, admin)["NAVE-PUN-07"].get("supplierName") in (None, "")
    assert _bitacora(client, admin, "contrato.importacion_deshecha")[0]["titulo"]
    assert client.post("/api/corregir/plano/NAVE-PUN-07/deshacer", headers=admin).status_code == 409

    # Pasados 10 minutos, no.
    assert client.post("/api/corregir/plano/NAVE-PUN-08", headers=admin).status_code == 200
    db = tp._bd()
    try:
        db.query(AuditEntry).filter(AuditEntry.accion == "contrato.importado").update(
            {"at": datetime.now(timezone.utc) - timedelta(minutes=11)})
        db.commit()
    finally:
        db.close()
    tarde = client.post("/api/corregir/plano/NAVE-PUN-08/deshacer", headers=admin)
    assert tarde.status_code == 409 and "Ya no se puede deshacer" in tarde.text


def test_lo_pasado_con_algo_colgado_no_se_deshace(client, admin):
    from app.models.models import Space, SpaceLease
    from app.models.vender import CondicionesDeContrato

    ti._plano_viejo([ti._vendido("PUN-07", prov="Galletas (ejemplo)")])
    assert client.post("/api/corregir/plano/NAVE-PUN-07", headers=admin).status_code == 200
    db = tp._bd()
    try:
        lease = db.query(SpaceLease).join(Space).filter(Space.code == "NAVE-PUN-07").one()
        db.add(CondicionesDeContrato(lease_id=lease.id, modo_precio="total"))
        db.commit()
    finally:
        db.close()
    u = client.post("/api/corregir/plano/NAVE-PUN-07/deshacer", headers=admin)
    assert u.status_code == 409 and u.json()["detail"]["code"] == "cambio"


def test_dejarla_libre_y_liberarla_se_deshacen(client, admin, worker):
    from app.models.models import AuditEntry, Space, SpaceStatus

    tp._plano(client, admin)
    s = client.post("/api/spaces/find-or-create", headers=admin, json={"code": "NAVE-PUN-01", "name": "PUN-01", "sede": "NAVE"}).json()
    db = tp._bd()
    try:
        db.get(Space, s["id"]).status = SpaceStatus.reserved  # «reservado» a mano, de antes
        db.commit()
    finally:
        db.close()
    assert client.patch(f"/api/spaces/{s['id']}/status", json={"status": "free"}, headers=admin).status_code == 200
    assert client.post(f"/api/corregir/estado/{s['id']}/deshacer", headers=worker).status_code == 403
    u = client.post(f"/api/corregir/estado/{s['id']}/deshacer", headers=admin)
    assert u.status_code == 200 and u.json()["estado"] == "reserved", u.text
    assert _bitacora(client, admin, "espacio.estado_deshecho")[0]["titulo"]
    assert client.post(f"/api/corregir/estado/{s['id']}/deshacer", headers=admin).status_code == 409

    # «Ocupado sin contrato» → «Dejarla libre»; pasados 10 minutos ya no se deshace.
    assert client.patch(f"/api/spaces/{s['id']}/status", json={"status": "occupied"}, headers=admin).status_code == 200
    assert client.patch(f"/api/spaces/{s['id']}/status", json={"status": "free"}, headers=admin).status_code == 200
    db = tp._bd()
    try:
        db.query(AuditEntry).filter(AuditEntry.accion == "espacio.estado").update(
            {"at": datetime.now(timezone.utc) - timedelta(minutes=11)})
        db.commit()
    finally:
        db.close()
    assert client.post(f"/api/corregir/estado/{s['id']}/deshacer", headers=admin).status_code == 409
