"""Las páginas de Planogramas del rediseño (MAPA §4) y la app de quien monta
(§7): lo que el servidor les da. «Sugerir el reparto según ventas» de UNA cara
(§4.2): sólo lee, mide en pesos, unidades o mitad y mitad, mira el borrador si
lo hay, y es de administración. La base no cambia.

Todo ``import app.*`` va ADENTRO de las funciones.
"""
from datetime import timedelta

from tests import test_panel_de_planogramas as tpp
from tests import test_participaciones as tp

URL = "/api/planogramas/panel/sugerencias/cara"


def _ventas(filas):
    from app.fechas import hoy
    from app.models.integracion import VentaDelErp

    db = tp._bd()
    try:
        for i in range(1, 92):  # las 13 semanas: con menos, cada producto es «nuevo» (ronda 20, 5 A)
            dia = hoy() - timedelta(days=i)
            for producto, valor, unidades in filas:
                db.add(VentaDelErp(sede="NAVE", fecha=dia, nit_proveedor="1", nit_normalizado="1", id_producto=producto,
                                   valor_cop=valor, unidades=unidades))
        db.commit()
    finally:
        db.close()


def _cara(client, admin):
    from app.fechas import hoy

    tpp._plano(client, admin)
    jugo = tpp._destino(client, admin, "Jugo de naranja 1 L (ejemplo)", codigo="J-1")
    agua = tpp._destino(client, admin, "Agua sin gas 600 ml (ejemplo)", codigo="A-600")
    mano = tpp._destino(client, admin, "Marca propia (ejemplo)")
    tpp._publicar(client, admin, "f-INT-01", [
        {"destino_id": jugo, "pb": 4000, "vertices": tpp._rect(0, 0.4)},
        {"destino_id": agua, "pb": 4000, "vertices": tpp._rect(0.4, 0.8)},
        {"destino_id": mano, "pb": 2000, "vertices": tpp._rect(0.8, 1.0)}], rige=hoy().isoformat())
    return jugo, agua, mano


def test_sugerir_el_reparto_de_una_cara(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp

    jugo, agua, mano = _cara(client, admin)
    q = {"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: False)
    r = client.get(URL, headers=admin, params=q).json()
    assert r["erp_conectado"] is False and r["reparto"] is None and r["semanas"] == 13
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    assert client.get(URL, headers=admin, params=q).json()["reparto"] is None  # sin ventas

    # En pesos: 1 a 3. En unidades: 3 a 1. Mitad y mitad: lo mismo.
    _ventas([("J-1", 1000, 30), ("A-600", 3000, 10)])
    por = lambda r: {p["destino_id"]: p for p in r["reparto"]["productos"]}  # noqa: E731
    r = client.get(URL, headers=admin, params={**q, "medir": "pesos"}).json()
    assert r["de"] == "vigente" and r["reparto"]["medido"] == "pesos"
    p = por(r)
    assert (p[jugo]["sugerido_pb"], p[agua]["sugerido_pb"], p[mano]["sugerido_pb"]) == (2000, 6000, 2000)
    assert (p[jugo]["ventas_pb"], p[agua]["ventas_pb"], p[mano]["ventas_pb"]) == (2500, 7500, None)
    assert p[mano]["con_erp"] is False
    p = por(client.get(URL, headers=admin, params={**q, "medir": "unidades"}).json())
    assert (p[jugo]["sugerido_pb"], p[agua]["sugerido_pb"]) == (6000, 2000)
    r = client.get(URL, headers=admin, params=q).json()
    assert r["reparto"]["medido"] == "mezcla" and r["reparto"]["dias_con_datos"] == 91
    p = por(r)
    assert (p[jugo]["sugerido_pb"], p[agua]["sugerido_pb"]) == (4000, 4000)
    assert sum(x["sugerido_pb"] for x in r["reparto"]["productos"]) == 10000

    # Sólo lee: el planograma sigue igual.
    cara = client.get("/api/planogramas/cara", headers=admin, params=q).json()
    assert sorted(p["pb"] for p in cara["planograma"]["vigente"]["piezas"]) == [2000, 4000, 4000]
    assert cara["planograma"]["borrador"] is None


def test_sin_las_unidades_mide_en_pesos_y_mira_el_borrador(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp

    jugo, agua, mano = _cara(client, admin)
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    _ventas([("J-1", 1000, None), ("A-600", 3000, None)])
    q = {"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}
    r = client.get(URL, headers=admin, params={**q, "medir": "unidades"}).json()
    assert r["reparto"]["medido"] == "pesos" and r["reparto"]["con_unidades"] is False

    # Con un borrador, la sugerencia es sobre el borrador.
    cara = client.get("/api/planogramas/cara", headers=admin, params=q).json()
    borr = client.put("/api/planogramas/borrador", headers=admin, json={
        **q, "version": cara["planograma"]["version"], "piezas": [
            {"destino_id": jugo, "pb": 5000, "vertices": tpp._rect(0, 0.5)},
            {"destino_id": agua, "pb": 5000, "vertices": tpp._rect(0.5, 1.0)}]})
    assert borr.status_code == 200, borr.text
    r = client.get(URL, headers=admin, params=q).json()
    assert r["de"] == "borrador" and r["productos"] == 2
    p = {x["destino_id"]: x for x in r["reparto"]["productos"]}
    assert (p[jugo]["hoy_pb"], p[jugo]["sugerido_pb"], p[agua]["sugerido_pb"]) == (5000, 2500, 7500)


def test_la_sugerencia_de_una_cara_es_de_administracion(client, admin, worker):
    _cara(client, admin)
    q = {"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A"}
    assert client.get(URL, headers=worker, params=q).status_code == 403
    assert client.get(URL, params=q).status_code == 401
