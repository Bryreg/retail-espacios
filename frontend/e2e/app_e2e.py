"""El backend de los recorridos E2E que necesitan CUENTAS (plan gratis).

Los recorridos no tienen Firebase: la copia de siempre entra con la clave de la
instalación (`LOGIN_LEGADO=1`), que sólo abre el supermercado de la base
principal y no tiene dueño. El plan gratis es de un supermercado que se FUNDA
por el alta, con su dueño, su gente y la operadora de la plataforma: hace falta
`POST /api/clientes/alta` y `POST /api/auth/oauth`, que piden un ID token de
Firebase.

Esto es la app DE VERDAD (`app.main:app`, sin tocar) con el verificador de
identidad reemplazado por uno de prueba, igual que hacen las pruebas del
backend (`tests/test_alta.py`: `dependency_overrides[get_verificador]`). El
token de mentira dice quién es: ``e2e:<uid>:<correo>``.

**No es código del producto**: vive en `frontend/e2e/`, que no entra a la imagen
de Docker (lleva `backend/` y `frontend/dist`), y lo lanza sólo
`e2e/servidor.mjs` con `E2E_ALTAS=1`, contra una base descartable. El servidor
de los demás recorridos sigue siendo `app.main:app`, sin esto.
"""
from types import SimpleNamespace

from app.main import app
from app.services.firebase_tokens import get_verificador


class VerificadorDeLosRecorridos:
    """``e2e:<uid>:<correo>`` → una cuenta de Google con el correo verificado."""

    def verificar(self, id_token):
        partes = (id_token or "").split(":")
        if len(partes) != 3 or partes[0] != "e2e" or not partes[1] or "@" not in partes[2]:
            return None
        return SimpleNamespace(uid=partes[1], email=partes[2], email_verificado=True,
                               proveedor="google.com", nombre=None, segundo_factor=None)


app.dependency_overrides[get_verificador] = lambda: VerificadorDeLosRecorridos()


# ─── El cobro por sede (2026-11-27), sólo en el sexto servidor ───────────────
#
# Con `E2E_SEDES=1` (lo pone `servidor.mjs`): una ruta de PRUEBA, que no existe
# en el producto, para que un supermercado del recorrido figure como que entró
# a la regla el mes pasado (así «Contar ahora» arma la cuenta propuesta de este
# mes sin esperar un mes de verdad). Y, con `E2E_HOY_COBRO=AAAA-MM-DD` (sólo
# para las capturas), el día del cobro por sede.
import os as _os

if _os.getenv("E2E_SEDES") == "1":
    from datetime import date as _date

    from fastapi import HTTPException as _HTTPException

    from app.services import cobro_por_sede as _cps

    if _os.getenv("E2E_HOY_COBRO"):
        _dia = _date.fromisoformat(_os.environ["E2E_HOY_COBRO"])
        _cps.hoy = lambda: _dia

    @app.post("/api/e2e/cobro-por-sede/{slug}/mes-anterior")
    def _entro_el_mes_pasado(slug: str):
        from app.clientes import sesion_registro
        from app.models.sedes_del_plan import ReglaDeCobroPorSede, SedeDelPlan

        reg = sesion_registro()
        try:
            fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
            if fila is None:
                raise _HTTPException(status_code=404, detail="sin regla")
            antes = _cps.periodo_anterior(_cps.periodo_de(_cps.hoy()))
            fila.primer_periodo = antes
            # Lo que estaba en el plan este mes pasa a ser del mes pasado: la
            # cuenta de este mes lo vuelve a contar.
            reg.query(SedeDelPlan).filter(SedeDelPlan.cliente_slug == slug).update(
                {SedeDelPlan.periodo: antes}, synchronize_session=False)
            reg.commit()
        finally:
            reg.close()
        return {"primer_periodo": antes}


# ─── El conector Siesa (2026-11-30), sólo en el séptimo servidor ─────────────
#
# Con `E2E_SIESA=1` (lo pone `servidor.mjs`): un Siesa Hub SIMULADO
# (`backend/tests/siesa_simulado.py`, el mismo de las pruebas del backend)
# servido por HTTP en `E2E_PUERTO_SIESA_SIMULADO`, con los datos FICTICIOS de
# «La Ceiba». `SIESA_URL_PRUEBAS` apunta ahí: nunca se llama a Siesa de verdad.
# Y una ruta de PRUEBA, que no existe en el producto, para que un recorrido (o
# las capturas) haga fallar una consulta del simulado.
if _os.getenv("E2E_SIESA") == "1":
    import json as _json
    import sys as _sys
    import threading as _threading
    from http.server import BaseHTTPRequestHandler as _Base, ThreadingHTTPServer as _Servidor
    from pathlib import Path as _Path

    _sys.path.insert(0, str(_Path(__file__).resolve().parents[2] / "backend" / "tests"))
    from siesa_simulado import SiesaSimulado as _SiesaSimulado, escenario as _escenario  # noqa: E402

    from app.fechas import hoy as _hoy

    _simulado = _SiesaSimulado(_escenario(_hoy()))

    class _Atiende(_Base):
        def do_GET(self):  # noqa: N802
            cab = {k: v for k, v in self.headers.items()}
            estado, cuerpo = _simulado.responder(f"http://simulado{self.path}", cab, "GET")
            self.send_response(estado)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(cuerpo)))
            self.end_headers()
            self.wfile.write(cuerpo)

        def do_POST(self):  # noqa: N802
            # El conector nunca escribe en Siesa: un POST queda anotado y se rechaza.
            _simulado.pedidos.append({"metodo": "POST", "ruta": self.path})
            self.send_response(405)
            self.end_headers()

        def log_message(self, *_):
            pass

    _servidor = _Servidor(("127.0.0.1", int(_os.environ["E2E_PUERTO_SIESA_SIMULADO"])), _Atiende)
    _threading.Thread(target=_servidor.serve_forever, name="siesa-simulado", daemon=True).start()

    @app.post("/api/e2e/siesa/falla")
    def _hacer_fallar(cuerpo: dict):
        consulta, tipo = cuerpo.get("consulta"), cuerpo.get("tipo")
        if tipo:
            _simulado.fallas[consulta] = tipo
        else:
            _simulado.fallas.pop(consulta, None)
        return {"fallas": _simulado.fallas}

    @app.post("/api/e2e/siesa/pedidos")
    def _pedidos():
        return {"metodos": sorted({p["metodo"] for p in _simulado.pedidos}), "total": len(_simulado.pedidos),
                "rutas": sorted({p["ruta"].split("?")[0] for p in _simulado.pedidos})}
