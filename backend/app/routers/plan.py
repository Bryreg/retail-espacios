"""El plan, visto por el supermercado (2026-11-23): en qué plan está, pedir la
activación y borrar la sede de ejemplo. La lógica vive en ``services/plan.py``
y ``services/sede_de_ejemplo.py``; la compuerta, en ``app/plan.py``.

* ``GET /api/clientes/mi-plan`` — cualquier rol con sesión. **Quién ve qué lo
  decide el servidor** (``plan.mi_plan``): el trabajador, el plan y nada más;
  un administrador que no es dueño, que hay que activar y a quién pedírselo;
  el dueño, además el precio (si está configurado) y cómo se paga.
* ``POST /api/clientes/mi-plan/solicitud`` — «Pedir la activación». Sólo el
  dueño (la membresía ``owner``, con el mismo ``require_owner`` de los derechos
  y de la suscripción). Guarda la solicitud, le escribe a ``OPERADOR_EMAILS`` y
  queda en la bitácora del supermercado. Pedirla dos veces no duplica nada.
* ``POST /api/clientes/sede-de-ejemplo/borrar`` — «Borrar la sede de ejemplo».
  Administración. La borra de verdad (no va a la papelera).

Mismo prefijo ``/clientes`` que ``alta``, ``derechos``, ``copia`` y
``suscripcion``, con rutas literales.
"""
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth import require_admin, require_auth, sub_y_email_de_la_sesion
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.routers.derechos import require_owner
from app.services import plan as servicio
from app.services import sede_de_ejemplo
from app.services.bitacora import anotar

router = APIRouter(prefix="/clientes", tags=["plan"])


def _es_duena(sub, slug: str) -> bool:
    from app.routers.auth import _es_duena as es_duena

    return es_duena(sub, slug)


def _mi_plan(rol: str, sub, cliente: Cliente, db: Session) -> dict:
    from app.services.pago_en_linea import sedes_que_se_cobran

    duena = _es_duena(sub, cliente.slug)
    sedes = sedes_que_se_cobran(db) if duena and rol == "admin" else None
    cuerpo = servicio.mi_plan(cliente.slug, es_admin=rol == "admin", es_duena=duena, sedes=sedes)
    # La sede de ejemplo la ven todos: es un rótulo, no plata.
    cuerpo["sede_de_ejemplo"] = sede_de_ejemplo.nombre(db)
    return cuerpo


@router.get("/mi-plan")
def mi_plan(
    rol: str = Depends(require_auth),
    identidad: tuple = Depends(sub_y_email_de_la_sesion),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
):
    return _mi_plan(rol, identidad[0], cliente, db)


@router.post("/mi-plan/solicitud")
def pedir_activacion(
    request: Request,
    tareas: BackgroundTasks,
    duena: tuple = Depends(require_owner),
    db: Session = Depends(get_db),
):
    """«Pedir la activación» del plan pago. Con el plan ya activo, 409."""
    from app.plataforma_estado import correos_de_operador
    from app.services.mailer import send_mail_to_bg

    cliente, usuario_id, email = duena
    try:
        _solicitud, creada = servicio.pedir_activacion(cliente.slug, usuario_id, email)
    except servicio.ErrorDePlan as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e
    if creada:
        # Una vez por solicitud: el correo a quienes operan la plataforma y la
        # línea en la bitácora del supermercado (sin montos: no los hay).
        destino = correos_de_operador()
        if destino:
            asunto, html = servicio.correo_de_solicitud(cliente.nombre, cliente.slug, email)
            tareas.add_task(send_mail_to_bg, destino, asunto, html)
        anotar(db, request, "admin", "plan.solicitud", entidad="plan", detalle="Pidió activar el plan pago")
        db.commit()
    cuerpo = _mi_plan("admin", usuario_id, cliente, db)
    cuerpo["solicitud_nueva"] = creada
    return cuerpo


@router.post("/sede-de-ejemplo/borrar")
def borrar_sede_de_ejemplo(
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Borra la sede de ejemplo con todo lo suyo. Sin sede de ejemplo, 404."""
    hecho = sede_de_ejemplo.borrar(db)
    if not hecho["borrada"]:
        raise HTTPException(status_code=404, detail="Este supermercado no tiene sede de ejemplo.")
    anotar(db, request, rol, "ejemplo.baja", entidad="sede", entidad_id=hecho["sede"],
           detalle=f"{hecho['espacios']} espacios y {hecho['contratos']} contratos de ejemplo")
    db.commit()
    return hecho
