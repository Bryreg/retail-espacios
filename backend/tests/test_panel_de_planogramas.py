"""Lo que el Panel de planogramas (etapa 5 E del rediseño) le pide al servidor.

La etapa no cambia la base: lee y escribe en tablas que ya existían, y lo que
el dibujo guarda aparte («Dejarlo») queda en la bitácora.

· ``GET /api/planogramas/panel?sede=``: cada cara que lleva planograma (las de
  los muebles que no se venden y cualquiera que ya tenga uno), con su etapa.
· «Recordarle a …» y «Volver a mandarlo a armar» le escriben a quien monta,
  sin precios, y no se deshacen; sin nadie en la libreta, 409.
· «Armado bien» se deshace durante 10 minutos; «Hay que corregir», no.
· «Datos por corregir»: el producto que el ERP ya no trae (sólo con el ERP
  conectado) y el planograma de una cara que ya no está; cada acción se deshace.
· Todo es de administración.

Todo ``import app.*`` va ADENTRO de las funciones.
"""
from datetime import date

import pytest

from tests import test_participaciones as tp

RELOJ = pytest.mark.reloj("2026-10-24T15:00:00+00:00")
FOTO = {"foto": ("montada.jpg", b"\xff\xd8\xff\xe0fake-jpeg", "image/jpeg")}
HOY = date(2026, 10, 24).isoformat()


def _mueble(code, tipo, cx, rentable=True, **extra):
    f = {"id": f"f-{code}", "code": code, "sede": "NAVE", "type": tipo, "label": code, "cx": cx, "cz": 2, "rotY": 0,
         "w": 1, "d": 1, "h": 0.05, "color": "#818cf8", **extra}
    if not rentable:
        f["rentable"] = False
    return f


#: Dos internos (no se venden: llevan planograma) y uno que se vende, sin planograma.
PLANO = [_mueble("INT-01", "metro", 2, rentable=False), _mueble("INT-02", "metro", 4, rentable=False),
         _mueble("MET-01", "metro", 6)]


def _rect(u0, u1):
    return [[u0, 0.0], [u1, 0.0], [u1, 1.0], [u0, 1.0]]


def _plano(client, admin, plano=PLANO):
    r = client.put("/api/layout/NAVE", headers=admin, json={"fixtures": plano, "base_updated_at": None})
    assert r.status_code == 200, r.text


def _destino(client, admin, nombre, codigo=None):
    r = client.post("/api/planogramas/destinos", headers=admin, json={
        "sede": "NAVE", "nombre": nombre, "tipo": "producto" if codigo else "categoria", "color": "d1",
        **({"codigo_externo": codigo} if codigo else {})})
    assert r.status_code == 201, r.text
    return r.json()["id"]


def _publicar(client, admin, fixture, piezas, rige=HOY):
    base = {"sede": "NAVE", "fixture_id": fixture, "cara": "A"}
    v = client.get("/api/planogramas/cara", headers=admin, params=base).json()["planograma"]["version"]
    r = client.put("/api/planogramas/borrador", headers=admin, json={**base, "version": v, "piezas": piezas})
    assert r.status_code == 200, r.text
    r = client.post("/api/planogramas/publicar", headers=admin, json={**base, "version": v + 1, "rige_desde": rige})
    assert r.status_code == 200, r.text
    pl = r.json()["planograma"]
    return (pl["vigente"] or pl["programadas"][0])["id"]


def _panel(client, quien):
    r = client.get("/api/planogramas/panel", headers=quien, params={"sede": "nave"})
    assert r.status_code == 200, r.text
    return r.json()


def _por_codigo(panel):
    return {c["codigo"]: c for c in panel["caras"]}


def _token(client, admin, version_id):
    r = client.post("/api/planogramas/guia/enlace", headers=admin, json={"version_id": version_id})
    assert r.status_code == 200, r.text
    from urllib.parse import parse_qs, urlparse

    return parse_qs(urlparse(r.json()["url"]).query)["t"][0]


def _avisar(client, admin, version_id, **e):
    t = _token(client, admin, version_id)
    r = client.post("/api/guia/aviso", headers={"Authorization": f"Bearer {t}"}, json=e)
    assert r.status_code in (200, 201), r.text


def _foto(client, admin, version_id):
    t = _token(client, admin, version_id)
    r = client.post("/api/guia/foto", headers={"Authorization": f"Bearer {t}"}, files=FOTO)
    assert r.status_code in (200, 201), r.text


def _libreta(client, admin, mercaderista):
    r = client.put("/api/notifications/contacts", headers=admin, json={
        "gerente": [], "by_sede": {"NAVE": {"mercaderista": mercaderista}} if mercaderista else {}})
    assert r.status_code == 200, r.text


def _correos(monkeypatch):
    import app.routers.panel_de_planogramas as rpp

    enviados = []
    monkeypatch.setattr(rpp, "correo_configurado", lambda: True)
    monkeypatch.setattr(rpp, "send_mail_to_bg", lambda a, asunto, html: enviados.append((a, asunto, html)))
    return enviados


def _bitacora(client, admin, accion):
    r = client.get("/api/bitacora/", headers=admin, params={"accion": accion, "sede": "NAVE"})
    assert r.status_code == 200, r.text
    return r.json()


@RELOJ
def test_las_caras_que_llevan_planograma_y_su_etapa(client, admin):
    _plano(client, admin)
    p = _panel(client, admin)
    # Los internos llevan planograma (todavía no tienen); el que se vende, sin uno, no.
    assert {c["codigo"]: c["etapa"] for c in p["caras"]} == {"INT-01": "sin", "INT-02": "sin"}
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    # Una que se vende con su planograma (lo libre) también lleva.
    _publicar(client, admin, "f-MET-01", [{"destino_id": lac, "pb": 2000, "vertices": _rect(0, 0.2)}],
              rige=date(2026, 11, 5).isoformat())
    c = _por_codigo(_panel(client, admin))
    assert c["INT-01"]["etapa"] == "armar" and c["INT-01"]["version"]["id"] == v and c["INT-01"]["productos"] == 1
    assert c["INT-01"]["destinos"] == ["Lácteos"]
    assert c["INT-01"]["espera_desde"] == HOY
    assert c["MET-01"]["etapa"] == "publicado" and c["MET-01"]["version"]["rige_desde"] == "2026-11-05"
    # Llegó la foto: «revisar», con la foto.
    _avisar(client, admin, v, estado="montada")
    _foto(client, admin, v)
    c = _por_codigo(_panel(client, admin))["INT-01"]
    assert c["etapa"] == "revisar" and len(c["fotos"]) == 1 and c["aviso"]["estado"] == "montada"
    # Un borrador en otra cara: te toca a ti.
    base = {"sede": "NAVE", "fixture_id": "f-INT-02", "cara": "A", "version": 0}
    assert client.put("/api/planogramas/borrador", headers=admin, json={**base, "piezas": []}).status_code == 200
    c = _por_codigo(_panel(client, admin))["INT-02"]
    assert c["etapa"] == "borrador" and c["borrador"] and c["desde"] == HOY
    # Sin plata ni contratos.
    assert "$" not in client.get("/api/planogramas/panel", headers=admin, params={"sede": "NAVE"}).text


@RELOJ
def test_armado_bien_se_deshace_y_hay_que_corregir_no(client, admin):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    _avisar(client, admin, v, estado="montada")
    _foto(client, admin, v)
    r = client.post("/api/planogramas/supervision/revisar", headers=admin, json={"version_id": v, "resultado": "coincide"})
    assert r.status_code == 200, r.text
    assert _por_codigo(_panel(client, admin))["INT-01"]["etapa"] == "bien"
    # La línea de la bitácora empieza por el código de la cara: es de la sede.
    (linea,) = _bitacora(client, admin, "planograma.revision")
    assert linea["detalle"].startswith("NAVE-INT-01 · Versión 1: coincide")
    r = client.post("/api/planogramas/panel/deshacer-revision", headers=admin, json={"version_id": v})
    assert r.status_code == 200, r.text
    assert _por_codigo(_panel(client, admin))["INT-01"]["etapa"] == "revisar"
    assert _bitacora(client, admin, "planograma.revision_deshecha")
    # No hay nada más que deshacer.
    r = client.post("/api/planogramas/panel/deshacer-revision", headers=admin, json={"version_id": v})
    assert r.status_code == 409
    # «Hay que corregir»: queda «corregir» y no se deshace.
    r = client.post("/api/planogramas/supervision/revisar", headers=admin, json={
        "version_id": v, "resultado": "no_coincide", "otra_cosa": True, "nota": "Productos fuera de lugar"})
    assert r.status_code == 200, r.text
    assert _por_codigo(_panel(client, admin))["INT-01"]["etapa"] == "corregir"
    assert client.post("/api/planogramas/panel/deshacer-revision", headers=admin, json={"version_id": v}).status_code == 409


@RELOJ
def test_pasados_10_minutos_armado_bien_ya_no_se_deshace(client, admin):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    _avisar(client, admin, v, estado="montada")
    _foto(client, admin, v)
    assert client.post("/api/planogramas/supervision/revisar", headers=admin,
                       json={"version_id": v, "resultado": "coincide"}).status_code == 200
    from datetime import datetime, timedelta, timezone

    from app.models.planogramas import RevisionDePlanograma

    db = tp._bd()
    try:
        db.query(RevisionDePlanograma).update({"revisada_en": datetime.now(timezone.utc) - timedelta(minutes=11)})
        db.commit()
    finally:
        db.close()
    r = client.post("/api/planogramas/panel/deshacer-revision", headers=admin, json={"version_id": v})
    assert r.status_code == 409 and "10 minutos" in r.text


@RELOJ
def test_recordarle_le_escribe_a_quien_monta_sin_precios_una_vez_al_dia(client, admin, monkeypatch):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    enviados = _correos(monkeypatch)
    # Sin nadie en la libreta: 409, y nada sale.
    _libreta(client, admin, [])
    r = client.post("/api/planogramas/panel/recordar", headers=admin, json={"version_id": v})
    assert r.status_code == 409 and "Configuración › Equipo" in r.text and not enviados
    _libreta(client, admin, ["monta@super.co"])
    assert _panel(client, admin)["quien_monta"] == ["monta@super.co"]
    r = client.post("/api/planogramas/panel/recordar", headers=admin, json={"version_id": v})
    assert r.status_code == 200, r.text
    assert r.json()["a"] == ["monta@super.co"]
    (a, asunto, html), = enviados
    assert a == ["monta@super.co"] and asunto.startswith("Guía de montaje · INT-01 · cara A") and "$" not in html
    (linea,) = _bitacora(client, admin, "planograma.recordado")
    assert linea["entidad_id"] == "NAVE-INT-01" and linea["titulo"] == "Guía recordada a quien monta"
    # Una vez al día.
    r = client.post("/api/planogramas/panel/recordar", headers=admin, json={"version_id": v})
    assert r.status_code == 409 and len(enviados) == 1


@RELOJ
def test_volver_a_mandarlo_a_armar_queda_por_corregir_y_avisa(client, admin, monkeypatch):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    enviados = _correos(monkeypatch)
    _libreta(client, admin, ["monta@super.co"])
    # Sin un «no se pudo», no hay nada que volver a mandar.
    assert client.post("/api/planogramas/panel/rearmar", headers=admin, json={"version_id": v}).status_code == 409
    _avisar(client, admin, v, estado="no_se_pudo", motivo="sin_producto")
    assert _por_codigo(_panel(client, admin))["INT-01"]["etapa"] == "nosepudo"
    r = client.post("/api/planogramas/panel/rearmar", headers=admin, json={"version_id": v})
    assert r.status_code == 200, r.text
    c = _por_codigo(_panel(client, admin))["INT-01"]
    assert c["etapa"] == "corregir" and "no llegó el producto" in c["revision"]["nota"]
    (a, asunto, html), = enviados
    assert asunto.startswith("Corregir el montaje · INT-01") and "Vuelve a armarla" in html and "$" not in html
    assert _bitacora(client, admin, "planograma.rearmado")


@RELOJ
def test_datos_por_corregir_el_producto_que_el_erp_ya_no_trae(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp

    _plano(client, admin)
    te = _destino(client, admin, "Té frío 500 ml (ejemplo)", codigo="T-500")
    lac = _destino(client, admin, "Lácteos")
    _publicar(client, admin, "f-INT-01", [{"destino_id": te, "pb": 3000, "vertices": _rect(0, 0.3)},
                                          {"destino_id": lac, "pb": 3000, "vertices": _rect(0.3, 0.6)}])
    from datetime import datetime, timedelta, timezone

    from app.models.integracion import ProductoDelErp

    db = tp._bd()
    try:
        hace = datetime.now(timezone.utc) - timedelta(days=30)
        db.add(ProductoDelErp(id_externo="T-500", nombre="Té frío 500 ml (ejemplo)", activo=False,
                              creado_en=hace, actualizado_en=hace))
        db.commit()
    finally:
        db.close()
    # Sin el ERP conectado no se revisa.
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: False)
    r = client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"})
    assert r.status_code == 200 and r.json() == {"sede": "NAVE", "erp_conectado": False, "casos": []}
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    (caso,) = client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"]
    assert (caso["caso"], caso["producto"], caso["codigo"], caso["dias"]) == ("producto_del_erp", "Té frío 500 ml (ejemplo)", "INT-01", 30)
    assert _panel(client, admin)["datos_por_corregir"] == 1
    cuerpo = {"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "destino_id": te}
    # «Quitarlo del borrador»: arma el borrador sin él; lo que rige no cambia.
    r = client.post("/api/planogramas/panel/corregir/quitar", headers=admin, json=cuerpo)
    assert r.status_code == 200 and r.json()["borrador_nuevo"] is True
    cara = client.get("/api/planogramas/cara", headers=admin, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}).json()
    assert [p["destino_id"] for p in cara["planograma"]["borrador"]["piezas"]] == [lac]
    assert len(cara["planograma"]["vigente"]["piezas"]) == 2
    # Deshacer: el borrador que armó se va.
    deshacer = {"sede": "NAVE", "codigo_cara": "NAVE-INT-01", "codigo_externo": "T-500"}
    r = client.post("/api/planogramas/panel/corregir/quitar/deshacer", headers=admin, json=deshacer)
    assert r.status_code == 200, r.text
    cara = client.get("/api/planogramas/cara", headers=admin, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}).json()
    assert cara["planograma"]["borrador"] is None
    # «Dejarlo»: sale de la lista; deshacerlo lo devuelve.
    assert client.post("/api/planogramas/panel/corregir/dejar", headers=admin, json=cuerpo).status_code == 200
    assert client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"] == []
    assert client.post("/api/planogramas/panel/corregir/dejar/deshacer", headers=admin, json=deshacer).status_code == 200
    assert len(client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"]) == 1
    for accion in ("planograma.producto_quitado", "planograma.producto_quitado_deshecho",
                   "planograma.producto_dejado", "planograma.producto_dejado_deshecho"):
        assert _bitacora(client, admin, accion), accion


@RELOJ
def test_datos_por_corregir_el_planograma_de_una_cara_que_ya_no_esta(client, admin):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    _publicar(client, admin, "f-INT-02", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    # El mueble se borra del plano: su planograma sigue publicado.
    _plano(client, admin, [m for m in PLANO if m["code"] != "INT-02"])
    (caso,) = client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"]
    assert (caso["caso"], caso["motivo"], caso["codigo"]) == ("cara_sin_planograma", "sin_mueble", "INT-02")
    cuerpo = {"sede": "NAVE", "planograma_id": caso["planograma_id"]}
    r = client.post("/api/planogramas/panel/corregir/retirar", headers=admin, json=cuerpo)
    assert r.status_code == 200 and r.json()["versiones"] == [1]
    assert client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"] == []
    # Deshacer: vuelve a regir.
    r = client.post("/api/planogramas/panel/corregir/retirar/deshacer", headers=admin,
                    json={"sede": "NAVE", "codigo_cara": "NAVE-INT-02"})
    assert r.status_code == 200, r.text
    assert len(client.get("/api/planogramas/panel/corregir", headers=admin, params={"sede": "NAVE"}).json()["casos"]) == 1
    # Uno cuya cara sigue en el plano no se retira por acá.
    lac2 = _destino(client, admin, "Galletas")
    _publicar(client, admin, "f-INT-01", [{"destino_id": lac2, "pb": 4000, "vertices": _rect(0, 0.4)}])
    from app.models.planogramas import Planograma

    db = tp._bd()
    try:
        otro = db.query(Planograma).filter(Planograma.fixture_id == "f-INT-01").one().id
    finally:
        db.close()
    r = client.post("/api/planogramas/panel/corregir/retirar", headers=admin, json={"sede": "NAVE", "planograma_id": otro})
    assert r.status_code == 409


@RELOJ
def test_todo_es_de_administracion(client, admin, worker):
    _plano(client, admin)
    lac = _destino(client, admin, "Lácteos")
    v = _publicar(client, admin, "f-INT-01", [{"destino_id": lac, "pb": 4000, "vertices": _rect(0, 0.4)}])
    cuerpo = {"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "destino_id": lac}
    for metodo, ruta, datos in (
        ("get", "/api/planogramas/panel?sede=NAVE", None), ("get", "/api/planogramas/panel/corregir?sede=NAVE", None),
        ("post", "/api/planogramas/panel/recordar", {"version_id": v}), ("post", "/api/planogramas/panel/rearmar", {"version_id": v}),
        ("post", "/api/planogramas/panel/deshacer-revision", {"version_id": v}),
        ("post", "/api/planogramas/panel/corregir/quitar", cuerpo), ("post", "/api/planogramas/panel/corregir/dejar", cuerpo),
        ("post", "/api/planogramas/panel/corregir/retirar", {"sede": "NAVE", "planograma_id": 1}),
    ):
        r = getattr(client, metodo)(ruta, headers=worker, **({"json": datos} if datos is not None else {}))
        assert r.status_code == 403, (ruta, r.status_code)
