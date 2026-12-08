"""Turnos por supermercado: que uno saturado no frene a los demás (2026-12-07).

Lo encontró la prueba de carga (k6, contra una copia local): con muchos pedidos
a la vez de UN supermercado, las cinco conexiones de su base se llenaban y cada
pedido de más esperaba hasta 30 s por una, OCUPANDO uno de los 40 hilos del
servidor mientras tanto. Con 40 esperando, el servidor entero dejaba de
contestar —a todos los supermercados, y hasta ``/api/health``— y seguía así unos
12 minutos después de la carga, atendiendo pedidos que nadie esperaba ya.

Ahora cada supermercado tiene su turno: como mucho ``CUPO`` pedidos suyos a la
vez (las mismas conexiones que tiene su base: ``POOL_POR_CLIENTE`` +
``DESBORDE_POR_CLIENTE``). Los demás esperan acá, sin hilo y sin conexión, hasta
``ESPERA_MAXIMA_S``; si no les toca, ``503`` con ``Retry-After`` y un texto para
la persona. La fila tiene tope (``FILA_MAXIMA``): más allá, 503 enseguida.

De quién es el pedido sale del token, con la firma verificada (sin firma no hay
supermercado: un token inventado no puede ocupar el turno de otro). Sin token o
con uno que no es nuestro, el turno de los anónimos; el operador de la consola,
el suyo. ``/api/health`` no hace fila: tiene que contestar aunque todo lo demás
esté lleno.

Middleware ASGI puro (no ``BaseHTTPMiddleware``): no lee el cuerpo ni toca la
respuesta, sólo decide cuándo pasa el pedido.
"""
from __future__ import annotations

import asyncio
import json
import logging
from typing import Optional
from urllib.parse import parse_qs

log = logging.getLogger("recabra.turnos")

#: Pedidos a la vez por supermercado: las conexiones de su base.
CUPO = 5
#: Los pedidos sin supermercado (ingreso, alta, sitio público) van contra el
#: registro, que tiene más conexiones.
CUPO_ANONIMOS = 10
#: Cuánto espera un pedido su turno antes del 503.
ESPERA_MAXIMA_S = 8.0
#: Cuántos pueden esperar a la vez por supermercado; más, 503 sin esperar.
FILA_MAXIMA = 60
#: Lo que se le dice a la persona (la pantalla muestra el ``detail``).
TEXTO_OCUPADO = "Hay muchos pedidos a la vez en este momento. Intenta de nuevo en unos segundos."
REINTENTAR_EN_S = 5

ANONIMOS = "_anonimos_"
SIN_CLIENTE = "_sin_cliente_"


def _token(scope) -> Optional[str]:
    for nombre, valor in scope.get("headers") or []:
        if nombre == b"authorization":
            texto = valor.decode("latin-1")
            if texto.lower().startswith("bearer "):
                return texto[7:].strip() or None
    consulta = parse_qs((scope.get("query_string") or b"").decode("latin-1"))
    return (consulta.get("token") or [""])[0].strip() or None


def llave_del_pedido(scope) -> str:
    """De quién es el turno: el supermercado del token firmado, o uno de los
    dos turnos fijos. Nunca un texto que el pedido elija sin firmar."""
    import jwt

    from app.auth import JWT_ALGORITHM, JWT_SECRET

    raw = _token(scope)
    if not raw:
        return ANONIMOS
    try:
        payload = jwt.decode(raw, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.PyJWTError:
        return ANONIMOS
    cliente = payload.get("cliente")
    if isinstance(cliente, str) and cliente.strip():
        return cliente.strip().lower()[:64]
    return SIN_CLIENTE


class _Turno:
    __slots__ = ("libres", "esperando")

    def __init__(self, cupo: int):
        self.libres = asyncio.Semaphore(cupo)
        self.esperando = 0


class TurnosPorCliente:
    def __init__(self, app, cupo: int = CUPO, cupo_anonimos: int = CUPO_ANONIMOS,
                 espera_maxima_s: float = ESPERA_MAXIMA_S, fila_maxima: int = FILA_MAXIMA):
        self.app = app
        self.cupo = cupo
        self.cupo_anonimos = cupo_anonimos
        self.espera_maxima_s = espera_maxima_s
        self.fila_maxima = fila_maxima
        self.turnos: dict[str, _Turno] = {}
        self._bucle = None

    def _turno(self, llave: str) -> _Turno:
        # Un semáforo de asyncio queda atado al bucle donde esperó por primera
        # vez. En producción hay uno solo; las pruebas abren uno por cliente de
        # prueba, y ahí se empieza de cero.
        bucle = asyncio.get_running_loop()
        if bucle is not self._bucle:
            self._bucle, self.turnos = bucle, {}
        turno = self.turnos.get(llave)
        if turno is None:
            turno = self.turnos[llave] = _Turno(self.cupo_anonimos if llave == ANONIMOS else self.cupo)
        return turno

    async def _ocupado(self, send) -> None:
        cuerpo = json.dumps({"detail": TEXTO_OCUPADO}, ensure_ascii=False).encode()
        await send({
            "type": "http.response.start", "status": 503,
            "headers": [(b"content-type", b"application/json"), (b"content-length", str(len(cuerpo)).encode()),
                        (b"retry-after", str(REINTENTAR_EN_S).encode()), (b"cache-control", b"no-store")],
        })
        await send({"type": "http.response.body", "body": cuerpo})

    async def __call__(self, scope, receive, send):
        camino = scope.get("path") or ""
        if scope.get("type") != "http" or not camino.startswith("/api/") or camino.startswith("/api/health"):
            await self.app(scope, receive, send)
            return

        llave = llave_del_pedido(scope)
        turno = self._turno(llave)
        if turno.esperando >= self.fila_maxima:
            log.warning("Turno lleno: %s (fila de %d)", llave, turno.esperando)
            await self._ocupado(send)
            return
        turno.esperando += 1
        try:
            await asyncio.wait_for(turno.libres.acquire(), timeout=self.espera_maxima_s)
        except asyncio.TimeoutError:
            log.warning("Sin turno a tiempo: %s", llave)
            await self._ocupado(send)
            return
        finally:
            turno.esperando -= 1
        try:
            await self.app(scope, receive, send)
        finally:
            turno.libres.release()
