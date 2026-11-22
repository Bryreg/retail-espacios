"""Ninguna respuesta de un enlace se guarda en el caché del navegador.

Hallazgo bloqueante del 2026-11-22: ``GET /api/montaje/mi-espacio`` decía
``no-store`` sólo en la respuesta buena. El 410 de un contrato cancelado salía
de un ``HTTPException`` sin esa cabecera, Chrome lo guardaba para siempre (un
410 es «permanente»), y como la URL es la misma para todos los tokens, cada
enlace válido que se abría después en ese navegador decía «Este contrato se
canceló». Ahora lo pone el borde (``_sin_cache`` en ``app/main.py``), en toda
respuesta: éxito, 401, 404 y 410.
"""
from tests import test_montaje_enlace as tm


def _sin_cache(r):
    cc = r.headers.get("cache-control", "")
    assert "no-store" in cc, (r.status_code, cc)
    vary = [v.strip().lower() for v in r.headers.get("vary", "").split(",")]
    assert "authorization" in vary, (r.status_code, r.headers.get("vary"))


def test_mi_espacio_no_se_guarda_ni_bien_ni_con_error(client, admin):
    space_id, _alpina, colanta = tm._relevo(client, admin)
    valido = tm._enlace_de(colanta)
    r = client.get("/api/montaje/mi-espacio", headers=tm._cab(valido))
    assert r.status_code == 200, r.text
    _sin_cache(r)

    # 404: el token de un espacio que no existe.
    r = client.get("/api/montaje/mi-espacio", headers=tm._cab(tm._mount_token("NAVE-XXX-99")))
    assert r.status_code in (200, 404), r.text
    _sin_cache(r)

    # 401: sin token y con uno roto.
    for cab in ({}, {"Authorization": "Bearer no-es-un-token"}):
        r = client.get("/api/montaje/mi-espacio", headers=cab)
        assert r.status_code == 401, r.text
        _sin_cache(r)

    # 410: el contrato del enlace se canceló. Es el que se quedaba pegado.
    assert client.delete(f"/api/spaces/{space_id}/leases/{colanta}", headers=admin).status_code == 204
    for r in (
        client.get("/api/montaje/mi-espacio", headers=tm._cab(valido)),
        client.get("/api/montaje/planometria", headers=tm._cab(valido)),
    ):
        assert r.status_code == 410, r.text
        _sin_cache(r)


def test_la_planometria_sin_archivo_tampoco_se_guarda(client, admin):
    tm._armado(client, admin)
    r = client.get("/api/montaje/planometria", headers=tm._cab(tm._mount_token()))
    assert r.status_code == 404, r.text
    _sin_cache(r)


def test_la_guia_por_enlace_no_se_guarda(client, admin):
    from app.auth import create_guia_token

    for cab in ({}, {"Authorization": f"Bearer {create_guia_token(999_999)}"}):
        r = client.get("/api/guia", headers=cab)
        assert r.status_code in (401, 404), r.text
        _sin_cache(r)


def test_un_error_de_cualquier_ruta_de_la_api_no_se_guarda(client, admin):
    r = client.get("/api/spaces/999999", headers=admin)
    assert r.status_code == 404, r.text
    _sin_cache(r)
    r = client.get("/api/spaces/comercial", headers=admin)
    assert r.status_code == 200, r.text
    vary = [v.strip().lower() for v in r.headers.get("vary", "").split(",")]
    assert "authorization" in vary
