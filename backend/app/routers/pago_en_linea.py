"""El pago en línea con Wompi (2026-11-25). La lógica, en
``services/pago_en_linea.py``; acá sólo las puertas.

* ``POST /api/clientes/mi-plan/pago-en-linea`` — «Pagar en línea» desde
  «Activar el plan». Sólo el dueño (``require_owner``). Devuelve la dirección
  del Web Checkout de Wompi, firmada.
* ``POST /api/clientes/mi-suscripcion/pago-en-linea`` — «Pagar en línea» una
  cuenta de cobro, desde Suscripción › «Cómo pagar». Sólo el dueño. Exenta del
  corte por estado de cuenta, como todo ``/mi-suscripcion``: en sólo lectura
  también se paga.
* ``GET /api/clientes/mi-suscripcion/pagos-en-linea/{referencia}`` — la
  pantalla de vuelta pregunta en qué quedó. Sólo el dueño de ese supermercado.
* ``POST /api/pagos/wompi/eventos`` — el evento firmado de Wompi. **Pública,
  sin sesión**: la autenticidad la da la firma. 404 con el pago en línea
  apagado, 401 con la firma mal, 200 para todo lo demás (también lo que se
  ignora: así Wompi no lo reintenta).

Con el pago en línea apagado (falta una de las cuatro variables) las cuatro
contestan 404: no existen.
"""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.database import get_db
from app.routers.derechos import require_owner
from app.services import pago_en_linea as servicio
from app.services.bitacora import anotar

router = APIRouter(tags=["pago en línea"])

#: Un evento de Wompi pesa unos cientos de bytes: más que esto no es uno.
TOPE_DEL_EVENTO = 64 * 1024


def _pago(hacer):
    try:
        return hacer()
    except servicio.ErrorDePago as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


class FacturaAPagarIn(BaseModel):
    factura_id: int


@router.post("/clientes/mi-plan/pago-en-linea")
def pagar_activacion(
    request: Request,
    duena: tuple = Depends(require_owner),
    db: Session = Depends(get_db),
):
    cliente, usuario_id, _email = duena
    from app.services import cobro_por_sede

    if cobro_por_sede.aplica_a(cliente.slug):
        # Con el cobro por sede se activa agregando UNA sede
        # (`POST /clientes/mi-plan/sedes/pago-en-linea`), no todas las dibujadas.
        raise HTTPException(status_code=409, detail="Activa el plan agregando la sede desde la que trabajas.")
    sedes = servicio.sedes_que_se_cobran(db)
    cuerpo = _pago(lambda: servicio.iniciar_activacion(cliente.slug, usuario_id, sedes))
    anotar(db, request, "admin", "plan.pago_en_linea", entidad="plan",
           detalle="Abrió el pago en línea para activar el plan")
    db.commit()
    return cuerpo


@router.post("/clientes/mi-suscripcion/pago-en-linea")
def pagar_cuenta_de_cobro(payload: FacturaAPagarIn, duena: tuple = Depends(require_owner)):
    cliente, usuario_id, _email = duena
    return _pago(lambda: servicio.iniciar_pago_de_factura(cliente.slug, usuario_id, payload.factura_id))


@router.get("/clientes/mi-suscripcion/pagos-en-linea/{referencia}")
def estado_del_pago(referencia: str, duena: tuple = Depends(require_owner)):
    cliente, _usuario_id, _email = duena
    if servicio.configuracion_para(cliente.slug) is None:
        raise HTTPException(status_code=404, detail=servicio.NO_DISPONIBLE)
    return _pago(lambda: servicio.estado_para_la_duena(cliente.slug, referencia))


@router.post("/pagos/wompi/eventos")
async def evento_de_wompi(request: Request, tareas: BackgroundTasks):
    if servicio.configuracion() is None:
        return JSONResponse(status_code=404, content={"detail": "Not Found"})
    crudo = await request.body()
    if len(crudo) > TOPE_DEL_EVENTO:
        return JSONResponse(status_code=413, content={"detail": "Demasiado grande."})
    try:
        import json

        evento = json.loads(crudo or b"null")
    except ValueError:
        return JSONResponse(status_code=400, content={"detail": "No es JSON."})
    from starlette.concurrency import run_in_threadpool

    codigo, cuerpo = await run_in_threadpool(
        servicio.procesar_evento, evento, request.headers.get("x-event-checksum"), tareas,
    )
    return JSONResponse(status_code=codigo, content=cuerpo, background=tareas)
