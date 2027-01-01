"""La ronda 17 del rediseño (MAPA §19; decisiones del dueño del 30 dic 2026).

· **Avisos de quien monta** (una tabla NUEVA, ``avisos_de_quien_monta``,
  aprobada por el dueño): quien monta avisa; quien administra los ve sólo en su
  panel (sin correo), los descarta o saca el espacio de venta, y las dos cosas
  se deshacen 10 minutos. Se cierran solos al vender. Quien monta lee qué pasó,
  sin plata. Un cliente nunca ve los de otro; una sede, los de otra.
· **La tabla nueva no cambia ninguna que ya existía.**
· **«A quién ofrecerle espacio»**: las ventas por proveedor, antes y desde que
  tiene su espacio (sólo con el ERP; sólo lee).
· **«Sugerencias de reparto»**: lo que piden las ventas de 13 semanas, con
  «Ahora no» y su «Deshacer» (en la bitácora; la base no cambia).

Todo ``import app.*`` va ADENTRO de las funciones.
"""
import os
import subprocess
from datetime import datetime, timedelta, timezone

from tests import test_panel_de_planogramas as tpp
from tests import test_participaciones as tp
from tests.test_varios_supermercados import _claims, _usar_verificador, tres  # noqa: F401

FOTO = {"foto": ("aviso.jpg", b"\xff\xd8\xff\xe0fake-jpeg", "image/jpeg")}


def _mandar(client, quien, tipo, espacio, sede="NAVE", foto=False, **campos):
    datos = {"sede": sede, "tipo": tipo, "espacio": espacio, **campos}
    return client.post("/api/avisos-de-quien-monta", headers=quien, data=datos, files=FOTO if foto else None)


def _por_ver(client, admin, sede="NAVE"):
    r = client.get("/api/avisos-de-quien-monta", headers=admin, params={"sede": sede})
    assert r.status_code == 200, r.text
    return r.json()


def _espacio(client, admin, code="NAVE-PUN-06"):
    r = client.post("/api/spaces/find-or-create", headers=admin, json={
        "code": code, "name": code, "zone": "punta", "sede": "NAVE", "area_m2": 1.0})
    assert r.status_code in (200, 201), r.text
    return r.json()


# ─── La tabla nueva ───────────────────────────────────────────────────────────


def test_la_tabla_nueva_no_cambia_ninguna_tabla_existente(client):
    """`avisos_de_quien_monta` es la única tabla que entra, sin claves foráneas
    hacia las de antes; en `app/models/` sólo se agrega su archivo, y queda
    clasificada para el traspaso, la copia y el borrado de la sede de ejemplo."""
    from app.database import Base
    import app.main  # noqa: F401  (registra todos los modelos)
    from app.services.sede_de_ejemplo import TABLAS_POR_SEDE
    from app.services.traspaso import TABLAS_DEL_CLIENTE, tablas_sin_clasificar

    t = Base.metadata.tables["avisos_de_quien_monta"]
    assert not [c for c in t.columns if c.foreign_keys], "la tabla nueva no apunta a ninguna de antes"
    assert "avisos_de_quien_monta" in TABLAS_DEL_CLIENTE and "avisos_de_quien_monta" in TABLAS_POR_SEDE
    assert tablas_sin_clasificar() == set()
    # Ninguna tabla de antes apunta a la nueva.
    for nombre, otra in Base.metadata.tables.items():
        if nombre != "avisos_de_quien_monta":
            assert not any(fk.column.table.name == "avisos_de_quien_monta" for c in otra.columns for fk in c.foreign_keys)

    raiz = os.path.dirname(os.path.dirname(__file__))
    base = next((r for r in ("origin/main", "main") if subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", r], cwd=raiz, capture_output=True).returncode == 0), None)
    if base is None:
        return
    cambiados = subprocess.run(["git", "diff", "--name-status", base, "--", "app/models/"], cwd=raiz,
                               capture_output=True, text=True).stdout.split("\n")
    cambiados = [x for x in cambiados if x.strip()]
    assert all(x.startswith("A") for x in cambiados), f"un modelo de antes cambió: {cambiados}"


# ─── Avisos de quien monta ────────────────────────────────────────────────────


def test_quien_monta_avisa_y_solo_lo_ve_el_panel_sin_correo(client, admin, worker, monkeypatch):
    from app.services import mailer

    mandados = []
    monkeypatch.setattr(mailer, "send_mail_to_bg", lambda *a, **k: mandados.append(a), raising=False)
    r = _mandar(client, worker, "quiere", "PUN-06", proveedor="Dulces (ejemplo)", nota="La quiere para enero.")
    assert r.status_code == 201, r.text
    r = _mandar(client, worker, "puesto", "NAVE-GON-03-B", que="producto", proveedor="Aseo (ejemplo)", foto=True)
    assert r.status_code == 201, r.text
    con_foto = r.json()["id"]
    assert _mandar(client, worker, "plano", "PUN-06", que="falta", nota="Hay una nevera que el plano no tiene.").status_code == 201
    # Lo que falta se dice.
    assert _mandar(client, worker, "quiere", "PUN-06").status_code == 422
    assert _mandar(client, worker, "puesto", "PUN-06", que="otro").status_code == 422
    assert _mandar(client, worker, "nada", "PUN-06").status_code == 422
    assert mandados == []

    d = _por_ver(client, admin)
    assert [(a["tipo"], a["espacio"]) for a in d["avisos"]] == [("quiere", "NAVE-PUN-06"), ("puesto", "NAVE-GON-03-B")]
    assert [(a["tipo"], a["que"]) for a in d["plano"]] == [("plano", "falta")]
    assert d["avisos"][1]["con_foto"] is True
    assert client.get(f"/api/avisos-de-quien-monta/{con_foto}/foto", headers=admin).content.startswith(b"\xff\xd8")

    # Quien monta no lee la lista de administración ni la foto ni resuelve.
    assert client.get("/api/avisos-de-quien-monta", headers=worker, params={"sede": "NAVE"}).status_code == 403
    assert client.get(f"/api/avisos-de-quien-monta/{con_foto}/foto", headers=worker).status_code == 403
    assert client.post(f"/api/avisos-de-quien-monta/{con_foto}/resolver", headers=worker,
                       json={"accion": "descartar"}).status_code == 403
    # «Tus avisos»: lo suyo, sin plata.
    mios = client.get("/api/avisos-de-quien-monta/mios", headers=worker, params={"sede": "NAVE"}).json()["avisos"]
    assert {a["que_hizo"] for a in mios} == {"Por ver"} and len(mios) == 3
    texto = repr(mios)
    assert "$" not in texto and "tarifa" not in texto and "monthly_rent" not in texto
    # Otra sede no los ve.
    assert _por_ver(client, admin, "OTRA") == {"sede": "OTRA", "avisos": [], "plano": []}


def test_descartar_y_sacarla_de_venta_se_deshacen(client, admin, worker):
    from app.models.avisos import AvisoDeQuienMonta

    a1 = _mandar(client, worker, "quiere", "PUN-06", proveedor="Dulces (ejemplo)").json()["id"]
    a2 = _mandar(client, worker, "puesto", "GON-04-B", que="danado", nota="El entrepaño de arriba está partido.").json()["id"]

    r = client.post(f"/api/avisos-de-quien-monta/{a1}/resolver", headers=admin, json={"accion": "descartar"})
    assert r.status_code == 200 and r.json()["estado"] == "descartado"
    assert [a["id"] for a in _por_ver(client, admin)["avisos"]] == [a2]
    # Un aviso de «quiere» no se saca de venta.
    assert client.post(f"/api/avisos-de-quien-monta/{a1}/resolver", headers=admin,
                       json={"accion": "sacar_de_venta"}).status_code == 409
    r = client.post(f"/api/avisos-de-quien-monta/{a2}/resolver", headers=admin, json={"accion": "sacar_de_venta"})
    assert r.status_code == 200, r.text
    space = client.get("/api/spaces/by-code/NAVE-GON-04-B", headers=admin).json()
    assert space["status"] == "maintenance"
    assert _por_ver(client, admin)["avisos"] == []
    mios = {a["id"]: a["que_hizo"] for a in client.get("/api/avisos-de-quien-monta/mios", headers=worker,
                                                        params={"sede": "NAVE"}).json()["avisos"]}
    assert mios == {a1: "Lo vio quien administra", a2: "La sacaron de venta"}
    # En la bitácora, con su título y el código completo (así lo lee «Hecho hoy»).
    b = client.get("/api/bitacora/", headers=admin, params={"accion": "aviso_de_quien_monta.sacado_de_venta"}).json()
    assert b[0]["entidad_id"] == "NAVE-GON-04-B" and b[0]["titulo"] == "Espacio sacado de venta desde un aviso de quien monta"

    # Deshacer: vuelve a «Por ver» y el espacio, libre.
    assert client.post(f"/api/avisos-de-quien-monta/{a2}/deshacer", headers=admin).status_code == 200
    assert client.get("/api/spaces/by-code/NAVE-GON-04-B", headers=admin).json()["status"] == "free"
    assert client.post(f"/api/avisos-de-quien-monta/{a1}/deshacer", headers=admin).status_code == 200
    assert {a["id"] for a in _por_ver(client, admin)["avisos"]} == {a1, a2}
    # Nada más que deshacer.
    assert client.post(f"/api/avisos-de-quien-monta/{a1}/deshacer", headers=admin).status_code == 409

    # Pasados 10 minutos, ya no.
    client.post(f"/api/avisos-de-quien-monta/{a1}/resolver", headers=admin, json={"accion": "descartar"})
    db = tp._bd()
    try:
        fila = db.get(AvisoDeQuienMonta, a1)
        fila.resuelto_en = datetime.now(timezone.utc) - timedelta(minutes=11)
        db.commit()
    finally:
        db.close()
    r = client.post(f"/api/avisos-de-quien-monta/{a1}/deshacer", headers=admin)
    assert r.status_code == 409 and "10 minutos" in r.text


def test_al_vender_el_aviso_se_cierra_solo(client, admin, worker):
    from app.fechas import hoy

    _espacio(client, admin, "NAVE-PUN-06")
    # Un contrato que ya estaba no lo cierra.
    a = _mandar(client, worker, "quiere", "PUN-06", proveedor="Dulces (ejemplo)").json()["id"]
    assert [x["id"] for x in _por_ver(client, admin)["avisos"]] == [a]
    esp = client.get("/api/spaces/by-code/NAVE-PUN-06", headers=admin).json()["id"]
    prov = client.post("/api/suppliers/find-or-create", json={"name": "Dulces (ejemplo)"}, headers=admin).json()["id"]
    d = hoy()
    r = client.post(f"/api/spaces/{esp}/leases", headers=admin, json={
        "supplier_id": prov, "start_date": d.isoformat(), "end_date": (d + timedelta(days=90)).isoformat(),
        "monthly_rent": 1_800_000})
    assert r.status_code == 201, r.text
    assert _por_ver(client, admin)["avisos"] == []
    (mio,) = client.get("/api/avisos-de-quien-monta/mios", headers=worker, params={"sede": "NAVE"}).json()["avisos"]
    assert mio["que_hizo"] == "Se vendió: te llegará el armado" and "1800000" not in repr(mio)
    # Ya cerrado, no se descarta.
    assert client.post(f"/api/avisos-de-quien-monta/{a}/resolver", headers=admin,
                       json={"accion": "descartar"}).status_code == 409


def test_un_cliente_no_ve_los_avisos_de_otro(client, admin, worker, tres):  # noqa: F811
    otro = next(iter(tres.values()))
    a = _mandar(client, worker, "quiere", "PUN-06", proveedor="Dulces (ejemplo)").json()["id"]
    assert [x["id"] for x in _por_ver(client, admin)["avisos"]] == [a]
    # El otro supermercado, con su dueña: la misma sede, nada; el id de éste, 404.
    assert _por_ver(client, otro)["avisos"] == []
    assert client.get("/api/avisos-de-quien-monta/mios", headers=otro, params={"sede": "NAVE"}).json()["avisos"] == []
    assert client.post(f"/api/avisos-de-quien-monta/{a}/resolver", headers=otro,
                       json={"accion": "descartar"}).status_code == 404
    assert client.get(f"/api/avisos-de-quien-monta/{a}/foto", headers=otro).status_code == 404
    # Y lo del otro no entra en éste.
    b = _mandar(client, otro, "quiere", "PUN-06", proveedor="Galletas (ejemplo)").json()["id"]
    assert [x["id"] for x in _por_ver(client, admin)["avisos"]] == [a]
    assert [x["id"] for x in _por_ver(client, otro)["avisos"]] == [b]


# ─── «A quién ofrecerle espacio»: las ventas del ERP ─────────────────────────


def test_rinde_mas_que_su_espacio_sale_solo_con_el_erp(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp
    from app.fechas import hoy
    from app.models.integracion import VentaDelErp
    from app.models.models import Supplier

    _espacio(client, admin, "NAVE-GON-01-A")
    esp = client.get("/api/spaces/by-code/NAVE-GON-01-A", headers=admin).json()["id"]
    gal = client.post("/api/suppliers/find-or-create", json={"name": "Galletas (ejemplo)"}, headers=admin).json()["id"]
    d = hoy()
    inicio = d - timedelta(days=60)
    r = client.post(f"/api/spaces/{esp}/leases", headers=admin, json={
        "supplier_id": gal, "start_date": inicio.isoformat(), "end_date": (d + timedelta(days=90)).isoformat(),
        "monthly_rent": 2_000_000})
    assert r.status_code == 201, r.text

    monkeypatch.setattr(spp, "erp_conectado", lambda slug: False)
    r = client.get("/api/a-quien-ofrecer/ventas", headers=admin, params={"sede": "NAVE"}).json()
    assert r == {"sede": "NAVE", "erp_conectado": False, "proveedores": []}
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    (p,) = client.get("/api/a-quien-ofrecer/ventas", headers=admin, params={"sede": "NAVE"}).json()["proveedores"]
    assert p["con_nit"] is False and p["rinde"] is False and p["con"] is None

    db = tp._bd()
    try:
        db.get(Supplier, gal).nit = "900123456"
        for i in range(1, 120):
            dia = d - timedelta(days=i)
            valor = 225_000 if dia >= inicio else 180_000
            db.add(VentaDelErp(sede="NAVE", fecha=dia, nit_proveedor="900123456", nit_normalizado="900123456",
                               id_producto="", valor_cop=valor))
        db.commit()
    finally:
        db.close()
    (p,) = client.get("/api/a-quien-ofrecer/ventas", headers=admin, params={"sede": "NAVE"}).json()["proveedores"]
    assert (p["con"]["por_dia"], p["antes"]["por_dia"], p["sube_pct"], p["rinde"]) == (225_000, 180_000, 25, True)
    # Es plata: quien monta no la lee.
    from conftest import CLAVE_WORKER  # noqa: F401


def test_a_quien_ofrecer_es_de_administracion(client, worker):
    assert client.get("/api/a-quien-ofrecer/ventas", headers=worker, params={"sede": "NAVE"}).status_code == 403
    assert client.get("/api/planogramas/panel/sugerencias", headers=worker, params={"sede": "NAVE"}).status_code == 403


# ─── «Sugerencias de reparto» ────────────────────────────────────────────────


def test_sugerencias_de_reparto_y_ahora_no(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp
    from app.fechas import hoy
    from app.models.integracion import VentaDelErp

    tpp._plano(client, admin)
    jugo = tpp._destino(client, admin, "Jugo de naranja 1 L (ejemplo)", codigo="J-1")
    agua = tpp._destino(client, admin, "Agua sin gas 600 ml (ejemplo)", codigo="A-600")
    mano = tpp._destino(client, admin, "Marca propia (ejemplo)")
    tpp._publicar(client, admin, "f-INT-01", [
        {"destino_id": jugo, "pb": 4000, "vertices": tpp._rect(0, 0.4)},
        {"destino_id": agua, "pb": 4000, "vertices": tpp._rect(0.4, 0.8)},
        {"destino_id": mano, "pb": 2000, "vertices": tpp._rect(0.8, 1.0)}], rige=hoy().isoformat())

    monkeypatch.setattr(spp, "erp_conectado", lambda slug: False)
    r = client.get("/api/planogramas/panel/sugerencias", headers=admin, params={"sede": "NAVE"}).json()
    assert r["erp_conectado"] is False and r["sugerencias"] == []
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    # Sin ventas, nada que sugerir.
    assert client.get("/api/planogramas/panel/sugerencias", headers=admin, params={"sede": "NAVE"}).json()["sugerencias"] == []

    db = tp._bd()
    try:
        for i in range(1, 92):  # las 13 semanas: con menos, cada producto es «nuevo» (ronda 20, 5 A)
            dia = hoy() - timedelta(days=i)
            db.add(VentaDelErp(sede="NAVE", fecha=dia, nit_proveedor="1", nit_normalizado="1", id_producto="J-1", valor_cop=1000))
            db.add(VentaDelErp(sede="NAVE", fecha=dia, nit_proveedor="2", nit_normalizado="2", id_producto="A-600", valor_cop=3000))
        db.commit()
    finally:
        db.close()
    r = client.get("/api/planogramas/panel/sugerencias", headers=admin, params={"sede": "NAVE"}).json()
    (s,) = r["sugerencias"]
    # 80 % se reparte según lo vendido (1 a 3): 20 % y 60 %; la marca propia se queda con su 20 %.
    assert (s["codigo_cara"], s["nombre"], s["productos"], s["cambian"]) == ("NAVE-INT-01", "INT-01", 3, 2)
    assert (s["mas"]["hoy_pb"], s["mas"]["sugerido_pb"]) in ((4000, 2000), (4000, 6000))
    assert r["a_mano"] is True
    # Lo que sugiere no se guarda: el planograma sigue igual.
    cara = client.get("/api/planogramas/cara", headers=admin, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}).json()
    assert sorted(p["pb"] for p in cara["planograma"]["vigente"]["piezas"]) == [2000, 4000, 4000]

    cuerpo = {"sede": "NAVE", "planograma_id": s["planograma_id"]}
    assert client.post("/api/planogramas/panel/sugerencias/ahora-no", headers=admin, json=cuerpo).status_code == 200
    r = client.get("/api/planogramas/panel/sugerencias", headers=admin, params={"sede": "NAVE"}).json()
    assert r["sugerencias"] == [] and [x["codigo_cara"] for x in r["dejadas"]] == ["NAVE-INT-01"]
    assert client.post("/api/planogramas/panel/sugerencias/ahora-no/deshacer", headers=admin, json=cuerpo).status_code == 200
    r = client.get("/api/planogramas/panel/sugerencias", headers=admin, params={"sede": "NAVE"}).json()
    assert [x["codigo_cara"] for x in r["sugerencias"]] == ["NAVE-INT-01"]
    assert client.post("/api/planogramas/panel/sugerencias/ahora-no/deshacer", headers=admin, json=cuerpo).status_code == 409
