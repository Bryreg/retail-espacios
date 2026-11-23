"""Los topes del plan gratis, contra el abuso (2026-11-23): sedes, muebles por
sede, personas, correos por día y archivos. Valen SÓLO en plan gratis, se
cambian por variable (``0`` los apaga) y no recortan nada de lo que ya hay.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import io

import pytest

from plan_ayudas import fundar, plano


@pytest.fixture()
def duena(gratis):
    return fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")


def _activar():
    from app.services import plan as plan_srv

    plan_srv.activar_plan("mercadonuevo", origen="operadora", referencia_pago="TRF-1", actor="op@x.example")


def _mueble(sede, n):
    return {"id": f"f-{sede}-{n}", "code": f"PUN-{n:03d}", "sede": sede, "type": "punta", "label": "Punta",
            "cx": 2.0 * n, "cz": 3, "rotY": 0, "w": 1.6, "d": 1.0, "h": 1.8}


def _guardar(client, cabecera, sede, cuantos, base=None):
    return client.put(f"/api/layout/{sede}", headers=cabecera,
                      json={"fixtures": [_mueble(sede, i) for i in range(cuantos)], "base_updated_at": base})


def test_los_topes_de_fabrica_y_como_se_cambian(client, monkeypatch):
    from app.services import limites_del_gratis as limites

    assert limites.topes() == {
        "GRATIS_MAX_SEDES": 3, "GRATIS_MAX_MUEBLES_POR_SEDE": 400, "GRATIS_MAX_PERSONAS": 10,
        "GRATIS_MAX_CORREOS_POR_DIA": 20, "GRATIS_MAX_ARCHIVOS_MB": 100,
    }
    monkeypatch.setenv("GRATIS_MAX_SEDES", "7")
    monkeypatch.setenv("GRATIS_MAX_PERSONAS", "0")       # apagado
    monkeypatch.setenv("GRATIS_MAX_ARCHIVOS_MB", "mucho")  # mal escrito: vale el de fábrica, no «sin tope»
    assert (limites.tope("GRATIS_MAX_SEDES"), limites.tope("GRATIS_MAX_PERSONAS"),
            limites.tope("GRATIS_MAX_ARCHIVOS_MB")) == (7, 0, 100)


def test_sedes_la_de_ejemplo_no_cuenta_y_con_el_plan_activo_no_hay_tope(gratis, duena, monkeypatch):
    monkeypatch.setenv("GRATIS_MAX_SEDES", "2")
    assert _guardar(gratis, duena, "UNO", 2).status_code == 200
    assert _guardar(gratis, duena, "DOS", 2).status_code == 200
    r = _guardar(gratis, duena, "TRES", 2)
    assert r.status_code == 409 and "hasta 2 sedes" in r.json()["detail"] and "activa el plan" in r.json()["detail"]
    # Las que ya tiene se siguen guardando, y un plano vacío no es una sede.
    revision = gratis.get("/api/layout/UNO", headers=duena).json()["updated_at"]
    assert _guardar(gratis, duena, "UNO", 3, revision).status_code == 200
    _activar()
    assert _guardar(gratis, duena, "TRES", 2).status_code == 200


def test_muebles_por_sede_y_un_plano_que_ya_era_mas_grande_se_sigue_guardando(gratis, duena, monkeypatch):
    monkeypatch.setenv("GRATIS_MAX_MUEBLES_POR_SEDE", "5")
    assert _guardar(gratis, duena, "UNO", 5).status_code == 200
    revision = gratis.get("/api/layout/UNO", headers=duena).json()["updated_at"]
    r = _guardar(gratis, duena, "UNO", 6, revision)
    assert r.status_code == 409 and "hasta 5 muebles" in r.json()["detail"]
    # Quien bajó de pago a gratis con un plano más grande: lo guarda si no crece.
    monkeypatch.setenv("GRATIS_MAX_MUEBLES_POR_SEDE", "0")
    assert _guardar(gratis, duena, "UNO", 8, revision).status_code == 200
    monkeypatch.setenv("GRATIS_MAX_MUEBLES_POR_SEDE", "5")
    revision = gratis.get("/api/layout/UNO", headers=duena).json()["updated_at"]
    assert _guardar(gratis, duena, "UNO", 8, revision).status_code == 200
    revision = gratis.get("/api/layout/UNO", headers=duena).json()["updated_at"]
    assert _guardar(gratis, duena, "UNO", 9, revision).status_code == 409


def test_personas_y_correos_por_dia(gratis, duena, monkeypatch):
    from app.routers import usuarios

    monkeypatch.setattr(usuarios, "enviar_ya_y_anotar", lambda *a, **k: True)
    monkeypatch.setenv("GRATIS_MAX_PERSONAS", "3")   # la dueña + dos invitaciones

    def invitar(correo):
        return gratis.post("/api/usuarios/invitar", headers=duena, json={"email": correo, "rol": "worker"})

    assert invitar("uno@mercado.example").status_code == 200
    assert invitar("dos@mercado.example").status_code == 200
    r = invitar("tres@mercado.example")
    assert r.status_code == 409 and "hasta 3 personas" in r.json()["detail"]
    # Reinvitar a la misma persona reemplaza su invitación: no suma.
    assert invitar("dos@mercado.example").status_code == 200

    # Los correos del día: ya salieron tres.
    monkeypatch.setenv("GRATIS_MAX_PERSONAS", "0")
    monkeypatch.setenv("GRATIS_MAX_CORREOS_POR_DIA", "4")
    assert invitar("cuatro@mercado.example").status_code == 200
    r = invitar("cinco@mercado.example")
    assert r.status_code == 409 and "hasta 4 correos por día" in r.json()["detail"]
    # …y la invitación que no salió no quedó escrita.
    equipo = gratis.get("/api/usuarios", headers=duena).json()
    assert "cinco@mercado.example" not in str(equipo)
    _activar()
    assert invitar("cinco@mercado.example").status_code == 200


def test_el_correo_de_prueba_tambien_cuenta(gratis, duena, monkeypatch):
    from app.routers import notifications

    monkeypatch.setattr(notifications, "correo_configurado", lambda: True)
    monkeypatch.setattr(notifications, "enviar_con_diagnostico", lambda *a, **k: (True, "", 0.1))
    monkeypatch.setenv("GRATIS_MAX_CORREOS_POR_DIA", "3")
    gratis.put("/api/notifications/contacts", headers=duena,
               json={"gerente": ["a@mercado.example", "b@mercado.example"], "by_sede": {}})
    assert gratis.post("/api/notifications/test", headers=duena).json()["ok"] is True   # 2 de 3
    assert gratis.post("/api/notifications/test", headers=duena).status_code == 409    # serían 4


def test_archivos_con_el_cupo_lleno_no_entra_otro(gratis, duena, monkeypatch):
    """La sede de ejemplo ya trae archivos (fotos y planometrías chicas)."""
    plano(gratis, duena)
    espacio = gratis.post("/api/spaces/find-or-create", headers=duena,
                          json={"code": "NAVE-PUN-01", "name": "Punta", "zone": "punta", "sede": "NAVE", "area_m2": 1.6}).json()

    def subir():
        return gratis.post(f"/api/spaces/{espacio['id']}/files", headers=duena,
                           files={"file": ("nota.pdf", io.BytesIO(b"%PDF-1.4 " + b"x" * 2048), "application/pdf")})

    assert subir().status_code == 201
    from app.clientes import buscar, sesion_de
    from app.services import limites_del_gratis as limites

    db = sesion_de(buscar("mercadonuevo"))
    try:
        assert limites.bytes_guardados(db) > 2048
    finally:
        db.close()
    monkeypatch.setattr(limites, "bytes_guardados", lambda db: 100 * 1024 * 1024)
    r = subir()
    assert r.status_code == 409 and "100 MB" in r.json()["detail"]
    _activar()
    assert subir().status_code == 201


def test_galerias_no_pasa_por_ningun_tope(gratis, admin, monkeypatch):
    from app.routers import usuarios

    monkeypatch.setattr(usuarios, "enviar_ya_y_anotar", lambda *a, **k: True)
    for nombre in ("GRATIS_MAX_SEDES", "GRATIS_MAX_MUEBLES_POR_SEDE", "GRATIS_MAX_PERSONAS", "GRATIS_MAX_CORREOS_POR_DIA"):
        monkeypatch.setenv(nombre, "1")
    for sede in ("UNO", "DOS", "TRES"):
        assert _guardar(gratis, admin, sede, 3).status_code == 200
    for correo in ("a@galerias.example", "b@galerias.example"):
        assert gratis.post("/api/usuarios/invitar", headers=admin, json={"email": correo, "rol": "worker"}).status_code == 200
