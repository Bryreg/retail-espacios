"""Los avisos de montaje que esperan (``docs/rediseno/vender-api.md`` §4,
``services/montajes_pendientes.py``).

· ``GET /api/montajes/pendientes?sede=`` — para Supervisar («Falta
  planometría»): los contratos vivos o por empezar cuyo correo de montaje
  todavía no salió, y qué les falta. Sólo administración (lleva proveedor) y sin
  montos. La sede va por query, como en cobros y reservas: el barrido del token
  de montaje (``tests/test_montaje_enlace.py``) lo cubre sin relleno nuevo.
· ``avisar_los_listos``: el correo de montaje de los pendientes que ya tienen
  todo. Lo llaman la carga de la planometría (``routers/planograms.py``) y la
  confirmación de una distribución (``routers/participaciones.py``), después de
  su commit.
"""
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.models.models import SpaceLease
from app.routers.bulk_leases import FilaOut, _avisar
from app.schemas.spaces import AvisosContrato
from app.services import montajes_pendientes as servicio
from app.services.catalogo_muebles import nombre_vigente
from app.services.layout_lookup import find_fixture_by_space_code
from app.services.partes import cantidad_de, es_participacion, partir_codigo, texto_para_montar
from app.services.reglas_participacion import pct

router = APIRouter(prefix="/montajes", tags=["montajes"])


@router.get("/pendientes")
def leer_pendientes(
    background_tasks: BackgroundTasks,
    sede: Optional[str] = None,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """Los contratos cuyo aviso de montaje espera la planometría o la zona.
    Los que ya tienen todo (la regla de 2026-10-29 los dejó listos sin que
    nadie volviera a confirmar ni a cargar) salen ahora y no se listan."""
    # Un correo por sede: sin `sede` la lista junta todas.
    por_sede: dict[str, list] = {}
    for pendiente in servicio.listos_de_la_sede(db, sede):
        lease = db.get(SpaceLease, pendiente.lease_id)
        por_sede.setdefault(lease.space.sede if lease is not None and lease.space else "", []).append(pendiente)
    for de_la_sede, listos in por_sede.items():
        avisar_los_listos(db, background_tasks, listos, cliente, sede=de_la_sede or None)
    return servicio.pendientes_de_la_sede(db, sede)


def fila_para_montar(db: Session, lease: SpaceLease) -> FilaOut:
    """La fila del correo de montaje de un contrato, con la parte dicha para
    quien monta: «Puerta 2 de 3…» o «Participación 3 · 25 % de la cara A».
    Sin valor: el correo de montaje no lleva plata."""
    space = lease.space
    codigo = space.code or ""
    partido = partir_codigo(codigo)
    parte = None
    termino = servicio.termino_del_contrato(db, lease.id)
    if termino is not None:
        parte = f"Participación {termino.numero} · {pct(termino.puntos_basicos)} de la cara {partido.cara}"
    elif partido.parte is not None and not es_participacion(partido.parte):
        mueble = find_fixture_by_space_code(db, codigo) or {}
        parte = texto_para_montar(partido.parte, cantidad_de(mueble, partido.parte.clase))
    supplier = lease.supplier
    return FilaOut(
        fila=0, estado="ok", codigo=codigo, nombre=nombre_vigente(space.name), sede=space.sede,
        proveedor=supplier.name if supplier else None, marca=lease.marca,
        desde=lease.start_date.isoformat(), hasta=lease.end_date.isoformat(), lease_id=lease.id, parte=parte,
    )


def avisar_los_listos(db: Session, background_tasks: BackgroundTasks, listos: list, cliente: Cliente,
                      sede: Optional[str] = None) -> Optional[AvisosContrato]:
    """El correo de montaje de esos pendientes (``servicio.listos``), sólo a
    quien monta —comercial y el proveedor ya recibieron el suyo al guardar— y
    en un solo correo por sede. Las filas se borran ANTES de avisar (con su
    commit): el aviso sale una vez, y ``_avisar`` no manda el montaje de un
    contrato que todavía tiene fila. Un contrato cancelado entretanto no se
    avisa. Devuelve a quién se encoló, o None si no había nada que mandar."""
    if not listos:
        return None
    filas = []
    for pendiente in listos:
        lease = db.get(SpaceLease, pendiente.lease_id)
        if lease is not None and lease.is_active:
            filas.append(fila_para_montar(db, lease))
        db.delete(pendiente)
    db.commit()
    if not filas:
        return None
    return _avisar(db, background_tasks, sede or filas[0].sede, filas, cliente, roles=("montaje",))


# ─── «Recordarle a …» (etapa 5 A, el Panel de ventas) ─────────────────────────

#: La marca en ``notification_logs``: un recordatorio por contrato y por día.
RECORDATORIO = "montaje_recordado"


def quien_recibe_el_montaje(db, sede: Optional[str]) -> list[str]:
    """Quién recibe los avisos de montaje de esa sede, según la libreta
    (Configuración › Equipo). En la sede de ejemplo también: ahí se practica
    «Recordarle», aunque no salga ningún correo."""
    from app.services.contacts import get_contacts

    return list(get_contacts(db)["by_sede"].get((sede or "").strip().upper(), {}).get("mercaderista", []))


@router.post("/{lease_id}/recordar")
def recordar(
    lease_id: int,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """«Recordarle a …» del Panel de ventas: el armado de ese contrato, otra vez,
    sólo a quien monta y sin precios (el mismo correo de montaje). Una vez al
    día por contrato. Avisa: no se deshace. La sede de ejemplo no manda correo,
    pero queda en la bitácora."""
    from datetime import datetime, time, timezone

    from app.fechas import ZONA_DEL_NEGOCIO, hoy
    from app.models.models import NotificationLog
    from app.services import sede_de_ejemplo
    from app.services.bitacora import anotar
    from app.services.montajes_pendientes import ids_pendientes

    lease = db.get(SpaceLease, lease_id)
    if lease is None or not lease.is_active or lease.end_date < hoy() or lease.space is None:
        raise HTTPException(status_code=404, detail="Ese contrato ya no corre: no hay armado que recordar.")
    sede = lease.space.sede
    if ids_pendientes(db, [lease.id]):
        raise HTTPException(status_code=409, detail={
            "code": "sin_armado", "message": "A quien monta todavía no le llegó este armado: falta el dibujo o ubicarla en la cara."})
    a_quien = quien_recibe_el_montaje(db, sede)
    if not a_quien:
        raise HTTPException(status_code=409, detail={
            "code": "sin_a_quien",
            "message": f"Nadie recibe los avisos de montaje de {sede}: elige quién los recibe en Configuración › Equipo."})
    inicio_del_dia = datetime.combine(hoy(), time.min, tzinfo=ZONA_DEL_NEGOCIO).astimezone(timezone.utc)
    ya = (db.query(NotificationLog)
          .filter(NotificationLog.lease_id == lease.id, NotificationLog.kind == RECORDATORIO)
          .order_by(NotificationLog.sent_at.desc()).first())
    if ya is not None and ya.sent_at is not None:
        enviado = ya.sent_at if ya.sent_at.tzinfo else ya.sent_at.replace(tzinfo=timezone.utc)
        if enviado >= inicio_del_dia:
            raise HTTPException(status_code=409, detail={
                "code": "ya_recordado", "message": "Ya se le recordó hoy. Mañana puedes volver a recordarle."})
    db.add(NotificationLog(lease_id=lease.id, kind=RECORDATORIO))
    anotar(db, request, rol, "montaje.recordado", entidad="contrato", entidad_id=lease.id,
           detalle=f"{lease.space.code} · a quien monta")
    db.commit()
    ejemplo = sede_de_ejemplo.es_de_ejemplo(db, sede)
    avisos = None if ejemplo else _avisar(db, background_tasks, sede, [fila_para_montar(db, lease)], cliente, roles=("montaje",))
    return {
        "a": a_quien,
        "sede_de_ejemplo": ejemplo,
        "smtp_listo": bool(avisos.smtp_listo) if avisos is not None else False,
        "enviado_a": list(avisos.montaje) if avisos is not None else [],
    }


@router.post("/{lease_id}/rearmar")
def volver_a_mandarlo(
    lease_id: int,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """«Volver a mandarlo a armar» (Panel de ventas, «Revisar el armado», MAPA
    §3.3): quien monta avisó que no se pudo; quien administra lo resolvió. El
    aviso de «no se pudo» queda archivado (con su nota y su foto, como cualquier
    reporte archivado) y a quien monta le llega el armado otra vez, sin precios.
    Avisa: no se deshace. La sede de ejemplo no manda correo."""
    from datetime import datetime, timedelta, timezone

    from app.fechas import hoy
    from app.models.models import MountConfirmation
    from app.services import sede_de_ejemplo
    from app.services.bitacora import anotar
    from app.services.montajes_pendientes import ids_pendientes

    lease = db.get(SpaceLease, lease_id)
    if lease is None or not lease.is_active or lease.end_date < hoy() or lease.space is None:
        raise HTTPException(status_code=404, detail="Ese contrato ya no corre: no hay armado que mandar.")
    sede = lease.space.sede
    if ids_pendientes(db, [lease.id]):
        raise HTTPException(status_code=409, detail={
            "code": "sin_armado", "message": "A quien monta todavía no le llegó este armado: falta el dibujo o ubicarla en la cara."})
    a_quien = quien_recibe_el_montaje(db, sede)
    if not a_quien:
        raise HTTPException(status_code=409, detail={
            "code": "sin_a_quien",
            "message": f"Nadie recibe los avisos de montaje de {sede}: elige quién los recibe en Configuración › Equipo."})
    # Los avisos de «no se pudo» que cuentan para este contrato (desde la
    # víspera del arranque, la regla de `routers/montaje.py`).
    desde = datetime.combine(lease.start_date - timedelta(days=1), datetime.min.time(), tzinfo=timezone.utc)
    codigo = (lease.space.code or "").strip().upper()
    def _utc(t):
        return t if t is None or t.tzinfo else t.replace(tzinfo=timezone.utc)

    no_se_pudo = [c for c in db.query(MountConfirmation)
                  .filter(MountConfirmation.archivado_en.is_(None), MountConfirmation.estado == "no_montado").all()
                  if (c.space_code or "").strip().upper() == codigo
                  and c.confirmado_en is not None and _utc(c.confirmado_en) >= desde]
    if not no_se_pudo:
        raise HTTPException(status_code=409, detail={
            "code": "sin_no_se_pudo", "message": "Ese armado ya no dice «No se pudo»: recarga y mira cómo quedó."})
    ahora = datetime.now(timezone.utc)
    for c in no_se_pudo:
        c.archivado_en = ahora
    anotar(db, request, rol, "montaje.rearmado", entidad="contrato", entidad_id=lease.id,
           detalle=f"{lease.space.code} · a quien monta")
    db.commit()
    ejemplo = sede_de_ejemplo.es_de_ejemplo(db, sede)
    avisos = None if ejemplo else _avisar(db, background_tasks, sede, [fila_para_montar(db, lease)], cliente, roles=("montaje",))
    return {
        "a": a_quien,
        "sede_de_ejemplo": ejemplo,
        "smtp_listo": bool(avisos.smtp_listo) if avisos is not None else False,
        "enviado_a": list(avisos.montaje) if avisos is not None else [],
    }
