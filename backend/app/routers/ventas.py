"""``POST /api/ventas``: la venta de varios muebles, de una sola vez (etapa 4).

Sólo administración. ``?validar=1`` revisa toda la venta y no escribe nada (la
vista previa del Vender nuevo). Sin ``validar``: un solo commit; cualquier
error hace rollback y no queda nada escrito —ni contratos, ni términos, ni
reservas, ni la venta, ni bitácora—. Los correos salen DESPUÉS del commit, en
un solo envío con todas las filas (``bulk_leases._avisar``): comercial recibe
uno, cada proveedor uno con lo suyo, y el de montaje espera la planometría
(``services/montajes_pendientes.py``). Ver ``services/ventas.py``.

``POST /api/ventas/firmar``: firma juntas las reservas vivas de una venta que
son del mismo proveedor (dibujo 11 de la ronda 15).

``GET /api/ventas?sede=`` (etapa 5 A, el Panel de ventas): a qué venta
pertenece cada contrato, reserva o término de la sede. Sólo ids, sin plata ni
proveedor: el panel ya tiene lo demás y cuenta «contratos» como venta ×
proveedor. Lo que no sale acá es de antes de las ventas: una «venta de uno».
"""
from datetime import date
from typing import Literal, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.plan import exige_plan_pago, exige_plan_pago_salvo_previa
from app.models.models import SpaceLease
from app.routers.bulk_leases import _avisar
from app.routers.participaciones import fila_de_participacion
from app.routers.vender import CobroIn, LineaIn, _previa_rechazada
from app.services import ventas as servicio
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de

router = APIRouter(prefix="/ventas", tags=["ventas"])


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PedidoIn(_Estricto):
    """Lo de UN proveedor, una marca, un correo y unas fechas."""
    proveedor: str = Field(min_length=1, max_length=200)
    correo: Optional[str] = Field(default=None, max_length=254)
    marca: Optional[str] = Field(default=None, max_length=200)
    desde: date
    hasta: date
    lineas: list[LineaIn] = Field(default_factory=list)


class VentaIn(_Estricto):
    sede: str = Field(min_length=1, max_length=120)
    tipo: Literal["contrato", "reserva"]
    caduca: Optional[date] = None
    #: Una forma de cobro para toda la venta (lo dibujado); cambia el monto por mueble.
    cobro: CobroIn = Field(default_factory=CobroIn)
    nota: Optional[str] = Field(default=None, max_length=2000)
    pedidos: list[PedidoIn] = Field(min_length=1)


def _avisos_por_pedido(avisos: dict, hecho, correos_del_proveedor: set[str]) -> dict:
    """Lo que la pantalla dice de cada pedido: comercial y montaje son los de
    toda la venta; del proveedor, sólo el correo de ESE pedido."""
    ids = {c["lease_id"] for c in hecho.contratos} | {x["lease_id"] for x in hecho.participaciones if x.get("lease_id")}
    return {
        **avisos,
        "proveedor": [c for c in avisos.get("proveedor", []) if c in correos_del_proveedor],
        "montaje_pendiente": [i for i in avisos.get("montaje_pendiente", []) if i in ids],
    }


@router.get("")
def leer_ventas(
    sede: str,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Las líneas de las ventas de una sede, sólo con sus ids (sólo lee)."""
    return {"lineas": servicio.lineas_de_la_sede(db, sede)}


@router.post("", dependencies=[Depends(exige_plan_pago_salvo_previa)])
def vender(
    cuerpo: VentaIn,
    request: Request,
    background_tasks: BackgroundTasks,
    validar: bool = False,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    venta = cuerpo.model_dump()
    if validar:
        try:
            servicio.guardar(db, venta, actor_de(request, rol), validar=True)
        except HTTPException as e:
            return _previa_rechazada(e)
        finally:
            db.rollback()
        return {"ok": True, "filas": []}
    try:
        hecha = servicio.guardar(db, venta, actor_de(request, rol))
        for h in hecha.hechos:
            for accion, entidad, entidad_id, detalle in h.bitacora:
                anotar(db, request, rol, accion, entidad=entidad, entidad_id=entidad_id, detalle=detalle)
        n = sum(len(h.contratos) + len(h.participaciones) + len(h.reservas) for h in hecha.hechos)
        anotar(db, request, rol, "venta.alta", entidad="venta", entidad_id=hecha.venta.id,
               detalle=f"{cuerpo.sede.strip().upper()} · {n} mueble{'' if n == 1 else 's'} · "
                       f"{len(hecha.hechos)} pedido{'' if len(hecha.hechos) == 1 else 's'}")
        db.commit()
    except Exception:
        # Todo o nada: ni una línea, ni un término, ni la venta, ni bitácora.
        db.rollback()
        raise

    filas = [f for h in hecha.hechos for f in h.filas] + [
        fila_de_participacion(*x) for h in hecha.hechos for x in h.de_participacion]
    avisos = _avisar(db, background_tasks, cuerpo.sede, filas, cliente).model_dump() if filas else None
    pedidos = []
    for h in hecha.hechos:
        # El correo de ESTE proveedor, el que quedó en su contrato.
        ids = [c["lease_id"] for c in h.contratos] + [x["lease_id"] for x in h.participaciones if x.get("lease_id")]
        suyos = {lease.supplier.email for lease in (db.get(SpaceLease, i) for i in ids)
                 if lease is not None and lease.supplier is not None and lease.supplier.email}
        pedidos.append({
            "contratos": h.contratos, "participaciones": h.participaciones, "reservas": h.reservas,
            "avisos": _avisos_por_pedido(avisos, h, suyos) if avisos else None,
        })
    return {"venta_id": hecha.venta.id, "pedidos": pedidos, "avisos": avisos}


class FirmarIn(_Estricto):
    """Un apartado de la venta: una reserva de una cara o parte, o el término de un %."""
    reserva_id: Optional[StrictInt] = None
    participacion_id: Optional[StrictInt] = None


@router.post("/firmar", dependencies=[Depends(exige_plan_pago)])
def firmar(
    cuerpo: FirmarIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """Firma JUNTAS todas las reservas vivas de la venta de ese apartado que son
    del mismo proveedor. Todo o nada; los correos, después del commit."""
    try:
        hecho = servicio.firmar(db, reserva_id=cuerpo.reserva_id, participacion_id=cuerpo.participacion_id,
                                actor=actor_de(request, rol))
        for accion, entidad, entidad_id, detalle in hecho.bitacora:
            anotar(db, request, rol, accion, entidad=entidad, entidad_id=entidad_id, detalle=detalle)
        db.commit()
    except Exception:
        db.rollback()
        raise
    filas = list(hecho.filas) + [fila_de_participacion(*x) for x in hecho.de_participacion if x[0] is not None]
    avisos = None
    if filas:
        avisos = _avisar(db, background_tasks, filas[0].sede, filas, cliente).model_dump()
    return {"contratos": hecho.contratos, "avisos": avisos}
