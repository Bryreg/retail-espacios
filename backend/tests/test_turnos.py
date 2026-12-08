"""Turnos por supermercado (prueba de carga, 2026-12-07).

Uno saturado no puede dejar sin respuesta a los demás: cada supermercado tiene
su cupo de pedidos a la vez; el que no consigue turno a tiempo recibe 503 con
``Retry-After`` y un texto para la persona; ``/api/health`` no hace fila; un
token sin firma válida no ocupa el turno de nadie.
"""
from __future__ import annotations

import asyncio
import contextlib

import httpx
import jwt
import pytest

from app.services import turnos as T


@pytest.fixture
def anyio_backend():
    return "asyncio"


def _token(cliente: str | None, secreto: str | None = None) -> str:
    # El secreto de ahora: otras pruebas lo cambian y recargan ``app.auth``.
    from app.auth import JWT_ALGORITHM, JWT_SECRET

    datos = {"sub": "1"}
    if cliente is not None:
        datos["cliente"] = cliente
    return jwt.encode(datos, secreto or JWT_SECRET, algorithm=JWT_ALGORITHM)


class _App:
    """App mínima: cada pedido espera a que la prueba lo suelte."""

    def __init__(self):
        self.adentro = 0
        self.maximo = 0
        self.soltar = asyncio.Event()

    async def __call__(self, scope, receive, send):
        self.adentro += 1
        self.maximo = max(self.maximo, self.adentro)
        try:
            if scope["path"] == "/api/lento":
                await self.soltar.wait()
        finally:
            self.adentro -= 1
        await send({"type": "http.response.start", "status": 200, "headers": []})
        await send({"type": "http.response.body", "body": b"ok"})


@contextlib.asynccontextmanager
async def _cliente(mw, app: _App):
    """Cliente de prueba que, pase lo que pase, suelta los pedidos al salir:
    una prueba que falla no deja la corrida colgada."""
    try:
        async with httpx.AsyncClient(transport=httpx.ASGITransport(app=mw), base_url="http://x", timeout=10) as c:
            try:
                yield c
            finally:
                app.soltar.set()
    finally:
        app.soltar.set()


def _h(cliente):
    return {"Authorization": f"Bearer {_token(cliente)}"}


def test_llave_del_pedido():
    def scope(headers=(), qs=b""):
        return {"headers": list(headers), "query_string": qs}

    assert T.llave_del_pedido(scope()) == T.ANONIMOS
    assert T.llave_del_pedido(scope([(b"authorization", f"Bearer {_token('Alfa')}".encode())])) == "alfa"
    assert T.llave_del_pedido(scope(qs=f"token={_token('beta')}".encode())) == "beta"
    assert T.llave_del_pedido(scope([(b"authorization", f"Bearer {_token(None)}".encode())])) == T.SIN_CLIENTE
    # Firmado con otra clave: no es nuestro, va a los anónimos.
    falso = _token("alfa", secreto="otra-clave-que-no-es-la-nuestra-0123456789")
    assert T.llave_del_pedido(scope([(b"authorization", f"Bearer {falso}".encode())])) == T.ANONIMOS
    assert T.llave_del_pedido(scope([(b"authorization", b"Bearer basura")])) == T.ANONIMOS


@pytest.mark.anyio
async def test_respeta_el_cupo_y_contesta_503_al_que_no_le_toca():
    app = _App()
    mw = T.TurnosPorCliente(app, cupo=2, espera_maxima_s=0.3)
    async with _cliente(mw, app) as c:
        pedidos = [asyncio.create_task(c.get("/api/lento", headers=_h("alfa"))) for _ in range(2)]
        await asyncio.sleep(0.05)
        r = await c.get("/api/lento", headers=_h("alfa"))
        assert r.status_code == 503
        assert r.json()["detail"] == T.TEXTO_OCUPADO
        assert r.headers["retry-after"] == str(T.REINTENTAR_EN_S)
        assert r.headers["cache-control"] == "no-store"
        app.soltar.set()
        assert [p.status_code for p in await asyncio.gather(*pedidos)] == [200, 200]
    assert app.maximo == 2


@pytest.mark.anyio
async def test_el_que_espera_entra_cuando_se_libera_un_turno():
    app = _App()
    mw = T.TurnosPorCliente(app, cupo=1, espera_maxima_s=2)
    async with _cliente(mw, app) as c:
        primero = asyncio.create_task(c.get("/api/lento", headers=_h("alfa")))
        await asyncio.sleep(0.05)
        segundo = asyncio.create_task(c.get("/api/lento", headers=_h("alfa")))
        await asyncio.sleep(0.05)
        assert app.adentro == 1
        app.soltar.set()
        assert (await primero).status_code == 200
        assert (await segundo).status_code == 200
    assert app.maximo == 1


@pytest.mark.anyio
async def test_un_supermercado_lleno_no_frena_a_otro_ni_a_health():
    app = _App()
    mw = T.TurnosPorCliente(app, cupo=1, espera_maxima_s=5)
    async with _cliente(mw, app) as c:
        ocupa = asyncio.create_task(c.get("/api/lento", headers=_h("alfa")))
        await asyncio.sleep(0.05)
        # Beta tiene su propio turno: entra enseguida.
        r = await asyncio.wait_for(c.get("/api/rapido", headers=_h("beta")), 1)
        assert r.status_code == 200
        # /api/health no hace fila aunque alfa esté lleno.
        r = await asyncio.wait_for(c.get("/api/health/listo", headers=_h("alfa")), 1)
        assert r.status_code == 200
        # Lo que no es /api/ (la página) tampoco.
        r = await asyncio.wait_for(c.get("/", headers=_h("alfa")), 1)
        assert r.status_code == 200
        app.soltar.set()
        assert (await ocupa).status_code == 200


@pytest.mark.anyio
async def test_un_token_falso_no_ocupa_el_turno_de_otro():
    app = _App()
    mw = T.TurnosPorCliente(app, cupo=1, cupo_anonimos=1, espera_maxima_s=0.2)
    falso = {"Authorization": f"Bearer {_token('alfa', secreto='otra-clave-que-no-es-la-nuestra-0123456789')}"}
    async with _cliente(mw, app) as c:
        ocupa = asyncio.create_task(c.get("/api/lento", headers=falso))
        await asyncio.sleep(0.05)
        # El falso cayó en anónimos: alfa de verdad sigue entrando.
        r = await asyncio.wait_for(c.get("/api/rapido", headers=_h("alfa")), 1)
        assert r.status_code == 200
        app.soltar.set()
        await ocupa


@pytest.mark.anyio
async def test_fila_llena_es_503_sin_esperar():
    app = _App()
    mw = T.TurnosPorCliente(app, cupo=1, espera_maxima_s=5, fila_maxima=1)
    async with _cliente(mw, app) as c:
        ocupa = asyncio.create_task(c.get("/api/lento", headers=_h("alfa")))
        await asyncio.sleep(0.05)
        espera = asyncio.create_task(c.get("/api/lento", headers=_h("alfa")))
        await asyncio.sleep(0.05)
        r = await asyncio.wait_for(c.get("/api/lento", headers=_h("alfa")), 1)
        assert r.status_code == 503
        app.soltar.set()
        assert (await ocupa).status_code == 200
        assert (await espera).status_code == 200


def test_el_503_de_la_app_sale_con_las_cabeceras_de_seguridad(monkeypatch, client):
    """Registrado en la app de verdad: el 503 pasa por las cabeceras de seguridad."""
    # El conftest recarga ``app.*`` por prueba: la clase de este módulo no es
    # la que registró la app de ahora.
    from app.main import app
    from app.services import turnos

    mw = next(m for m in app.user_middleware if m.cls is turnos.TurnosPorCliente)
    monkeypatch.setitem(mw.kwargs, "fila_maxima", 0)
    app.middleware_stack = None  # que se arme de nuevo con la fila en cero
    try:
        r = client.get("/api/auth/estado-cuenta")
        assert r.status_code == 503
        assert r.json()["detail"] == T.TEXTO_OCUPADO
        assert r.headers.get("x-content-type-options") == "nosniff"
        assert client.get("/api/health").status_code == 200
    finally:
        monkeypatch.undo()
        app.middleware_stack = None
