"""El detalle de la bitácora como lo lee una persona (2026-11-22).

El Inicio («Actividad reciente») mostraba las líneas crudas:
«CENTRO-PUN-07 · Galletas Sol · 2026-11-22→2027-02-21», «… · contrato 25»,
«CENTRO-GON-01-B-PC1 · coincide», «3 general(es)». El servidor arma al leer un
``texto`` aparte con el código corto, las fechas cortas, sin números internos y
con plurales; ``detalle`` queda como se anotó.
"""
from datetime import date

from app.services.bitacora_legible import Codigos, rango_legible, texto_legible


class _Plano:
    """Un plano de mentira: GON-01 es una góndola doble, PUN-03 una punta."""

    def __init__(self):
        self._m = {"CENTRO": [{"code": "GON-01", "type": "gondola", "gondolaType": "double"},
                              {"code": "PUN-03", "type": "endcap"}, {"code": "PUN-07", "type": "endcap"}]}

    def sedes(self):
        return list(self._m)

    def de_sede(self, sede):
        return self._m.get(sede, [])


C = Codigos(_Plano())


def test_los_rangos_llevan_el_anio_en_las_dos_puntas_si_cruzan():
    assert rango_legible(date(2026, 11, 22), date(2027, 2, 21)) == "22 nov 2026 – 21 feb 2027"
    assert rango_legible(date(2026, 11, 22), date(2026, 12, 21)) == "22 nov – 21 dic 2026"
    assert rango_legible(date(2026, 9, 1), date(2026, 9, 30)) == "1 – 30 sep 2026"


def test_el_contrato_creado_se_lee():
    assert texto_legible("CENTRO-PUN-07 · Galletas Sol · 2026-11-22→2027-02-21", C) == \
        "PUN-07 · Galletas Sol · 22 nov 2026 – 21 feb 2027"


def test_el_codigo_corto_como_en_indicadores():
    assert texto_legible("CENTRO-GON-01-B-PC1 · coincide", C) == "GON-01·B·PC1 · coincide"
    # La cara A sólo se nombra si el mueble tiene dos.
    assert texto_legible("CENTRO-GON-01-PC1 · coincide", C) == "GON-01·A·PC1 · coincide"
    assert texto_legible("CENTRO-PUN-03-EN2 · Bebidas del Valle", C) == "PUN-03·EN2 · Bebidas del Valle"
    # Un mueble que ya no está en el plano: sin la sede, igual.
    assert texto_legible("CENTRO-NEV-09-PU2 · x", C) == "NEV-09·PU2 · x"


def test_sin_numeros_internos_y_con_la_fecha_corta():
    assert texto_legible("CENTRO-PUN-09 · Lácteos Andinos · contrato 25", C) == "PUN-09 · Lácteos Andinos"
    assert texto_legible("CENTRO-PUN-09 · Lácteos Andinos · 2026-12-01→2027-02-28 · caduca 2026-11-22", C) == \
        "PUN-09 · Lácteos Andinos · 1 dic 2026 – 28 feb 2027 · caduca 22 nov 2026"
    assert texto_legible("2026-09-01→2026-09-30 · $ 100.000", C) == "1 – 30 sep 2026 · $ 100.000"


def test_plurales_de_verdad():
    assert texto_legible("3 general(es) · 0 por sede", C) == "3 generales · 0 por sede"
    assert texto_legible("1 sede(s)", C) == "1 sede"
    assert texto_legible("16 mueble(s)", C) == "16 muebles"
    assert texto_legible("2 contrato(s) vigente(s)", C) == "2 contratos vigentes"
    assert texto_legible("1 pieza(s)", C) == "1 pieza"


def test_el_correo_de_quien_lo_hizo_no_se_toca():
    assert texto_legible("CENTRO-PUN-07 · Sol · luis@centro-pun.example", C) == "PUN-07 · Sol · luis@centro-pun.example"
    assert texto_legible(None, C) is None


def test_la_api_manda_el_texto_y_deja_el_detalle(client, admin):
    r = client.post("/api/spaces/find-or-create", headers=admin,
                    json={"code": "NAVE-PUN-01", "name": "Punta", "zone": "punta", "sede": "NAVE", "area_m2": 1.0})
    assert r.status_code == 200, r.text
    sid = r.json()["id"]
    r = client.post("/api/suppliers/find-or-create", json={"name": "Alpina"}, headers=admin)
    prov = r.json()["id"]
    r = client.post(f"/api/spaces/{sid}/leases", headers=admin, json={
        "supplier_id": prov, "marca": "Yogurt", "start_date": "2026-11-22", "end_date": "2027-02-21",
        "monthly_rent": 1_800_000})
    assert r.status_code == 201, r.text
    linea = next(l for l in client.get("/api/bitacora/", headers=admin, params={"accion": "contrato.alta"}).json())
    assert "2026-11-22" in linea["detalle"], "el detalle anotado cambió"
    assert "NAVE-PUN-01" in linea["detalle"]
    assert "2026-11-22" not in linea["texto"] and "NAVE-" not in linea["texto"], linea["texto"]
    assert "22 nov 2026 – 21 feb 2027" in linea["texto"]
