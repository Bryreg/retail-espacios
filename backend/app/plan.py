"""El plan del cliente y LA COMPUERTA: en plan gratis no se hacen contratos ni
reservas (2026-11-23), ni se guardan planogramas ni se usa la integración con el
ERP (decisión del dueño, 2026-11-26).

Módulo de contrato, como ``plataforma_estado.py``: lo usan la compuerta de cada
ruta que escribe contratos, el alta, la consola y la pantalla. El plan vive en
``planes_cliente``, en el registro: **fila ausente = plan completo**, así que
Galerías y todo cliente que ya existía no cambian en nada.

**La compuerta es una dependencia de FastAPI**, y la autoridad es el servidor:
toda ruta que crea, renueva, edita o confirma un contrato o una reserva la
declara, y ``tests/test_compuerta_del_plan.py`` recorre las rutas de la app y
falla si aparece una que escribe contratos sin ella. Contesta **402** con la
cabecera ``X-Plan: gratis`` —distinta de ``X-Estado-Cuenta``, que es de la
cobranza—: el navegador la lee y abre «Activar el plan» (``api/client.ts``).

No reemplaza al estado de cuenta ni se mezcla con él: ``cliente_del_pedido``
sigue cortando por sólo lectura o suspensión ANTES de llegar acá.
"""
import os
import threading
import time

from fastapi import Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth import require_admin, require_auth
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
# Registra las tablas en `Base.metadata` antes de `create_all()`.
from app.models import plan as _tablas  # noqa: F401
from app.models import sedes_del_plan as _tablas_de_sedes  # noqa: F401
from app.models.plan import PLANES

PLAN_GRATIS = "gratis"
PLAN_PAGO = "pago"

#: La cabecera que le dice al navegador POR QUÉ es este 402 (ver
#: ``clientes.CABECERA_ESTADO_CUENTA``: mismo canal, otro motivo).
CABECERA_PLAN = "X-Plan"

#: Lo que lee la persona. Sin montos: lo ve cualquier administrador, y la
#: pantalla de Contratos se usa delante de proveedores.
CONTRATOS_SON_DEL_PLAN_PAGO = (
    "Los contratos y las reservas son del plan pago: activa el plan para guardarlos. "
    "Lo que armaste sigue en pantalla."
)

#: Lo mismo para los planogramas (2026-11-26): se arman y se ven en pantalla;
#: guardarlos o publicarlos es del plan pago. Lo lee también un trabajador del
#: equipo que planifica: sin montos.
PLANOGRAMAS_SON_DEL_PLAN_PAGO = (
    "Guardar el planograma es del plan pago: activa el plan para guardarlo. "
    "Lo que armaste sigue en pantalla."
)

#: La integración con el ERP (2026-11-26): generar una llave, desde la app.
INTEGRACION_ES_DEL_PLAN_PAGO = (
    "La integración con el ERP es del plan pago: activa el plan para generar una llave."
)

#: La API con llave (``/api/integracion/v1/…``) en plan gratis: lo lee quien
#: prueba en Postman o el programador del ERP, que no ve la pantalla.
INTEGRACION_API_ES_DEL_PLAN_PAGO = (
    "La integración es del plan pago y este supermercado está en plan gratis. "
    "La llave vuelve a servir cuando el dueño active el plan en RECABRA. "
    "GET /estado contesta igual y dice el plan."
)

# El plan se pregunta en cada escritura de contratos y en cada carga de la
# pantalla: 60 s de caché con invalidación explícita al cambiarlo, como el
# estado de cuenta. Un solo proceso de uvicorn (regla dura): la invalidación
# vale para todos.
_TTL_SEGUNDOS = 60.0
_cache: dict[str, tuple[str, float]] = {}
_candado = threading.Lock()


def plan_de(slug: str) -> str:
    """``"gratis"`` o ``"pago"``. Fila ausente —Galerías, todo cliente de antes,
    los que funda la consola— o un valor que no se entiende: ``"pago"``. Ante
    una fila rara, la compuerta prefiere no cortarle nada a un cliente que paga
    (mismo criterio que ``_aplicar_estado``)."""
    ahora = time.monotonic()
    with _candado:
        guardado = _cache.get(slug)
        if guardado is not None and guardado[1] > ahora:
            return guardado[0]

    from app.clientes import sesion_registro
    from app.models.plan import PlanDeCliente

    reg = sesion_registro()
    try:
        fila = reg.query(PlanDeCliente.plan).filter(PlanDeCliente.slug == slug).first()
    finally:
        reg.close()
    plan = fila[0] if fila is not None and fila[0] in PLANES else PLAN_PAGO
    with _candado:
        _cache[slug] = (plan, ahora + _TTL_SEGUNDOS)
    return plan


def es_gratis(slug: str) -> bool:
    return plan_de(slug) == PLAN_GRATIS


def invalidar_cache_plan(slug: str) -> None:
    with _candado:
        _cache.pop(slug, None)


def limpiar_cache_plan() -> None:
    """Para las pruebas, que arman una base nueva por prueba."""
    with _candado:
        _cache.clear()


def rechazo_por_plan(detalle: str = CONTRATOS_SON_DEL_PLAN_PAGO) -> HTTPException:
    return HTTPException(
        status_code=402,
        detail=detalle,
        headers={CABECERA_PLAN: PLAN_GRATIS},
    )


def exigir_plan_pago(cliente: Cliente, detalle: str = CONTRATOS_SON_DEL_PLAN_PAGO, db: Session | None = None) -> None:
    """La compuerta, para el camino que no puede ser una dependencia (una ruta
    que sólo A VECES toca un contrato: la nota del espacio; la llave de la
    integración, que pide ser dueño antes). Con ``db``, además el cobro por
    sede (lo que se guarde en esa sesión tiene que ser de una sede del plan)."""
    if es_gratis(cliente.slug):
        raise rechazo_por_plan(detalle)
    if db is not None:
        _marcar_por_sede(db, cliente)


# ─── Las dependencias ─────────────────────────────────────────────────────────
#
# Las tres piden `require_admin` ANTES de mirar el plan: sin sesión contesta el
# 401 de siempre y un trabajador el 403 de siempre —nunca un 402 que le abra
# «Activar el plan» a quien no puede hacer contratos de ninguna manera—.
#
# El cobro por sede (2026-11-27, `services/cobro_por_sede.py`): con
# `COBRO_POR_SEDE` encendido y el cliente en la regla, las que GUARDAN marcan
# además la sesión del pedido (`db`, la MISMA que recibe la ruta: FastAPI da
# una por pedido) y, al guardar, lo que se escribe tiene que ser de una sede
# del plan. Las de baja no marcan: cancelar no es guardar algo nuevo.


def _marcar_por_sede(db: Session, cliente: Cliente) -> None:
    from app.services import cobro_por_sede

    cobro_por_sede.marcar(db, cliente)


def exige_plan_pago(
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
) -> None:
    """Toda ruta que crea, renueva, edita o confirma un contrato o una reserva."""
    exigir_plan_pago(cliente)
    _marcar_por_sede(db, cliente)


def exige_plan_pago_salvo_previa(
    request: Request,
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
) -> None:
    """SÓLO para ``POST /api/contratos/vender``, ``POST /api/ventas`` y
    ``POST /api/ventas/{clave}/editar``: con ``?validar=1`` revisan sin que
    quede nada escrito, y en plan gratis tienen que seguir contestando —se arma
    el contrato y se ve el total; lo que se frena es guardarlo—. La prueba
    guardiana falla si otra ruta la usa: en cualquier otra, ``?validar=1`` sería
    una llave maestra."""
    crudo = (request.query_params.get("validar") or "").strip().lower()
    if crudo in ("1", "true", "on", "yes"):
        return
    exigir_plan_pago(cliente)
    _marcar_por_sede(db, cliente)


def deja_dar_de_baja() -> bool:
    """``PLAN_GRATIS_DEJA_CANCELAR=1``: en plan gratis se puede CANCELAR un
    contrato o una reserva que ya existía (quien bajó de pago a gratis). Apagado
    por defecto: en plan gratis los contratos se ven y siguen corriendo, y no se
    tocan. Decisión del dueño (queda anotada en el informe del lanzamiento)."""
    return (os.getenv("PLAN_GRATIS_DEJA_CANCELAR") or "").strip().lower() in ("1", "true", "si", "sí", "on")


def exige_plan_pago_para_planogramas(
    rol: str = Depends(require_auth),
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
) -> None:
    """Toda ruta que GUARDA un planograma (2026-11-26): el borrador, publicar,
    los destinos y quién publica. Pide ``require_auth`` y no ``require_admin``:
    el equipo también planifica si la dueña lo habilitó, y el permiso fino lo
    sigue mirando el servicio. Lo que ya existía se sigue leyendo y su guía
    publicada sigue corriendo: esas rutas no la llevan (ver
    ``tests/test_compuerta_del_plan.py``, ``SIN_COMPUERTA_PLANOGRAMAS``)."""
    exigir_plan_pago(cliente, PLANOGRAMAS_SON_DEL_PLAN_PAGO)
    _marcar_por_sede(db, cliente)


def exige_plan_para_dar_de_baja(
    rol: str = Depends(require_admin),
    cliente: Cliente = Depends(cliente_del_pedido),
) -> None:
    """Las rutas que cancelan (un contrato, una reserva, una participación)."""
    if deja_dar_de_baja():
        return
    exigir_plan_pago(cliente)
