"""Editar el contrato ENTERO de un proveedor con varios muebles, de una vez
(``POST /api/ventas/{clave}/editar``, ``services/editar_contrato_entero.py``;
decisión del dueño del 25 dic 2026, dibujo MAPA §2.2 «Modo editar»).

La venta es la de la ficha (``test_ventas_ficha._tres_muebles``): GON-02 y
GON-02-B de Bebidas del Norte (ejemplo), NEV-03-PU1 de Dulces (ejemplo). Cada
edición es el pedido de «Editar contrato» de siempre (``test_editar_contrato``).
«Hoy» es el 17 de octubre de 2026 (``RELOJ``). Todo ``import app.*`` va adentro
de las funciones (el fixture ``client`` purga ``sys.modules``).
"""
import subprocess
from pathlib import Path

from tests import test_participaciones as tp
from tests import test_ventas_ficha as tf
from tests.test_editar_contrato import _esperado, _lease
from tests.test_vender_contrato import _entera, _planometria

RELOJ = tp.RELOJ
D = tp.D
BEBIDAS = "Bebidas del Norte (ejemplo)"


def _edicion(lease_id, espacio, valor, proveedor=BEBIDAS, correo="trade@bebidas.ejemplo", esperado=None, **extra):
    """El pedido de «Editar contrato» de un mueble, como lo arma la pantalla."""
    cuerpo = {"sede": "NAVE", "proveedor": proveedor, "correo": correo, "marca": None, "tipo": "contrato",
              **tf.DESDE_HOY, "lineas": [_entera(espacio, valor)],
              "edita": {"lease_id": lease_id, "esperado": esperado if esperado is not None else _esperado(lease_id)}}
    cuerpo.update(extra)
    return cuerpo


def _proveedor_id(lease_id):
    from app.models.models import SpaceLease

    db = tp._bd()
    try:
        return db.get(SpaceLease, lease_id).supplier_id
    finally:
        db.close()


def _editar(client, admin, clave, proveedor_id, *ediciones, codigo=200, validar=False):
    r = client.post(f"/api/ventas/{clave}/editar" + ("?validar=1" if validar else ""), headers=admin,
                    json={"proveedor_id": proveedor_id, "ediciones": list(ediciones)})
    assert r.status_code == codigo, r.text
    return r.json()


def _preparar(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = tf._correos(monkeypatch, client, admin)
    venta_id, bebidas, dulces = tf._tres_muebles(client, admin)
    return enviados, bebidas, dulces


@RELOJ
def test_los_dos_muebles_de_una_vez_y_un_correo_por_rol(client, admin, monkeypatch):
    enviados, (gon_a, gon_b), (nev,) = _preparar(client, admin, monkeypatch)
    for i in (gon_a, gon_b):
        _planometria(client, admin, i)  # a quien monta ya le llegó el armado
    enviados.clear()
    prov = _proveedor_id(gon_a)
    out = _editar(client, admin, f"c{nev}", prov,
                  _edicion(gon_a, "GON-02", 150_000, hasta=D(2026, 12, 31)),
                  _edicion(gon_b, "GON-02-B", 120_000, hasta=D(2026, 12, 31)))
    assert [e["modo"] for e in out["ediciones"]] == ["en_el_lugar", "en_el_lugar"]
    # Los mismos contratos (mismo id), corregidos en su lugar.
    a, b, n = _lease(gon_a), _lease(gon_b), _lease(nev)
    assert (a["valor"], a["hasta"], b["hasta"]) == (150_000, "2026-12-31", "2026-12-31")
    assert n["hasta"] == "2026-11-30", "el mueble del otro proveedor no se toca"

    # UN correo por rol para todo el contrato, no uno por mueble.
    para = sorted(tuple(to) for to, _a, _h in enviados)
    assert para == sorted([("g@x.co", "a@x.co"), ("m@x.co",), ("trade@bebidas.ejemplo",)]), para
    por = {tuple(to): (asunto, html) for to, asunto, html in enviados}
    asunto, html = por[("g@x.co", "a@x.co")]
    assert asunto.startswith("Contrato modificado — GON-02") and "· NAVE" in asunto
    assert "150.000" in html and "Lo cambió" in html and "Dulces" not in html
    asunto, html = por[("trade@bebidas.ejemplo",)]
    assert asunto.startswith("Tu contrato cambió: GON-02")
    # El proveedor ve sólo lo suyo: nada del otro proveedor ni de su mueble.
    assert "Dulces" not in html and "NEV-03" not in html and "90.000" not in html
    asunto, html = por[("m@x.co",)]
    assert "$" not in html and "150.000" not in html, "quien monta nunca ve dinero"
    assert html.count("?montar=") >= 2, "los dos muebles en el mismo correo"
    assert out["avisos"]["proveedor"] == ["trade@bebidas.ejemplo"]

    bit = client.get("/api/bitacora/", headers=admin).json()
    (v,) = [x for x in bit if x["accion"] == "venta.editada"]
    assert v["titulo"] == "Contrato de una venta editado y reenviado"
    assert f"el contrato con {BEBIDAS} · 2 muebles · avisados: comercial, {BEBIDAS}, quien monta" in v["detalle"]
    assert sum(1 for x in bit if x["accion"] == "contrato.editado") == 2


@RELOJ
def test_todo_o_nada_si_uno_cambio_entretanto_no_queda_nada_ni_sale_correo(client, admin, monkeypatch):
    enviados, (gon_a, gon_b), (nev,) = _preparar(client, admin, monkeypatch)
    enviados.clear()
    prov = _proveedor_id(gon_a)
    viejo = _esperado(gon_b)
    viejo["valor"] = 1  # lo que la pantalla mostró ya no es lo que dice la base
    r = _editar(client, admin, f"c{gon_a}", prov,
                _edicion(gon_a, "GON-02", 150_000),
                _edicion(gon_b, "GON-02-B", 999_000, esperado=viejo), codigo=409)
    assert r["detail"]["code"] == "contrato_cambio" and r["detail"]["pedido"] == 1
    assert _lease(gon_a)["valor"] == 130_000, "el primero tampoco quedó"
    assert enviados == []
    bit = client.get("/api/bitacora/", headers=admin).json()
    assert not [x for x in bit if x["accion"] in ("venta.editada", "contrato.editado")]

    # Lo que choca con otra venta: el 409 de siempre, cada fila con su pedido.
    otro = tf.tf._vendido(client, admin, "GON-02-B", fechas={"desde": D(2026, 12, 1), "hasta": D(2026, 12, 31)})
    assert otro
    enviados.clear()
    r = _editar(client, admin, f"c{gon_a}", prov,
                _edicion(gon_a, "GON-02", 150_000),
                _edicion(gon_b, "GON-02-B", 120_000, hasta=D(2026, 12, 15)), codigo=409)
    assert r["detail"]["code"] == "contrato_invalido"
    assert {f["pedido"] for f in r["detail"]["filas"]} == {1}
    assert _lease(gon_a)["valor"] == 130_000 and _lease(gon_b)["hasta"] == "2026-11-30"
    # La vista previa dice lo mismo y no deja nada.
    previa = _editar(client, admin, f"c{gon_a}", prov,
                     _edicion(gon_a, "GON-02", 150_000),
                     _edicion(gon_b, "GON-02-B", 120_000, hasta=D(2026, 12, 15)), validar=True)
    assert previa["ok"] is False and {f["pedido"] for f in previa["filas"]} == {1}
    previa = _editar(client, admin, f"c{gon_a}", prov, _edicion(gon_a, "GON-02", 150_000), validar=True)
    assert previa == {"ok": True, "filas": []}
    assert _lease(gon_a)["valor"] == 130_000 and enviados == []


@RELOJ
def test_un_proveedor_no_edita_ni_ve_lo_de_otro(client, admin, monkeypatch):
    enviados, (gon_a, gon_b), (nev,) = _preparar(client, admin, monkeypatch)
    enviados.clear()
    bebidas, dulces = _proveedor_id(gon_a), _proveedor_id(nev)
    # El mueble de Dulces no es del contrato con Bebidas.
    r = _editar(client, admin, f"c{gon_a}", bebidas, _edicion(gon_a, "GON-02", 150_000),
                _edicion(nev, "NEV-03-PU1", 1, proveedor="Dulces (ejemplo)", correo="ventas@dulces.ejemplo"),
                codigo=422)
    assert r["detail"]["code"] == "no_es_del_contrato" and r["detail"]["pedido"] == 1
    # Un contrato de otra venta, tampoco.
    suelto = tf.tf._vendido(client, admin, "GON-02", fechas={"desde": D(2026, 12, 1), "hasta": D(2026, 12, 31)})
    enviados.clear()
    r = _editar(client, admin, f"c{gon_a}", _proveedor_id(suelto), _edicion(suelto, "GON-02", 1), codigo=422)
    assert r["detail"]["code"] == "nada_que_editar"
    assert _lease(gon_a)["valor"] == 130_000 and enviados == []

    # Un mueble que pasa a Dulces: Dulces recibe sólo lo de ahora de ese mueble;
    # Bebidas, sólo el suyo, sin saber a quién se le dio el otro.
    out = _editar(client, admin, f"c{gon_a}", bebidas,
                  _edicion(gon_a, "GON-02", 140_000),
                  _edicion(gon_b, "GON-02-B", 120_000, proveedor="Dulces (ejemplo)", correo=None))
    assert sorted(out["avisos"]["proveedor"]) == ["trade@bebidas.ejemplo", "ventas@dulces.ejemplo"]
    por = {tuple(to): (asunto, html) for to, asunto, html in enviados}
    _a, html = por[("trade@bebidas.ejemplo",)]
    assert "Dulces" not in html and "GON-02·B" not in html, html
    asunto, html = por[("ventas@dulces.ejemplo",)]
    assert "GON-02·B" in asunto and BEBIDAS not in html and "Antes" not in html, "lo de antes era de otro"
    assert _proveedor_id(gon_b) == dulces


@RELOJ
def test_otra_forma_de_venderse_se_edita_sola_y_lo_que_no_se_puede_traer(client, admin, monkeypatch):
    enviados, (gon_a, gon_b), (nev,) = _preparar(client, admin, monkeypatch)
    enviados.clear()
    prov = _proveedor_id(gon_a)
    # GON-02 pasaría a otro espacio: un reemplazo, que la venta no sabría leer.
    r = _editar(client, admin, f"c{gon_a}", prov,
                _edicion(gon_b, "GON-02-B", 120_000, hasta=D(2026, 12, 31)),
                _edicion(gon_a, "NEV-03-PU2", 130_000), codigo=409)
    assert r["detail"]["code"] == "edita_forma" and r["detail"]["pedido"] == 1
    assert _lease(gon_b)["hasta"] == "2026-11-30" and _lease(gon_a)["activo"] is True
    # El mismo mueble dos veces, o sin decir cuál: 422.
    r = _editar(client, admin, f"c{gon_a}", prov, _edicion(gon_a, "GON-02", 1), _edicion(gon_a, "GON-02", 2), codigo=422)
    assert r["detail"]["code"] == "repetido"
    sin = _edicion(gon_a, "GON-02", 1)
    sin.pop("edita")
    r = _editar(client, admin, f"c{gon_a}", prov, sin, codigo=422)
    assert r["detail"]["code"] == "sin_edita"
    r = client.post(f"/api/ventas/c{gon_a}/editar", headers=admin, json={"proveedor_id": prov, "ediciones": []})
    assert r.status_code == 422
    assert enviados == []


@RELOJ
def test_solo_administracion_y_la_base_no_cambia(client, admin, worker):
    tp._plano(client, admin)
    _venta, (gon_a, _b), _d = tf._tres_muebles(client, admin)
    r = client.post(f"/api/ventas/c{gon_a}/editar", headers=worker,
                    json={"proveedor_id": _proveedor_id(gon_a), "ediciones": [_edicion(gon_a, "GON-02", 1)]})
    assert r.status_code == 403
    assert _lease(gon_a)["valor"] == 130_000

    # `space_leases` no gana columnas y los modelos no cambian en este PR.
    from sqlalchemy import inspect

    from app.models.models import SpaceLease

    db = tp._bd()
    try:
        en_la_base = {c["name"] for c in inspect(db.get_bind()).get_columns("space_leases")}
    finally:
        db.close()
    assert en_la_base == {c.name for c in SpaceLease.__table__.columns}
    raiz = Path(__file__).resolve().parents[1]
    base = next((b for b in ("origin/main", "main") if subprocess.run(
        ["git", "rev-parse", "--verify", "--quiet", b], cwd=raiz, capture_output=True).returncode == 0), None)
    if base is not None:
        diff = subprocess.run(["git", "diff", "--stat", base, "--", "app/models/"], cwd=raiz,
                              capture_output=True, text=True)
        assert diff.returncode != 0 or diff.stdout.strip() == "", diff.stdout
