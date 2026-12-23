"""La venta de varios muebles, de una sola vez (etapa 4 del rediseño, PR B).

``POST /api/ventas`` (``routers/ventas.py``, ``services/ventas.py``): varios
pedidos —cada uno con su proveedor, su marca y sus fechas— revisados todos
juntos y guardados en UN commit, todo o nada. Y la «huella»: los contratos que
ya existían no cambian ni una coma.
"""
import hashlib
import json

from tests import test_participaciones as tp
from tests import test_vender_contrato as tv

RELOJ = tp.RELOJ
D = tp.D
NOV = {"desde": D(2026, 11, 1), "hasta": D(2026, 11, 30)}
DIC = {"desde": D(2026, 12, 1), "hasta": D(2026, 12, 31)}


def _pedido(*lineas, proveedor="Bebidas del Norte (ejemplo)", correo="trade@bebidas.ejemplo", fechas=NOV, **extra):
    return {"proveedor": proveedor, "correo": correo, "marca": None, **fechas, "lineas": list(lineas), **extra}


def _venta(*pedidos, **extra):
    return {"sede": "NAVE", "tipo": "contrato", **extra, "pedidos": list(pedidos)}


def _vender(client, admin, cuerpo, codigo=200, validar=False):
    r = client.post("/api/ventas" + ("?validar=1" if validar else ""), headers=admin, json=cuerpo)
    assert r.status_code == codigo, r.text
    return r.json()


def _cuantos(modelo):
    return tv._cuantos(modelo)


def _huella():
    """La huella de TODO lo comercial que hay: cada contrato y lo que cuelga de él."""
    from app.models.models import SpaceLease
    from app.models.vender import CobroPorVenta, CondicionesDeContrato, ReservaDeEspacio
    from app.models.participaciones import Participacion

    db = tp._bd()
    try:
        filas = []
        for l in db.query(SpaceLease).order_by(SpaceLease.id):
            filas.append(("lease", l.id, l.space_id, l.supplier_id, l.marca, str(l.start_date), str(l.end_date),
                          l.monthly_rent, l.is_active, l.notes))
        for c in db.query(CondicionesDeContrato).order_by(CondicionesDeContrato.lease_id):
            filas.append(("cond", c.lease_id, c.modo_precio, c.valor_tecleado))
        for c in db.query(CobroPorVenta).order_by(CobroPorVenta.lease_id):
            filas.append(("cobro", c.lease_id, c.porcentaje, c.corte))
        for r in db.query(ReservaDeEspacio).order_by(ReservaDeEspacio.id):
            filas.append(("reserva", r.id, r.space_id, r.supplier_id, str(r.desde), str(r.hasta), r.estado, r.lease_id))
        for t in db.query(Participacion).order_by(Participacion.id):
            filas.append(("termino", t.id, t.space_id, t.estado, t.puntos_basicos, str(t.desde), str(t.hasta),
                          t.lease_id, t.version))
        return filas
    finally:
        db.close()


def _script_de_huella():
    import importlib.util
    from pathlib import Path

    ruta = Path(__file__).resolve().parents[1] / "scripts" / "huella_de_contratos.py"
    spec = importlib.util.spec_from_file_location("huella_de_contratos", ruta)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def _sello(filas):
    return hashlib.sha256(json.dumps(filas, default=str).encode()).hexdigest()


@RELOJ
def test_tres_muebles_a_dos_proveedores_con_sus_fechas_de_una_vez(client, admin, monkeypatch):
    from app.models.models import SpaceLease
    from app.models.vender import LineaDeVenta, Venta

    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    r = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000), tv._entera("GON-02-B", 120_000)),
        _pedido(tv._entera("NEV-03-PU1", 90_000), proveedor="Café (ejemplo)", correo="mercadeo@cafe.ejemplo", fechas=DIC),
    ))
    assert [len(p["contratos"]) for p in r["pedidos"]] == [2, 1]
    assert _cuantos(SpaceLease) == 3 and _cuantos(Venta) == 1 and _cuantos(LineaDeVenta) == 3
    # Un correo a comercial; cada proveedor, sólo lo suyo.
    assert len([1 for to, _a, _h in enviados if "g@x.co" in to]) == 1
    (bebidas,) = [h for to, _a, h in enviados if to == ["trade@bebidas.ejemplo"]]
    (cafe,) = [h for to, _a, h in enviados if to == ["mercadeo@cafe.ejemplo"]]
    assert "GON-02" in bebidas and "NEV-03" not in bebidas
    assert "NEV-03" in cafe and "GON-02" not in cafe
    # Lo que la pantalla dice de cada pedido: el proveedor de ESE pedido.
    assert r["pedidos"][0]["avisos"]["proveedor"] == ["trade@bebidas.ejemplo"]
    assert r["pedidos"][1]["avisos"]["proveedor"] == ["mercadeo@cafe.ejemplo"]


@RELOJ
def test_todo_o_nada_si_una_linea_choca_no_queda_nada(client, admin, monkeypatch):
    from app.models.models import SpaceLease
    from app.models.vender import LineaDeVenta, Venta

    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    tv._vender(client, admin, tv._pedido(tv._entera("NEV-03-PU1", 90_000), **DIC))
    antes = (_cuantos(SpaceLease), len(enviados))
    r = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000)),
        _pedido(tv._entera("NEV-03-PU1", 90_000), proveedor="Café (ejemplo)", fechas=DIC),
    ), codigo=409)
    filas = r["detail"]["filas"]
    assert [(f["pedido"], f["indice"]) for f in filas] == [(1, 0)]
    assert _cuantos(SpaceLease) == antes[0] and _cuantos(Venta) == 0 and _cuantos(LineaDeVenta) == 0
    assert len(enviados) == antes[1], "salió un correo de una venta que no se guardó"


@RELOJ
def test_el_mismo_mueble_en_dos_pedidos_con_fechas_que_se_pisan_choca(client, admin):
    tp._plano(client, admin)
    r = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000)),
        _pedido(tv._entera("GON-02", 130_000), proveedor="Café (ejemplo)", fechas={"desde": D(2026, 11, 20), "hasta": D(2026, 12, 10)}),
    ), codigo=409)
    assert [(f["pedido"], f["indice"]) for f in r["detail"]["filas"]] == [(1, 0)]
    # Con fechas que no se pisan, entra.
    _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000)),
        _pedido(tv._entera("GON-02", 130_000), proveedor="Café (ejemplo)", fechas=DIC),
    ))


@RELOJ
def test_dos_porcentajes_de_la_misma_cara_en_dos_pedidos_se_suman(client, admin):
    tp._plano(client, admin)
    r = _vender(client, admin, _venta(
        _pedido(tv._pct("GON-01", 6000)),
        _pedido(tv._pct("GON-01", 5000), proveedor="Café (ejemplo)"),
    ), codigo=409)
    (fila,) = r["detail"]["filas"]
    assert fila["pedido"] == 1 and fila["code"] == "capacidad_excedida"
    assert "Bebidas" not in fila["mensaje"] and "60" not in fila["mensaje"], "nombra a otro o dice su %"


@RELOJ
def test_una_cara_entera_y_un_porcentaje_de_la_misma_cara_nunca_entran_juntos(client, admin):
    """Una cara se vende por participación (entera no: «puedes darle el 100 %») o
    no (y un % no): en ningún pedido, ni repartidos entre dos, entran las dos
    cosas. No queda nada escrito."""
    from app.models.models import SpaceLease
    from app.models.participaciones import Participacion

    tp._plano(client, admin)
    for entera, pct in (("GON-01", "GON-01"), ("GON-02", "GON-02"), ("NEV-03-PU1", "NEV-03")):
        r = _vender(client, admin, _venta(
            _pedido(tv._entera(entera, 130_000)),
            _pedido(tv._pct(pct, 2500), proveedor="Café (ejemplo)"),
        ), codigo=409)
        assert r["detail"]["filas"], entera
        r = tv._vender(client, admin, tv._pedido(tv._entera(entera, 130_000), tv._pct(pct, 2500)), codigo=409)
        assert r["detail"]["filas"] and all("pedido" not in f for f in r["detail"]["filas"]), \
            "/contratos/vender cambió la forma de sus filas"
    assert _cuantos(SpaceLease) == 0 and _cuantos(Participacion) == 0


@RELOJ
def test_validar_no_escribe_nada(client, admin):
    from app.models.models import SpaceLease
    from app.models.vender import Venta

    tp._plano(client, admin)
    r = _vender(client, admin, _venta(_pedido(tv._entera("GON-02", 130_000))), validar=True)
    assert r == {"ok": True, "filas": []}
    assert _cuantos(SpaceLease) == 0 and _cuantos(Venta) == 0


@RELOJ
def test_permisos_quien_monta_no_vende(client, admin, worker):
    tp._plano(client, admin)
    r = client.post("/api/ventas", headers=worker, json=_venta(_pedido(tv._entera("GON-02", 130_000))))
    assert r.status_code == 403, r.text


@RELOJ
def test_los_contratos_que_ya_existen_no_cambian_la_huella(client, admin, monkeypatch):
    """Contratos «de antes» (sin venta), de todas las formas: enteros, por partes,
    por % de la cara, por ventas, reserva. Se vende y se firma un apartado de
    otra venta: la huella de lo de antes queda idéntica."""
    tp._plano(client, admin)
    tv._correos(monkeypatch, client, admin)
    tv._vender(client, admin, tv._pedido(tv._entera("GON-02", 130_000)))
    tv._vender(client, admin, tv._pedido(tv._entera("NEV-03-PU1", 60_000)))
    tv._vender(client, admin, tv._pedido(tv._pct("GON-01", 2500, 600_000)))
    tv._vender(client, admin, tv._pedido(tv._entera("NEV-03-PU3", 0), cobro={"modo": "ventas", "porcentaje": 6, "corte": "mensual"}))
    tv._vender(client, admin, tv._pedido(tv._entera("GON-02-B", 90_000), tipo="reserva", caduca=D(2026, 10, 24)))
    antes = _huella()
    script = _script_de_huella()
    db = tp._bd()
    try:
        from app.models.models import SpaceLease
        ultimo = max(l.id for l in db.query(SpaceLease))
        por_sede_antes = {k: v for k, v in script.huella(db, hasta_id=ultimo).items()}
    finally:
        db.close()

    r = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000), fechas=DIC),
        _pedido(tv._entera("NEV-03-PU2", 60_000), proveedor="Café (ejemplo)", fechas=DIC),
    ))
    assert r["venta_id"]
    apartado = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 90_000), fechas={"desde": D(2027, 1, 1), "hasta": D(2027, 1, 31)}),
        tipo="reserva", caduca=D(2026, 10, 24)))
    (res,) = apartado["pedidos"][0]["reservas"]
    f = client.post("/api/ventas/firmar", headers=admin, json={"reserva_id": res["reserva_id"]})
    assert f.status_code == 200, f.text

    despues = _huella()
    for fila in antes:
        assert fila in despues, f"cambió algo de antes: {fila}"
    # Lo de antes, en el mismo orden y con el mismo sello: no cambió ni una coma.
    assert _sello([x for x in despues if x in antes]) == _sello(antes)
    assert len(despues) > len(antes), "la venta no escribió nada nuevo"
    # El script de la copia (`scripts/huella_de_contratos.py`) dice lo mismo: los
    # contratos de antes, contados y sellados, no cambiaron.
    db = tp._bd()
    try:
        por_sede_despues = script.huella(db, hasta_id=ultimo)
    finally:
        db.close()
    assert {k: (v["contratos"], v["valor"]) for k, v in por_sede_despues.items()} == \
        {k: (v["contratos"], v["valor"]) for k, v in por_sede_antes.items()}


@RELOJ
def test_firmar_un_apartado_de_varios_muebles_los_firma_juntos(client, admin, monkeypatch):
    from app.models.vender import LineaDeVenta, ReservaDeEspacio

    tp._plano(client, admin)
    enviados = tv._correos(monkeypatch, client, admin)
    r = _vender(client, admin, _venta(
        _pedido(tv._entera("GON-02", 130_000), tv._entera("NEV-03-PU1", 90_000)),
        _pedido(tv._entera("GON-02-B", 90_000), proveedor="Café (ejemplo)", correo="mercadeo@cafe.ejemplo"),
        tipo="reserva", caduca=D(2026, 10, 24)))
    assert not [1 for to, _a, _h in enviados], "un apartado no manda correos"
    primera = r["pedidos"][0]["reservas"][0]["reserva_id"]

    f = client.post("/api/ventas/firmar", headers=admin, json={"reserva_id": primera})
    assert f.status_code == 200, f.text
    assert sorted(c["espacio"] for c in f.json()["contratos"]) == ["NAVE-GON-02", "NAVE-NEV-03-PU1"]
    # El de Café sigue apartado: cada proveedor firma lo suyo.
    db = tp._bd()
    try:
        vivas = [x.space.code for x in db.query(ReservaDeEspacio).filter(ReservaDeEspacio.estado == "viva")]
        assert vivas == ["NAVE-GON-02-B"]
        assert db.query(LineaDeVenta).filter(LineaDeVenta.lease_id.isnot(None)).count() == 2
    finally:
        db.close()
    assert [1 for to, _a, _h in enviados if to == ["trade@bebidas.ejemplo"]]
    assert not [1 for to, _a, _h in enviados if to == ["mercadeo@cafe.ejemplo"]]

    # Firmarlo de nuevo: ya no hay nada vivo de ese proveedor.
    again = client.post("/api/ventas/firmar", headers=admin, json={"reserva_id": primera})
    assert again.status_code == 409, again.text


@RELOJ
def test_la_compuerta_del_plan(client, admin, monkeypatch):
    tp._plano(client, admin)
    import app.plan as plan

    monkeypatch.setattr(plan, "es_gratis", lambda *a, **k: True, raising=False)
    # La vista previa se puede en el plan gratis; guardar no (la cubre test_compuerta_del_plan).
    r = client.post("/api/ventas?validar=1", headers=admin, json=_venta(_pedido(tv._entera("GON-02", 130_000))))
    assert r.status_code == 200, r.text
