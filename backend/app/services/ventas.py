"""La venta de varios muebles (etapa 4 del rediseño; decisión del dueño, 22 dic 2026).

Una venta junta varios **pedidos** —uno por proveedor, marca, correo y fechas,
como los arma «Tu venta» (`frontend/src/components/VenderNuevo/agrupar.ts`)— y
se guarda **de una sola vez, todo o nada** (``POST /api/ventas``). Hasta la
etapa 3 eran varios ``POST /contratos/vender`` uno tras otro: si el tercero
fallaba, los dos primeros quedaban firmados.

**El orden que no se negocia**, el de ``services/vender.py`` pero para TODA la
venta: revisar todos los pedidos juntos (``revisar_pedidos``: cada línea con su
proveedor y sus fechas, todas contra todas) → ``tomar_candados`` de todos los
muebles, una vez → ``expire_all`` → revisar otra vez → escribir cada pedido con
el ``_escribir`` de siempre → la venta y sus líneas (``models/vender.Venta``,
``LineaDeVenta``) → un commit en el router.

**Los contratos que ya existen no cambian.** Esto sólo CREA filas: contratos,
reservas y términos nuevos, la venta y sus líneas. Ningún camino de acá lee o
escribe un contrato que no haya creado. Un contrato de antes no tiene venta y
se lee como «venta de uno» (``venta_de``).

**Firmar un apartado de varios muebles** (dibujo 11 de la ronda 15):
``firmar`` confirma JUNTAS todas las reservas vivas de la venta que son del
mismo proveedor —las de una cara o una parte (``reservas.confirmar``) y las de
un porcentaje (``participaciones.confirmar_reserva``)—, todo o nada. Cada
línea pasa a apuntar al contrato que nació.

Nada de acá hace commit.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import SpaceLease
from app.models.participaciones import Participacion
from app.models.vender import LineaDeVenta, ReservaDeEspacio, Venta
from app.services import participaciones as part
from app.services import reservas as servicio_reservas
from app.services import vender
from app.services.candado import clave_de_candado, tomar_candados
from app.services.layout_lookup import normalizar
from app.routers.bulk_leases import MAX_FILAS, _codigo_completo

#: Los pedidos de una venta (proveedores, marcas o fechas distintas).
MAX_PEDIDOS = 50


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def pedidos_de(v: dict) -> list[dict]:
    """Cada pedido con lo común de la venta (sede, tipo, caducidad, cobro y
    nota): el pedido de siempre de ``/contratos/vender``."""
    pedidos = v.get("pedidos") or []
    if not pedidos:
        raise _error(422, "sin_pedidos", "La venta no tiene ningún espacio.")
    if len(pedidos) > MAX_PEDIDOS:
        raise _error(422, "demasiados_pedidos", f"Una venta lleva hasta {MAX_PEDIDOS} proveedores o fechas distintas.")
    if sum(len(p.get("lineas") or []) for p in pedidos) > MAX_FILAS:
        raise _error(422, "demasiadas_lineas", f"Una venta lleva hasta {MAX_FILAS} espacios.")
    comun = {k: v.get(k) for k in ("sede", "tipo", "caduca", "cobro", "nota")}
    return [{**comun, **p} for p in pedidos]


def _rechazar(revs: list[vender.Revision]) -> None:
    filas = [f for r in revs for f in r.filas]
    if filas:
        n = len(filas)
        raise HTTPException(status_code=409, detail={
            "code": "contrato_invalido",
            "message": f"{n} línea{'' if n == 1 else 's'} no entra{'' if n == 1 else 'n'}: no se guardó nada.",
            "filas": filas,
        })


@dataclass
class VentaHecha:
    venta: Venta
    hechos: list[vender.Hecho] = field(default_factory=list)


def guardar(db: Session, v: dict, actor: str, validar: bool = False) -> Optional[VentaHecha]:
    """Revisa y, sin ``validar``, escribe toda la venta. ``None`` al validar.
    Levanta 422 (la venta o un pedido), 409 ``contrato_invalido`` (alguna línea,
    con ``pedido`` e ``indice``) o 409 ``plano_cambio``."""
    pedidos = pedidos_de(v)
    revs = vender.revisar_pedidos(db, pedidos)
    _rechazar(revs)
    if validar:
        return None
    sede = normalizar(v["sede"])
    codigos = {c for r in revs for c in r.codigos} | {
        _codigo_completo(x["espacio"], sede) for p in pedidos for x in p["lineas"] if (x.get("espacio") or "").strip()
    }
    tomados = set(tomar_candados(db, codigos))
    db.expire_all()
    revs = vender.revisar_pedidos(db, pedidos)
    _rechazar(revs)
    if any(clave_de_candado(c) not in tomados for r in revs for c in r.codigos):
        raise _error(409, "plano_cambio", "El plano cambió mientras guardabas: recarga y vuelve a intentar.")

    venta = Venta(sede=sede, tipo=v["tipo"], creada_por=actor)
    db.add(venta)
    db.flush()
    hecha = VentaHecha(venta=venta)
    orden = 0
    for p, r in zip(pedidos, revs):
        h = vender._escribir(db, p, r, actor)
        hecha.hechos.append(h)
        for c in h.contratos:
            db.add(LineaDeVenta(venta_id=venta.id, orden=orden, lease_id=c["lease_id"]))
            orden += 1
        for x in h.participaciones:
            if x.get("lease_id") is not None:
                db.add(LineaDeVenta(venta_id=venta.id, orden=orden, lease_id=x["lease_id"]))
            else:
                db.add(LineaDeVenta(venta_id=venta.id, orden=orden, participacion_id=x["termino_id"]))
            orden += 1
        for x in h.reservas:
            db.add(LineaDeVenta(venta_id=venta.id, orden=orden, reserva_id=x["reserva_id"]))
            orden += 1
    db.flush()
    return hecha


# ─── Leer la venta de una cosa ────────────────────────────────────────────────


def venta_de(db: Session, *, lease_id: Optional[int] = None, reserva_id: Optional[int] = None,
             participacion_id: Optional[int] = None) -> Optional[Venta]:
    """La venta de un contrato, una reserva o un término. ``None``: es de antes
    de las ventas (o de la planilla): una «venta de uno»."""
    q = db.query(LineaDeVenta)
    if lease_id is not None:
        q = q.filter(LineaDeVenta.lease_id == lease_id)
    elif reserva_id is not None:
        q = q.filter(LineaDeVenta.reserva_id == reserva_id)
    elif participacion_id is not None:
        q = q.filter(LineaDeVenta.participacion_id == participacion_id)
    else:
        return None
    linea = q.first()
    return db.get(Venta, linea.venta_id) if linea else None


# ─── Firmar un apartado de varios muebles ─────────────────────────────────────


@dataclass
class Firmado:
    """Lo que nació al firmar: las filas de los correos y la bitácora."""
    filas: list = field(default_factory=list)                 # FilaOut de las reservas de una cara o parte
    de_participacion: list = field(default_factory=list)      # (lease, termino, letra, supplier)
    bitacora: list[tuple] = field(default_factory=list)
    contratos: list[dict] = field(default_factory=list)


def _apartados_juntos(db: Session, venta: Venta, supplier_id: int) -> tuple[list[LineaDeVenta], list[LineaDeVenta]]:
    """Las líneas de la venta que siguen apartadas y son de ese proveedor."""
    reservas, terminos = [], []
    for ln in db.query(LineaDeVenta).filter(LineaDeVenta.venta_id == venta.id).order_by(LineaDeVenta.orden):
        if ln.reserva_id is not None:
            r = db.get(ReservaDeEspacio, ln.reserva_id)
            if r is not None and r.supplier_id == supplier_id and servicio_reservas.es_viva(r):
                reservas.append(ln)
        elif ln.participacion_id is not None and ln.lease_id is None:
            t = db.get(Participacion, ln.participacion_id)
            if t is not None and t.supplier_id == supplier_id and t.estado == "reserva" and t.baja_en is None:
                terminos.append(ln)
    return reservas, terminos


def firmar(db: Session, *, reserva_id: Optional[int], participacion_id: Optional[int], actor: str) -> Firmado:
    """Firma JUNTAS las reservas vivas de la venta de esa reserva (o de ese
    término) que son de su mismo proveedor. Todo o nada: el primer rechazo
    levanta y el router hace rollback. Una reserva sin venta (de antes) se
    firma sola, como siempre."""
    if (reserva_id is None) == (participacion_id is None):
        raise _error(422, "firmar", "Di qué apartado se firma: una reserva o un porcentaje.")
    if reserva_id is not None:
        r = db.get(ReservaDeEspacio, reserva_id)
        if r is None:
            raise _error(404, "sin_reserva", "Ese apartado no existe.")
        supplier_id = r.supplier_id
        venta = venta_de(db, reserva_id=reserva_id)
    else:
        t = db.get(Participacion, participacion_id)
        if t is None:
            raise _error(404, "sin_participacion", "Ese apartado no existe.")
        supplier_id = t.supplier_id
        venta = venta_de(db, participacion_id=participacion_id)
    if venta is None:
        reservas = [LineaDeVenta(reserva_id=reserva_id)] if reserva_id is not None else []
        terminos = [LineaDeVenta(participacion_id=participacion_id)] if participacion_id is not None else []
    else:
        reservas, terminos = _apartados_juntos(db, venta, supplier_id)
        if not reservas and not terminos:
            raise _error(409, "nada_que_firmar", "Ese apartado ya no está vivo: se firmó, se soltó o caducó.")
    hecho = Firmado()
    for ln in reservas:
        r, fila = servicio_reservas.confirmar(db, ln.reserva_id, {}, actor)
        if ln.id is not None:
            ln.reserva_id, ln.lease_id = None, r.lease_id
            db.flush()  # la próxima confirmación hace `expire_all`: sin esto se perdería
        hecho.filas.append(fila)
        hecho.contratos.append({"espacio": fila.codigo, "lease_id": r.lease_id})
        hecho.bitacora.append(("reserva_espacio.confirmada", "reserva", r.id, f"{fila.codigo} · contrato {r.lease_id}"))
    for ln in terminos:
        t = db.get(Participacion, ln.participacion_id)
        h = part.confirmar_reserva(db, t.id, {"version": t.version}, {"version"}, actor)
        if ln.id is not None:
            ln.participacion_id, ln.lease_id = None, h.lease.id if h.lease is not None else None
            db.flush()
        hecho.de_participacion.append((h.lease, h.termino, h.cara.letra, h.supplier))
        hecho.contratos.append({"espacio": h.entidad, "lease_id": h.lease.id if h.lease is not None else None})
        hecho.bitacora.append((h.accion, "participacion", h.entidad, h.detalle))
    db.flush()
    return hecho


def lineas_de_la_sede(db: Session, sede: str) -> list[dict]:
    """Cada línea de las ventas de la sede: a qué venta pertenece un contrato,
    una reserva o un término (`GET /api/ventas?sede=`). Sólo ids."""
    clave = normalizar(sede or "")
    filas = (db.query(LineaDeVenta.venta_id, LineaDeVenta.lease_id, LineaDeVenta.reserva_id,
                      LineaDeVenta.participacion_id)
             .join(Venta, Venta.id == LineaDeVenta.venta_id)
             .filter(Venta.sede == clave)
             .order_by(LineaDeVenta.venta_id, LineaDeVenta.orden, LineaDeVenta.id).all())
    return [{"venta_id": v, "lease_id": l, "reserva_id": r, "participacion_id": p} for v, l, r, p in filas]


def lineas_vivas(db: Session, venta: Venta) -> list[dict]:
    """Las líneas de la venta, como las lee la pantalla (sin plata)."""
    fuera = []
    for ln in db.query(LineaDeVenta).filter(LineaDeVenta.venta_id == venta.id).order_by(LineaDeVenta.orden):
        if ln.lease_id is not None:
            lease = db.get(SpaceLease, ln.lease_id)
            fuera.append({"lease_id": ln.lease_id, "espacio": lease.space.code if lease and lease.space else None,
                          "proveedor": lease.supplier.name if lease and lease.supplier else None,
                          "vigente": bool(lease and lease.is_active)})
        elif ln.reserva_id is not None:
            r = db.get(ReservaDeEspacio, ln.reserva_id)
            fuera.append({"reserva_id": ln.reserva_id, "espacio": r.space.code if r and r.space else None,
                          "proveedor": r.supplier.name if r and r.supplier else None,
                          "vigente": bool(r and servicio_reservas.es_viva(r))})
        else:
            fuera.append({"participacion_id": ln.participacion_id})
    return fuera
