"""Ronda 20 del rediseño (1 ene 2027), lo que toca el servidor.

Decisión 1 B, «Eliminar y terminar el contrato»: antes de quitar un mueble (o de
dejar de venderlo) la pantalla pregunta `GET /layout/{sede}/al-quitar` qué
contratos vivos tiene. Son EXACTAMENTE los que frenaría el guardado con 409
`contratos_vivos`: la pantalla los termina con «Terminar contrato» (sus correos)
y recién después guarda el plano, que ya pasa. La regla del guardado no cambia.

Decisión 5 A, dos reglas fijas al sugerir el reparto: nadie baja de 1 frente
(el 5 % de la cara) y un producto con menos de 13 semanas de ventas se queda con
lo que tiene hoy.
"""
from datetime import timedelta

from app.fechas import hoy as hoy_en_colombia

HOY = hoy_en_colombia()
SEDE = "NORTE"

PUNTA = {
    "id": "f1", "code": "PUN-01", "sede": SEDE, "type": "punta",
    "label": "PUN-01", "cx": 3, "cz": 8, "rotY": 0,
    "w": 0.9, "d": 0.4, "h": 1.8, "color": "#6366f1",
}
OTRA = {**PUNTA, "id": "f2", "code": "PUN-02", "label": "PUN-02", "cx": 6}


def _guardar(client, headers, fixtures):
    return client.put(f"/api/layout/{SEDE}", headers=headers, json={"fixtures": fixtures, "base_updated_at": None})


def _vender(client, admin, code, proveedor="Snacks (ejemplo)"):
    r = client.post("/api/leases/bulk/confirmar", headers=admin, json={
        "sede": SEDE,
        "filas": [{"fila": 1, "espacio": code, "sede": SEDE, "proveedor": proveedor, "marca": "Snacks",
                   "valor": 200000, "desde": HOY.isoformat(), "hasta": (HOY + timedelta(days=90)).isoformat()}],
    })
    assert r.status_code == 200, r.text


def test_al_quitar_dice_los_contratos_que_frenaria_el_guardado(client, admin):
    assert _guardar(client, admin, [PUNTA, OTRA]).status_code == 200
    _vender(client, admin, "PUN-01")

    r = client.get(f"/api/layout/{SEDE}/al-quitar", headers=admin, params={"ids": "f1", "que": "eliminar"})
    assert r.status_code == 200, r.text
    datos = r.json()
    assert datos["reservas"] == []
    (c,) = datos["contratos"]
    assert c["espacio"] == "PUN-01" and c["proveedor"] == "Snacks (ejemplo)"
    assert c["hasta"] == (HOY + timedelta(days=90)).isoformat()
    assert c["avisos"]["termina"] == HOY.isoformat()
    # Sin plata: ni el valor ni el canon viajan.
    assert "200000" not in r.text and "200.000" not in r.text

    # La otra punta no tiene nada; dejar de vender la primera dice lo mismo.
    assert client.get(f"/api/layout/{SEDE}/al-quitar", headers=admin,
                      params={"ids": "f2", "que": "eliminar"}).json() == {"contratos": [], "reservas": []}
    assert len(client.get(f"/api/layout/{SEDE}/al-quitar", headers=admin,
                          params={"ids": "f1", "que": "no_vende"}).json()["contratos"]) == 1

    # El guardado sigue frenando (la regla no cambia)…
    r = _guardar(client, admin, [OTRA])
    assert r.status_code == 409 and r.json()["detail"]["code"] == "contratos_vivos"
    # …y después de «Terminar contrato», el mismo guardado pasa.
    assert client.delete(f"/api/spaces/{c['space_id']}/leases/{c['lease_id']}", headers=admin).status_code == 204
    assert _guardar(client, admin, [OTRA]).status_code == 200
    assert client.get(f"/api/layout/{SEDE}/al-quitar", headers=admin,
                      params={"ids": "f1", "que": "eliminar"}).json()["contratos"] == []


def test_al_quitar_es_solo_de_administracion(client, admin, worker):
    assert _guardar(client, admin, [PUNTA]).status_code == 200
    r = client.get(f"/api/layout/{SEDE}/al-quitar", headers=worker, params={"ids": "f1"})
    assert r.status_code == 403


# ─── Decisión 5 A: dos reglas fijas al sugerir el reparto ────────────────────

URL_SUGERIR = "/api/planogramas/panel/sugerencias/cara"


def _ventas_de(producto, dias, valor, unidades=None):
    from app.fechas import hoy
    from app.models.integracion import VentaDelErp
    from tests import test_participaciones as tp

    db = tp._bd()
    try:
        for i in range(1, dias + 1):
            db.add(VentaDelErp(sede="NAVE", fecha=hoy() - timedelta(days=i), nit_proveedor="1", nit_normalizado="1",
                               id_producto=producto, valor_cop=valor, unidades=unidades))
        db.commit()
    finally:
        db.close()


def _cara_de_tres(client, admin):
    from tests import test_panel_de_planogramas as tpp

    tpp._plano(client, admin)
    jugo = tpp._destino(client, admin, "Jugo de naranja 1 L (ejemplo)", codigo="J-1")
    agua = tpp._destino(client, admin, "Agua sin gas 600 ml (ejemplo)", codigo="A-600")
    te = tpp._destino(client, admin, "Té frío 500 ml (ejemplo)", codigo="T-5")
    tpp._publicar(client, admin, "f-INT-01", [
        {"destino_id": jugo, "pb": 4000, "vertices": tpp._rect(0, 0.4)},
        {"destino_id": agua, "pb": 4000, "vertices": tpp._rect(0.4, 0.8)},
        {"destino_id": te, "pb": 2000, "vertices": tpp._rect(0.8, 1.0)}], rige=HOY.isoformat())
    return jugo, agua, te


def test_con_menos_de_13_semanas_se_queda_con_lo_que_tiene(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp

    jugo, agua, te = _cara_de_tres(client, admin)
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    _ventas_de("J-1", 91, 1000)
    _ventas_de("A-600", 91, 3000)
    _ventas_de("T-5", 20, 50_000)  # vende mucho, pero hace 20 días: es nuevo
    r = client.get(URL_SUGERIR, headers=admin, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "medir": "pesos"}).json()
    p = {x["destino_id"]: x for x in r["reparto"]["productos"]}
    assert (p[te]["sugerido_pb"], p[te]["regla"]) == (2000, "nuevo")
    # El 80 % de los de siempre se reparte 1 a 3 entre ellos.
    assert (p[jugo]["sugerido_pb"], p[agua]["sugerido_pb"]) == (2000, 6000)
    assert sum(x["sugerido_pb"] for x in p.values()) == 10000


def test_nadie_baja_de_un_frente(client, admin, monkeypatch):
    import app.services.panel_de_planogramas as spp

    jugo, agua, te = _cara_de_tres(client, admin)
    monkeypatch.setattr(spp, "erp_conectado", lambda slug: True)
    _ventas_de("J-1", 91, 10)
    _ventas_de("A-600", 91, 9000)
    _ventas_de("T-5", 91, 990)
    r = client.get(URL_SUGERIR, headers=admin, params={"sede": "NAVE", "fixture_id": "f-INT-01", "cara": "A", "medir": "pesos"}).json()
    p = {x["destino_id"]: x for x in r["reparto"]["productos"]}
    # Al jugo le tocaría el 0,1 %: queda con 1 frente (el 5 %); lo cede el resto.
    assert (p[jugo]["sugerido_pb"], p[jugo]["regla"]) == (500, "minimo")
    assert p[agua]["sugerido_pb"] + p[te]["sugerido_pb"] == 9500
    assert all(x["sugerido_pb"] >= 500 for x in p.values())
