"""Pulido para producción, frente B (2026-11-22): los rechazos del plano en
castellano, sin «(s)» ni fechas ISO.

Todo ``import app.*`` va ADENTRO de las funciones.
"""
from datetime import date

import pytest

RELOJ = pytest.mark.reloj("2026-10-24T15:00:00+00:00")


def _mueble(code, cx):
    return {"id": f"f-{code}", "code": code, "sede": "NAVE", "type": "metro", "label": code, "cx": cx, "cz": 2,
            "rotY": 0, "w": 1, "d": 1, "h": 0.05, "color": "#818cf8"}


@RELOJ
def test_sacar_un_mueble_con_contrato_lo_dice_sin_plural_de_parentesis_ni_iso(client, admin):
    plano = [_mueble("MET-01", 2), _mueble("MET-02", 4)]
    r = client.put("/api/layout/NAVE", headers=admin, json={"fixtures": plano, "base_updated_at": None})
    assert r.status_code == 200, r.text
    r = client.post("/api/leases/bulk/confirmar", headers=admin, json={"sede": "NAVE", "filas": [{
        "fila": 1, "espacio": "MET-02", "sede": "NAVE", "proveedor": "Colombina", "valor": 500_000,
        "desde": date(2026, 10, 1).isoformat(), "hasta": date(2027, 2, 28).isoformat()}]})
    assert r.status_code == 200 and r.json()["creados"] == 1, r.text
    base = client.get("/api/layout/NAVE", headers=admin).json().get("updated_at")
    r = client.put("/api/layout/NAVE", headers=admin, json={"fixtures": plano[:1], "base_updated_at": base})
    assert r.status_code == 409, r.text
    d = r.json()["detail"]
    assert d["code"] == "contratos_vivos"
    assert d["message"] == "Este guardado sacaría de «NAVE» 1 espacio que tiene contrato vivo."
    assert "(s)" not in d["message"]
    assert "hasta el 28 feb 2027" in d["choques"][0], d["choques"]
    assert "2027-02-28" not in d["choques"][0]
