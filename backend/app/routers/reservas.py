"""Las reservas de una cara entera o de una parte (``docs/rediseno/vender-api.md``
§8, ``services/reservas.py``). Se crean desde Vender (``POST
/api/contratos/vender`` con ``tipo: "reserva"``); acá se listan, se confirman y
se cancelan.

Todo de administración: llevan proveedor y precio acordado. El GET recibe la
sede por query (el barrido del token de montaje lo cubre sin relleno nuevo) y
las rutas literales van antes que las paramétricas.
"""
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.plan import exige_plan_pago, exige_plan_para_dar_de_baja
from app.routers.bulk_leases import _avisar
from app.services import reservas as servicio
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de
from app.schemas.pesos import PesosOpcional

router = APIRouter(prefix="/reservas", tags=["reservas"])


class CobroIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    modo: Literal["fijo", "ventas"]
    porcentaje: Optional[float] = Field(default=None, allow_inf_nan=False)
    corte: Optional[Literal["mensual", "al_final"]] = None


class ConfirmarIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: Otro valor que el acordado al reservar (el total por todo el plazo).
    valor: PesosOpcional = Field(default=None, allow_inf_nan=False)
    modo_precio: Optional[Literal["mensual", "total"]] = None
    valor_tecleado: PesosOpcional = Field(default=None, allow_inf_nan=False)
    correo: Optional[str] = Field(default=None, max_length=254)
    notas: Optional[str] = Field(default=None, max_length=2000)
    #: Otro cobro que el acordado al reservar (fijo o por un % de las ventas).
    cobro: Optional[CobroIn] = None


@router.get("")
def leer_reservas(sede: Optional[str] = None, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """Las reservas vivas, de la que caduca primero a la última."""
    return servicio.listar(db, sede)


@router.post("/{reserva_id}/confirmar", dependencies=[Depends(exige_plan_pago)])
def confirmar(
    reserva_id: int,
    cuerpo: ConfirmarIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """La reserva → contrato, con los avisos de un contrato nuevo."""
    try:
        reserva, fila = servicio.confirmar(db, reserva_id, cuerpo.model_dump(), actor_de(request, rol))
        anotar(db, request, rol, "reserva_espacio.confirmada", entidad="reserva", entidad_id=reserva.id,
               detalle=f"{fila.codigo} · {fila.proveedor} · contrato {fila.lease_id}")
        anotar(db, request, rol, "contrato.alta", entidad="contrato", entidad_id=fila.lease_id,
               detalle=f"{fila.codigo} · {fila.proveedor} · {fila.desde}→{fila.hasta}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    avisos = _avisar(db, background_tasks, fila.sede, [fila], cliente).model_dump()
    return {"reserva_id": reserva_id, "lease_id": fila.lease_id, "espacio": fila.codigo, "avisos": avisos}


@router.delete("/{reserva_id}", status_code=204, dependencies=[Depends(exige_plan_para_dar_de_baja)])
def cancelar(
    reserva_id: int,
    request: Request,
    motivo: Optional[str] = Query(default=None, max_length=200),
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Cancela una reserva viva (queda en el registro con ``baja_en``). El
    ``motivo`` (opcional, «Cancelar el apartado…» del Panel de ventas) va sólo a
    la bitácora: al proveedor no le llega ningún correo."""
    reserva = servicio.cancelar(db, reserva_id, actor_de(request, rol))
    m = " ".join((motivo or "").split())
    anotar(db, request, rol, "reserva_espacio.baja", entidad="reserva", entidad_id=reserva.id,
           detalle=f"{reserva.space.code} · {reserva.supplier.name if reserva.supplier else '—'}"
                   + (f" · motivo: {m}" if m else ""))
    db.commit()


# ─── Las acciones del Panel de ventas (etapa 5 C) ─────────────────────────────
# No le avisan a nadie: se deshacen durante 10 minutos (``POST …/deshacer``).


class ProrrogaIn(BaseModel):
    model_config = ConfigDict(extra="forbid")

    #: «Darle 7 días más».
    dias: int = Field(default=7, ge=1, le=servicio.MAX_DIAS_DE_PRORROGA)


def _apartado(r) -> dict:
    return {"id": r.id, "espacio": r.space.code, "caduca": r.caduca, "estado": r.estado}


@router.patch("/{reserva_id}/caduca", dependencies=[Depends(exige_plan_pago)])
def darle_mas_dias(reserva_id: int, cuerpo: ProrrogaIn, request: Request, rol: str = Depends(require_admin),
                   db: Session = Depends(get_db)):
    """«Darle 7 días más» a un apartado. No avisa a nadie; se deshace 10 minutos."""
    try:
        r, detalle = servicio.prorrogar(db, reserva_id, cuerpo.dias)
        anotar(db, request, rol, "reserva_espacio.prorrogada", entidad="reserva", entidad_id=r.id, detalle=detalle)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _apartado(r)


@router.post("/{reserva_id}/soltar", dependencies=[Depends(exige_plan_para_dar_de_baja)])
def soltarlo_ya(reserva_id: int, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Soltarlo ya»: el apartado deja de sostenerse hoy. No avisa a nadie; se
    deshace 10 minutos."""
    try:
        r, detalle = servicio.soltar(db, reserva_id)
        anotar(db, request, rol, "reserva_espacio.soltada", entidad="reserva", entidad_id=r.id, detalle=detalle)
        db.commit()
    except Exception:
        db.rollback()
        raise
    return _apartado(r)


@router.post("/{reserva_id}/deshacer", dependencies=[Depends(exige_plan_pago)])
def deshacer(reserva_id: int, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Deshacer» de «Darle 7 días más», «Soltarlo ya» o «Cancelar el apartado…»:
    lo último que se le hizo a este apartado, si fue hace 10 minutos o menos.
    Volver a apartar revisa que nadie haya vendido el espacio entretanto."""
    try:
        r, que, detalle = servicio.deshacer(db, reserva_id)
        anotar(db, request, rol, "reserva_espacio.deshecha", entidad="reserva", entidad_id=r.id,
               detalle=f"{detalle} · {que}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {**_apartado(r), "deshecho": que}
