"""Las cinco decisiones del dueño de la ronda 19 (30 dic 2026; MAPA §21).

Lo que le toca al servidor. La base **no cambia**:

· «Dejarla libre» (decisión 2): ``POST /api/corregir/dejarla-libre/{espacio}``
  vuelve a guardar el plano tal como está y se borra la marca «Ocupado» puesta
  a mano en ese espacio. Borra, no escribe; sólo esa cara (lo demás del plano
  queda); respeta el 409 si otra persona guardó en el medio; no se deshace.
· «Lleva planograma» (decisión 4): la marca del mueble vive en el JSON del
  plano, como ``rentable``. Sin marca, lleva planograma lo que no se vende
  (como antes); con la marca, manda la marca.
· «Volver a marcarla» (decisión 5): un mueble desmarcado con su planograma
  publicado sale en «Datos por corregir» del Panel de planogramas, se puede
  retirar (y deshacer) y deja de salir al volver a marcarlo.
· «Subir la foto tú» (decisión 1) es ``POST /mounts/desde-la-oficina``, de antes:
  se prueba que cierra el «Montaje sin reporte» de un contrato viejo.

Todo ``import app.*`` va ADENTRO de las funciones.
"""
import json
from datetime import timedelta

from tests import test_importacion_endpoint as ti
from tests import test_panel_de_planogramas as tpp


def _residuo(code):
    """Un «Ocupado» puesto a mano en el plano viejo: sin proveedor, fechas ni valor."""
    return ti._mueble(code, status="occupied")


def _snapshot(sede="NAVE"):
    from app.database import SessionLocal
    from app.models.models import LayoutSnapshot

    db = SessionLocal()
    try:
        snap = db.query(LayoutSnapshot).filter(LayoutSnapshot.sede == sede).one()
        return json.loads(snap.fixtures_json), snap.updated_at
    finally:
        db.close()


def _bitacora(client, admin, accion):
    return client.get("/api/bitacora/", params={"accion": accion}, headers=admin).json()


# ─── Decisión 2: «Dejarla libre» ─────────────────────────────────────────────


def test_dejarla_libre_borra_solo_la_marca_y_no_se_deshace(client, admin, worker):
    ti._plano_viejo([_residuo("PUN-03"), ti._vendido("PUN-07", prov="Galletas (ejemplo)"), ti._mueble("PUN-01")])
    previo = ti._previo(client, admin)
    assert [x["espacio"] for x in previo["incompletos"] if x["residuo"]] == ["NAVE-PUN-03"]
    _f, rev = _snapshot()

    assert client.post("/api/corregir/dejarla-libre/NAVE-PUN-03", headers=worker).status_code == 403
    r = client.post("/api/corregir/dejarla-libre/NAVE-PUN-03", headers=admin,
                    json={"base_updated_at": rev.isoformat()})
    assert r.status_code == 200, r.text
    assert r.json()["ya_estaba"] is False and r.json()["sede"] == "NAVE"

    fixtures, nueva = _snapshot()
    por_codigo = {f["code"]: f for f in fixtures}
    # La marca se fue; el contrato que sólo vive en el plano (PUN-07) sigue ahí
    # para pasarlo a la base; la geometría no cambió.
    assert "status" not in por_codigo["PUN-03"]
    assert por_codigo["PUN-07"]["supplierName"] == "Galletas (ejemplo)"
    assert por_codigo["PUN-03"]["cx"] == 3 and nueva != rev
    previo = ti._previo(client, admin)
    assert not [x for x in previo["incompletos"] if x["residuo"]]
    assert [x["espacio"] for x in previo["importables"]] == ["NAVE-PUN-07"]
    # Nada comercial en la base.
    assert ti._comercial(client, admin) == {}
    # En la bitácora, con su título; no hay «Deshacer» para esto.
    (b,) = _bitacora(client, admin, "espacio.marca_borrada")
    assert b["entidad_id"] == "NAVE-PUN-03" and b["titulo"] == "Marca «Ocupado» a mano borrada del plano"
    # Otra vez: ya estaba libre, no escribe.
    r = client.post("/api/corregir/dejarla-libre/NAVE-PUN-03", headers=admin, json={"base_updated_at": None})
    assert r.status_code == 200 and r.json()["ya_estaba"] is True
    assert _snapshot()[1] == nueva
    assert len(_bitacora(client, admin, "espacio.marca_borrada")) == 1


def test_dejarla_libre_respeta_a_quien_guardo_en_el_medio(client, admin):
    ti._plano_viejo([_residuo("PUN-03"), ti._mueble("PUN-01")])
    _f, rev = _snapshot()
    vieja = (rev - timedelta(minutes=5)).isoformat()
    r = client.post("/api/corregir/dejarla-libre/NAVE-PUN-03", headers=admin, json={"base_updated_at": vieja})
    assert r.status_code == 409
    d = r.json()["detail"]
    assert d["code"] == "layout_conflict" and "No se cambió nada" in d["message"]
    # No se escribió nada: la marca sigue y la revisión es la misma.
    fixtures, igual = _snapshot()
    assert igual == rev and {f["code"]: f for f in fixtures}["PUN-03"]["status"] == "occupied"
    assert _bitacora(client, admin, "espacio.marca_borrada") == []


def test_dejarla_libre_no_borra_un_contrato_del_plano_ni_la_cara_b_ajena(client, admin):
    doble = ti._mueble("GON-03", type="gondola", gondolaType="double",
                       faceB={"status": "occupied"}, status="occupied", supplierName="Snacks (ejemplo)",
                       startDate="2026-01-01", endDate="2027-01-01", negotiatedValue=100)
    ti._plano_viejo([doble])
    # La A tiene datos de un contrato: no es una marca a mano.
    r = client.post("/api/corregir/dejarla-libre/NAVE-GON-03", headers=admin)
    assert r.status_code == 409 and r.json()["detail"]["code"] == "no_es_una_marca"
    # La B sí: se borra la B y la A queda como estaba.
    r = client.post("/api/corregir/dejarla-libre/NAVE-GON-03-B", headers=admin)
    assert r.status_code == 200 and r.json()["ya_estaba"] is False, r.text
    (f,), _rev = _snapshot()
    assert "faceB" not in f and f["supplierName"] == "Snacks (ejemplo)" and f["status"] == "occupied"


# ─── Decisión 4: «Lleva planograma» ──────────────────────────────────────────


@tpp.RELOJ
def test_la_marca_lleva_planograma_decide_que_caras_salen_en_el_panel(client, admin):
    # Sin marca: como antes, lo que no se vende (INT-01, INT-02).
    tpp._plano(client, admin)
    assert set(tpp._por_codigo(tpp._panel(client, admin))) == {"INT-01", "INT-02"}
    # Con la marca: INT-02 desmarcado no sale; MET-01, que se vende, marcado sí.
    plano = [tpp._mueble("INT-01", "metro", 2, rentable=False),
             tpp._mueble("INT-02", "metro", 4, rentable=False, llevaPlanograma=False),
             tpp._mueble("MET-01", "metro", 6, llevaPlanograma=True)]
    tpp._plano(client, admin, plano)
    assert set(tpp._por_codigo(tpp._panel(client, admin))) == {"INT-01", "MET-01"}
    # La marca se guarda en el plano, tal cual (la base no cambia).
    fixtures, _rev = _snapshot()
    assert {f["code"]: f.get("llevaPlanograma") for f in fixtures} == {"INT-01": None, "INT-02": False, "MET-01": True}
    # Un mueble sin ninguna marca (ni se vende ni lleva planograma) se guarda y no sale.
    plano[1] = {**plano[1], "rentable": False}
    tpp._plano(client, admin, plano)
    assert "INT-02" not in tpp._por_codigo(tpp._panel(client, admin))


# ─── Decisión 5: «Volver a marcarla» ─────────────────────────────────────────


@tpp.RELOJ
def test_un_mueble_desmarcado_con_planograma_sale_para_corregir(client, admin):
    tpp._plano(client, admin)
    lac = tpp._destino(client, admin, "Lácteos")
    tpp._publicar(client, admin, "f-INT-02", [{"destino_id": lac, "pb": 4000, "vertices": tpp._rect(0, 0.4)}])
    corregir = lambda: client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"]  # noqa: E731
    assert corregir() == []
    # Un mueble que se vende y ya tenía planograma, sin marca: no «se desmarcó».
    tpp._publicar(client, admin, "f-MET-01", [{"destino_id": lac, "pb": 2000, "vertices": tpp._rect(0, 0.2)}])
    assert corregir() == []
    # Se desmarca INT-02: sale el caso, con el mueble para «Volver a marcarla».
    desmarcado = [tpp._mueble("INT-01", "metro", 2, rentable=False),
                  tpp._mueble("INT-02", "metro", 4, rentable=False, llevaPlanograma=False),
                  tpp._mueble("MET-01", "metro", 6)]
    tpp._plano(client, admin, desmarcado)
    (caso,) = corregir()
    assert (caso["motivo"], caso["codigo"], caso["fixture_id"]) == ("desmarcada", "INT-02", "f-INT-02")
    # Sigue en el panel (tiene planograma).
    assert "INT-02" in tpp._por_codigo(tpp._panel(client, admin))
    # «Retirar el planograma» funciona en este caso y se deshace.
    r = client.post("/api/planogramas/panel/corregir/retirar", headers=admin,
                    json={"sede": "NAVE", "planograma_id": caso["planograma_id"]})
    assert r.status_code == 200, r.text
    assert corregir() == []
    r = client.post("/api/planogramas/panel/corregir/retirar/deshacer", headers=admin,
                    json={"sede": "NAVE", "codigo_cara": "NAVE-INT-02"})
    assert r.status_code == 200, r.text
    assert len(corregir()) == 1
    # Vuelve a marcarse en Diseñar el plano: el caso se va.
    desmarcado[1] = {**desmarcado[1], "llevaPlanograma": True}
    tpp._plano(client, admin, desmarcado)
    assert corregir() == []


# ─── Decisión 1: «Subir la foto tú» cierra el «Montaje sin reporte» ──────────


def test_subir_la_foto_tu_deja_el_montado_aprobado_y_se_deshace(client, admin, worker):
    from app.database import SessionLocal
    from app.models.models import MountConfirmation

    ti._plano_viejo([ti._mueble("PUN-01")])
    foto = {"foto": ("armado.jpg", b"\xff\xd8\xff\xe0fake-jpeg", "image/jpeg")}
    datos = {"space_code": "NAVE-PUN-01", "sede": "NAVE", "aprobada": "true"}
    assert client.post("/api/mounts/desde-la-oficina", headers=worker, data=datos, files=foto).status_code == 403
    # Sin foto no hay armado: la foto es la prueba.
    assert client.post("/api/mounts/desde-la-oficina", headers=admin, data=datos).status_code == 422
    r = client.post("/api/mounts/desde-la-oficina", headers=admin, data=datos, files=foto)
    assert r.status_code == 201, r.text
    m = r.json()
    assert m["estado"] == "montado" and m["verificacion"]["resultado"] == "coincide"
    d = client.delete(f"/api/mounts/{m['id']}", headers=admin)
    assert d.status_code == 200, d.text
    db = SessionLocal()
    try:
        assert db.get(MountConfirmation, m["id"]).archivado_en is not None
    finally:
        db.close()
