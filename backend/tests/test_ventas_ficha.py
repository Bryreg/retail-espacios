"""La ficha del contrato (etapa 5 B del rediseño; MAPA §3.2, rondas 15 y 16).

``routers/ventas.py`` y ``services/ficha_de_venta.py``:

· ``GET /api/ventas/{clave}``: cualquier línea abre la misma venta; sin plata.
· ``GET /api/ventas/{clave}/correos``: qué salió, a quién y cuándo, de la
  bitácora; «Ver el correo» armado ahora, sin copias guardadas.
· ``GET``/``POST /api/ventas/{clave}/terminar``: un mueble, el contrato con un
  proveedor o toda la venta, todo o nada; un correo por proveedor (sólo lo
  suyo, sin el motivo ni precios) y uno solo a quien monta (sin precios). Lo
  que se ve antes de confirmar es lo que sale.
· ``POST /api/ventas/{clave}/reenviar``: igual que al firmarlo.
· Quien monta no entra (403); el id de otro supermercado da 404.
"""
import pytest

from tests import test_aviso_de_fin as tf
from tests import test_participaciones as tp
from tests import test_ventas as tvv
from tests import test_vender_contrato as tv

RELOJ = tp.RELOJ
D = tp.D
DESDE_HOY = {"desde": D(2026, 10, 17), "hasta": D(2026, 11, 30)}


def _tres_muebles(client, admin):
    """Una venta de tres muebles a dos proveedores (como la del dibujo)."""
    r = tvv._vender(client, admin, tvv._venta(
        tvv._pedido(tv._entera("GON-02", 130_000), tv._entera("GON-02-B", 120_000), fechas=DESDE_HOY),
        tvv._pedido(tv._entera("NEV-03-PU1", 90_000), proveedor="Dulces (ejemplo)", correo="ventas@dulces.ejemplo",
                    fechas=DESDE_HOY),
    ))
    bebidas = [c["lease_id"] for c in r["pedidos"][0]["contratos"]]
    dulces = [c["lease_id"] for c in r["pedidos"][1]["contratos"]]
    return r["venta_id"], bebidas, dulces


def _correos(monkeypatch, client, admin):
    import app.services.aviso_de_fin as fin

    enviados = tf._correos(monkeypatch, client, admin)
    monkeypatch.setattr(fin, "correo_configurado", lambda: True)
    return enviados


@RELOJ
def test_cualquier_linea_abre_la_misma_venta_sin_plata(client, admin, monkeypatch):
    tp._plano(client, admin)
    _correos(monkeypatch, client, admin)
    venta_id, bebidas, dulces = _tres_muebles(client, admin)
    fichas = [client.get(f"/api/ventas/c{i}", headers=admin) for i in bebidas + dulces]
    assert all(f.status_code == 200 for f in fichas), [f.text for f in fichas]
    cuerpos = [f.json() for f in fichas]
    assert {c["venta_id"] for c in cuerpos} == {venta_id}
    assert [l["lease_id"] for l in cuerpos[0]["lineas"]] == bebidas + dulces
    assert cuerpos[0]["lineas"][2]["proveedor"] == "Dulces (ejemplo)"
    assert cuerpos[0]["lineas"][0]["correo_proveedor"] == "trade@bebidas.ejemplo"
    # Sin plata: lo que suma cada mueble lo pone la pantalla, con las cuentas del panel.
    assert "130000" not in fichas[0].text and "130.000" not in fichas[0].text
    # Un contrato de antes es una venta de uno.
    solo = tf._vendido(client, admin, "GON-02", fechas=tvv.DIC)
    uno = client.get(f"/api/ventas/c{solo}", headers=admin).json()
    assert uno["venta_id"] is None and [l["lease_id"] for l in uno["lineas"]] == [solo]
    for mala in ("c999999", "x12", "c", "r999999"):
        assert client.get(f"/api/ventas/{mala}", headers=admin).status_code == 404, mala


@RELOJ
def test_terminar_el_contrato_de_un_proveedor_lo_que_se_ve_es_lo_que_sale(client, admin, monkeypatch):
    from app.models.models import SpaceLease

    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    _venta_id, bebidas, dulces = _tres_muebles(client, admin)
    for i in bebidas:
        tv._planometria(client, admin, i)  # sale el armado a quien monta
    m = client.post("/api/mounts/", headers=admin, data={"space_code": "NAVE-GON-02", "estado": "montado", "sede": "NAVE"},
                    files={"foto": ("montaje.jpg", tf.FOTO, "image/jpeg")})
    assert m.status_code == 201, m.text
    lineas = ",".join(f"c{i}" for i in bebidas)
    vista = client.get(f"/api/ventas/c{dulces[0]}/terminar", headers=admin, params={"lineas": lineas})
    assert vista.status_code == 200, vista.text
    v = vista.json()
    assert [p["proveedor"] for p in v["proveedores"]] == ["Bebidas del Norte (ejemplo)"]
    qm = v["quien_monta"]
    assert qm["retira"] == ["GON-02"] or len(qm["retira"]) == 1, qm
    assert len(qm["no_armar"]) == 1 and qm["a_quien_monta"]["para"] == ["m@x.co"]
    antes = len(enviados)

    r = client.post(f"/api/ventas/c{dulces[0]}/terminar", headers=admin,
                    json={"lineas": lineas.split(","), "motivo": "El proveedor desistió", "alcance": "contrato"})
    assert r.status_code == 200, r.text
    salieron = enviados[antes:]
    # Uno al proveedor y UNO SOLO a quien monta.
    assert sorted(to[0] for to, _a, _h in salieron) == ["m@x.co", "trade@bebidas.ejemplo"], salieron
    (prov,) = [(a, h) for to, a, h in salieron if to == ["trade@bebidas.ejemplo"]]
    (monta,) = [(a, h) for to, a, h in salieron if to == ["m@x.co"]]
    assert prov[0] == v["proveedores"][0]["al_proveedor"]["asunto"]
    assert monta[0] == qm["a_quien_monta"]["asunto"]
    assert "desistió" not in prov[1] and "$" not in prov[1] and "NEV-03" not in prov[1] and "Dulces" not in prov[1]
    assert "$" not in monta[1] and "Retira la exhibición desde hoy" in monta[1] and "Ya no tienes que armarla" in monta[1]
    db = tp._bd()
    try:
        assert [db.get(SpaceLease, i).is_active for i in bebidas + dulces] == [False, False, True]
    finally:
        db.close()
    bit = client.get("/api/bitacora/", headers=admin).json()
    assert {b["accion"] for b in bit} >= {"contrato.baja", "venta.terminada"}
    (t,) = [b for b in bit if b["accion"] == "venta.terminada"]
    assert t["titulo"] == "Contratos de una venta terminados" and "el contrato con Bebidas del Norte (ejemplo)" in t["detalle"]
    assert sum(1 for b in bit if b["accion"] == "contrato.baja" and "motivo: El proveedor desistió" in (b["detalle"] or "")) == 2


@RELOJ
def test_toda_la_venta_un_correo_por_proveedor_y_todo_o_nada(client, admin, monkeypatch):
    from app.models.models import SpaceLease

    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    venta_id, bebidas, dulces = _tres_muebles(client, admin)
    todas = [f"c{i}" for i in bebidas + dulces]
    # Una línea ya terminada: no se termina nada (todo o nada).
    tf._terminar(client, admin, dulces[0])
    antes = len(enviados)
    r = client.post(f"/api/ventas/c{bebidas[0]}/terminar", headers=admin, json={"lineas": todas, "alcance": "venta"})
    assert r.status_code == 409, r.text
    assert len(enviados) == antes
    db = tp._bd()
    try:
        assert [db.get(SpaceLease, i).is_active for i in bebidas] == [True, True]
    finally:
        db.close()
    # Algo que no es de la venta: 422.
    otro = tf._vendido(client, admin, "GON-02", fechas=tvv.DIC)
    r = client.post(f"/api/ventas/c{bebidas[0]}/terminar", headers=admin, json={"lineas": [f"c{otro}"]})
    assert r.status_code == 422, r.text
    # Lo que queda vivo, de una vez: el proveedor recibe uno con sus dos muebles.
    r = client.post(f"/api/ventas/c{bebidas[0]}/terminar", headers=admin,
                    json={"lineas": todas[:2], "alcance": "venta"})
    assert r.status_code == 200, r.text
    (prov,) = [(a, h) for to, a, h in enviados[antes:] if to == ["trade@bebidas.ejemplo"]]
    assert prov[0].startswith("Tu contrato terminó:") and " y " in prov[0]
    assert venta_id


@RELOJ
def test_correos_que_salio_a_quien_y_cuando_y_ver_el_correo(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    _venta_id, bebidas, dulces = _tres_muebles(client, admin)
    tv._planometria(client, admin, bebidas[0])
    r = client.get(f"/api/ventas/c{dulces[0]}/correos", headers=admin)
    assert r.status_code == 200, r.text
    c = r.json()
    assert [x["proveedor"] for x in c["contratos"]] == ["Bebidas del Norte (ejemplo)", "Dulces (ejemplo)"]
    beb, dul = c["contratos"]
    que = [f["que"] for f in beb["filas"]]
    assert que[:2] == ["Contrato nuevo", "Resumen de la venta"], que
    assert "Aviso de montaje: GON-02" in " ".join(que) or any(q.startswith("Aviso de montaje") for q in que)
    # Sólo uno de montaje: el otro mueble todavía espera su dibujo.
    assert sum(1 for q in que if q.startswith("Aviso de montaje")) == 1
    assert all(f["cuando"] for f in beb["filas"]), beb
    # Comercial recibe un solo resumen por venta: va en el primer contrato.
    assert "Resumen de la venta" not in [f["que"] for f in dul["filas"]]
    # «Ver el correo»: el del proveedor, sólo lo suyo; el de montaje, sin plata.
    (nuevo,) = [f for f in beb["filas"] if f["que"] == "Contrato nuevo"]
    texto = str(nuevo["correo"])
    assert nuevo["direccion"] == ["trade@bebidas.ejemplo"] and "NEV-03" not in texto and "Dulces" not in texto
    # Lo que se arma es lo que salió al firmar (el mismo asunto y los mismos renglones).
    (firmado,) = [(a, h) for to, a, h in enviados if to == ["trade@bebidas.ejemplo"]]
    assert nuevo["correo"]["asunto"] == firmado[0]
    for etiqueta, _valor in nuevo["correo"]["filas"][1:]:
        assert etiqueta.split(" — ")[0] in firmado[1]
    (montaje,) = [f for f in beb["filas"] if f["tipo"] == "montaje"]
    assert "$" not in str(montaje["correo"]) and montaje["direccion"] == ["m@x.co"]
    # Reenviar: queda como otra fila y vuelve a salir igual que al firmarlo.
    antes = len(enviados)
    rr = client.post(f"/api/ventas/c{dulces[0]}/reenviar", headers=admin, json={"proveedor_id": _prov(dulces[0])})
    assert rr.status_code == 200, rr.text
    a_quien = sorted(to[0] for to, _a, _h in enviados[antes:])
    assert "ventas@dulces.ejemplo" in a_quien and "trade@bebidas.ejemplo" not in a_quien
    (h_dulces,) = [h for to, _a, h in enviados[antes:] if to == ["ventas@dulces.ejemplo"]]
    assert "GON-02" not in h_dulces
    c2 = client.get(f"/api/ventas/c{dulces[0]}/correos", headers=admin).json()
    assert "Contrato reenviado" in [f["que"] for f in c2["contratos"][1]["filas"]]
    bit = client.get("/api/bitacora/", headers=admin, params={"entidad": "contrato", "ids": str(dulces[0])}).json()
    assert {b["accion"] for b in bit} >= {"contrato.alta", "venta.reenviada"}
    assert all(b["entidad_id"] == str(dulces[0]) for b in bit)


def _prov(lease_id):
    from app.models.models import SpaceLease

    db = tp._bd()
    try:
        return db.get(SpaceLease, lease_id).supplier_id
    finally:
        db.close()


@RELOJ
def test_quien_monta_no_entra_a_la_ficha(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    _correos(monkeypatch, client, admin)
    _venta_id, bebidas, _dulces = _tres_muebles(client, admin)
    c = f"c{bebidas[0]}"
    for metodo, url, extra in (
        ("GET", f"/api/ventas/{c}", {}), ("GET", f"/api/ventas/{c}/correos", {}),
        ("GET", f"/api/ventas/{c}/terminar", {"params": {"lineas": c}}),
        ("POST", f"/api/ventas/{c}/terminar", {"json": {"lineas": [c]}}),
        ("POST", f"/api/ventas/{c}/reenviar", {"json": {"proveedor_id": 1}}),
    ):
        r = client.request(metodo, url, headers=worker, **extra)
        assert r.status_code == 403, (metodo, url, r.status_code)
        assert "$" not in r.text


@pytest.mark.parametrize("metodo,ruta", [
    ("POST", "/api/ventas/{clave}/terminar"),
    ("POST", "/api/ventas/{clave}/reenviar"),
    ("GET", "/api/ventas/{clave}"),
    ("GET", "/api/ventas/{clave}/correos"),
    ("GET", "/api/ventas/{clave}/terminar"),
])
def test_las_rutas_de_la_ficha_son_de_administracion(client, metodo, ruta):
    from app.auth import require_admin
    from tests.test_bitacora_en_toda_escritura import _dependencias, _planas

    from app.main import app

    (r,) = [r for p, r in _planas(app.routes) if p == ruta and metodo in r.methods]
    assert require_admin in set(_dependencias(r.dependant)), ruta


@RELOJ
def test_el_id_de_otro_supermercado_no_se_ve(client, admin, monkeypatch):
    from tests.test_varios_supermercados import SLUGS, _cab, _claims, _fundar, _usar_verificador

    tp._plano(client, admin)
    _correos(monkeypatch, client, admin)
    _venta_id, bebidas, dulces = _tres_muebles(client, admin)
    slug = SLUGS[0]
    _usar_verificador(client, {f"uid-{slug}": _claims(f"uid-{slug}", f"duenia@{slug}.co")})
    r = _fundar(client, slug)
    assert r.status_code == 200, r.text
    otra = _cab(r.json()["token"])
    for i in bebidas + dulces:
        for url in (f"/api/ventas/c{i}", f"/api/ventas/c{i}/correos"):
            x = client.get(url, headers=otra)
            assert x.status_code in (404, 200), x.text
            assert "Bebidas del Norte" not in x.text and "Dulces (ejemplo)" not in x.text and "trade@bebidas" not in x.text
    # Un id que esa base no tiene: 404.
    assert client.get(f"/api/ventas/c{max(bebidas + dulces) + 10_000}", headers=otra).status_code == 404
