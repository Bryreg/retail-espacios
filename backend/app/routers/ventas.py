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

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt

from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.plan import exige_plan_pago, exige_plan_pago_salvo_previa, exige_plan_para_dar_de_baja
from app.models.models import SpaceLease
from app.routers.bulk_leases import _avisar
from app.routers.participaciones import fila_de_participacion
from app.routers.vender import CobroIn, LineaIn, VenderIn, _previa_rechazada
from app.services import ventas as servicio
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de

router = APIRouter(prefix="/ventas", tags=["ventas"])

#: Una venta lleva hasta 300 líneas (``bulk_leases.MAX_FILAS``).
MAX_LINEAS_A_TERMINAR = 300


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


# ─── La ficha del contrato (etapa 5 B, MAPA §3.2) ─────────────────────────────
#
# ``{clave}`` es cualquier línea de la venta: ``c<id>`` un contrato, ``r<id>``
# un apartado. Todas abren la misma ficha. Sólo administración (lleva el correo
# del proveedor y, en «Ver el correo», lo que se le cobra). Un id de otro
# supermercado no existe en esta base: 404.


@router.get("/{clave}")
def ficha_de_la_venta(
    clave: str,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    from app.services import ficha_de_venta

    return ficha_de_venta.ficha(db, clave)


@router.get("/{clave}/correos")
def correos_de_la_venta(
    clave: str,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """«Correos» (ronda 16): qué salió, a quién y cuándo, sacado de la bitácora;
    cada correo armado ahora, con los datos de hoy (no se guardan copias)."""
    from app.services import ficha_de_venta

    return ficha_de_venta.correos(db, clave, cliente.nombre)


def _a_terminar(db: Session, clave: str, lineas: list[str]) -> list[SpaceLease]:
    """Los contratos de ESTA venta que se terminan: todos vivos, o 409."""
    from app.services import ficha_de_venta

    _venta, todas = ficha_de_venta.lineas_de(db, clave)
    por_clave = {x.clave: x for x in todas}
    pedidas = list(dict.fromkeys(c.strip().lower() for c in lineas if c.strip()))
    if not pedidas:
        raise HTTPException(status_code=422, detail={"code": "sin_lineas", "message": "Di qué muebles se terminan."})
    fuera = []
    for c in pedidas:
        x = por_clave.get(c)
        if x is None or x.lease is None:
            raise HTTPException(status_code=422, detail={
                "code": "no_es_de_la_venta", "message": "Ese mueble no es un contrato de esta venta."})
        if not x.lease.is_active:
            raise HTTPException(status_code=409, detail={
                "code": "ya_terminado", "message": "Uno de esos contratos ya estaba terminado: recarga la ficha."})
        fuera.append(x.lease)
    return fuera


@router.get("/{clave}/terminar")
def avisos_al_terminar_la_venta(
    clave: str,
    lineas: str = Query(..., max_length=2000),
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """«Terminar contrato» de la ficha (ronda 15, dibujos 01 a 04): a quién se
    le avisaría y qué diría cada correo, antes de confirmar. No escribe nada.
    Lo que se ve es lo que sale (``POST`` usa lo mismo)."""
    from app.services import aviso_de_fin

    leases = _a_terminar(db, clave, lineas.split(","))
    armado = aviso_de_fin.correos_de_varios(db, leases, cliente.nombre)
    armado.pop("_correos", None)
    return armado


class TerminarIn(_Estricto):
    lineas: list[str] = Field(min_length=1, max_length=MAX_LINEAS_A_TERMINAR)
    motivo: Optional[str] = Field(default=None, max_length=200)
    #: Lo que se eligió en el diálogo, para que «Hecho hoy» lo diga como el dibujo.
    alcance: Literal["linea", "contrato", "venta"] = "linea"


def _alcance(alcance: str, leases: list[SpaceLease]) -> str:
    """Lo que se eligió, como lo lee «Hecho hoy»."""
    if alcance == "contrato" and leases and leases[0].supplier is not None:
        return f"el contrato con {leases[0].supplier.name}"
    return {"linea": "un mueble", "contrato": "el contrato con un proveedor", "venta": "toda la venta"}[alcance]


def _avisados(armado: dict) -> str:
    """A quién se le avisó, para la bitácora (nombres de proveedores; nunca correos)."""
    if armado.get("sede_de_ejemplo"):
        return "sede de ejemplo: sin correo"
    if not armado.get("correo_listo"):
        return "sin correo: el envío no está configurado"
    quienes = [p["proveedor"] for p in armado.get("proveedores", []) if p.get("al_proveedor")]
    if (armado.get("quien_monta") or {}).get("a_quien_monta"):
        quienes.append("quien monta")
    return ("avisados: " + ", ".join(quienes)) if quienes else "sin correo"


@router.post("/{clave}/terminar", dependencies=[Depends(exige_plan_para_dar_de_baja)])
def terminar_la_venta(
    clave: str,
    cuerpo: TerminarIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """Termina juntos, todo o nada, los contratos elegidos de la venta (un
    mueble, el contrato con un proveedor o toda la venta). Cada uno, como
    «Terminar contrato» de siempre (``spaces.dar_de_baja``: la baja, su línea
    ``contrato.baja`` con el motivo y el término de una participación). Los
    correos —uno por proveedor, sólo con lo suyo y sin el motivo; uno solo a
    quien monta, sin precios— se arman ANTES y salen DESPUÉS del commit. No se
    deshace."""
    from app.routers.spaces import dar_de_baja, send_mail_to_bg
    from app.services import aviso_de_fin

    leases = _a_terminar(db, clave, cuerpo.lineas)
    armado = aviso_de_fin.correos_de_varios(db, leases, cliente.nombre)
    try:
        for lease in leases:
            dar_de_baja(db, request, rol, lease, cuerpo.motivo)
        n = len(leases)
        codigos = ", ".join(l.space.code for l in leases if l.space is not None)
        anotar(db, request, rol, "venta.terminada", entidad="contrato", entidad_id=leases[0].id,
               detalle=f"{codigos} · {_alcance(cuerpo.alcance, leases)} · {n} mueble{'' if n == 1 else 's'} · {_avisados(armado)}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    hecho = aviso_de_fin.avisar_varios(db, background_tasks, armado, send_mail_to_bg)
    salida = {k: v for k, v in armado.items() if k != "_correos"}
    return {"terminados": [l.id for l in leases], "avisos": salida, "enviado_a": hecho["para"]}


class ReenviarIn(_Estricto):
    proveedor_id: StrictInt


@router.post("/{clave}/reenviar")
def reenviar_el_contrato(
    clave: str,
    cuerpo: ReenviarIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """«Reenviar» (MAPA §3.2): el contrato con ese proveedor, de nuevo, igual
    que al firmarlo: comercial, el proveedor (sólo lo suyo) y montaje (sin
    precios; lo que todavía espera su dibujo sigue esperando). No escribe
    contratos; queda en la bitácora. Avisa: no se deshace."""
    from app.services import ficha_de_venta
    from app.services.ficha_de_venta import _filas_para_correo

    _venta, todas = ficha_de_venta.lineas_de(db, clave)
    suyos = [x.lease for x in todas if x.lease is not None and x.lease.is_active
             and x.lease.supplier_id == cuerpo.proveedor_id]
    if not suyos:
        raise HTTPException(status_code=422, detail={
            "code": "nada_que_reenviar", "message": "Ese proveedor no tiene un contrato vigente en esta venta."})
    sede = (suyos[0].space.sede if suyos[0].space else "") or ""
    codigos = ", ".join(l.space.code for l in suyos if l.space is not None)
    prov = suyos[0].supplier.name if suyos[0].supplier else "—"
    anotar(db, request, rol, "venta.reenviada", entidad="contrato", entidad_id=suyos[0].id,
           detalle=f"{codigos} · {prov}")
    db.commit()
    avisos = _avisar(db, background_tasks, sede, _filas_para_correo(db, suyos), cliente).model_dump()
    return {"avisos": avisos}


# ─── Editar el contrato entero de un proveedor (2026-12-31) ──────────────────
# ``services/editar_contrato_entero.py``. Sólo administración.


class EditarEnteroIn(_Estricto):
    """El contrato con UN proveedor de esta venta: una edición por mueble que
    cambia, cada una el pedido de «Editar contrato» de siempre (con ``edita``)."""
    proveedor_id: StrictInt
    ediciones: list[VenderIn] = Field(min_length=1, max_length=MAX_LINEAS_A_TERMINAR)


@router.post("/{clave}/editar", dependencies=[Depends(exige_plan_pago_salvo_previa)])
def editar_el_contrato(
    clave: str,
    cuerpo: EditarEnteroIn,
    request: Request,
    background_tasks: BackgroundTasks,
    validar: bool = False,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    """«Guardar y reenviar» (MAPA §2.2, modo editar): todos los muebles del
    contrato con ese proveedor, todo o nada. ``?validar=1`` revisa todo junto
    (cada edición ve a las otras) y no deja nada. Los correos —uno por rol para
    todo el contrato— se arman antes y salen después del commit. Avisa: no se
    deshace."""
    from app.services import editar_contrato_entero as servicio_entero
    from app.services.aviso_de_edicion import armar_ediciones, encolar_ediciones

    ediciones = [e.model_dump() for e in cuerpo.ediciones]
    actor = actor_de(request, rol)
    if validar:
        try:
            servicio_entero.validar_entero(db, clave, cuerpo.proveedor_id, ediciones, actor)
        except HTTPException as e:
            return _previa_rechazada(e)
        finally:
            db.rollback()
        return {"ok": True, "filas": []}
    try:
        hecho = servicio_entero.editar_entero(db, clave, cuerpo.proveedor_id, ediciones, actor)
        avisos, correos, nombres = armar_ediciones(db, cliente, hecho.hechos, actor)
        for h in hecho.hechos:
            for accion, entidad, entidad_id, detalle in h.bitacora:
                anotar(db, request, rol, accion, entidad=entidad, entidad_id=entidad_id, detalle=detalle)
        n = len(hecho.hechos)
        anotar(db, request, rol, "venta.editada", entidad="contrato", entidad_id=hecho.hechos[0].lease_id,
               detalle=f"{', '.join(hecho.codigos)} · el contrato con {hecho.proveedor} · "
                       f"{n} mueble{'' if n == 1 else 's'} · {servicio_entero.avisados(avisos, nombres)}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    encolar_ediciones(db, background_tasks, correos)
    return {
        "contratos": [c for h in hecho.hechos for c in h.contratos],
        "participaciones": [x for h in hecho.hechos for x in h.participaciones],
        "avisos": avisos.model_dump(),
        "ediciones": [{"lease_id": h.lease_id, "modo": h.modo, "sin_reenvio": h.sin_reenvio} for h in hecho.hechos],
    }
