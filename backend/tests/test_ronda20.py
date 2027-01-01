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
