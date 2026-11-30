"""La API de integración con el ERP del supermercado (2026-11-26). La lógica, en
``services/integracion_erp.py``; acá sólo las puertas.

**La API** (``/api/integracion/v1/…``), con ``Authorization: Bearer <llave>``:

* ``GET    /estado`` — de quién es la llave y qué se ha recibido (el «ping»).
* ``GET    /sedes`` · ``GET /proveedores`` — para armar los demás pedidos.
* ``PUT    /productos`` · ``GET /productos`` · ``DELETE /productos/{id_externo}``.
* ``PUT    /ventas`` · ``GET /ventas``.
* ``GET    /cobros`` · ``POST /cobros/{id}/resultado``.

Cada pedido: la llave (401 si falta, no existe o se revocó), el interruptor
(404 con la llave válida), el freno por llave (429), el estado de la cuenta
con la MISMA regla que las sesiones (``clientes._aplicar_estado``: en sólo
lectura se lee y no se escribe; suspendida, nada: 402) y el plan (2026-11-26):
en plan gratis, 402 con ``X-Plan: gratis`` en todo salvo ``GET /estado``, que
contesta y dice el plan.

**La app** (``/api/integracion/app/…``), con la sesión de siempre: la tarjeta de
Ajustes y las llaves (sólo el DUEÑO; generar una, sólo en plan pago; revocar,
siempre), el buscador de productos del
planograma, el corte propuesto, la columna de Contratos y el NIT de los
proveedores (administración).

Apagada (``INTEGRACION_ERP``), todo contesta 404 a una sesión o llave válida;
sin credencial, el 401 de siempre.
"""
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.auth import require_admin, require_auth
from app.database import get_db
from app.routers.derechos import require_owner
from app.services import integracion_erp as servicio
from app.services.bitacora import anotar


def _http(e: servicio.ErrorDeIntegracion) -> HTTPException:
    return HTTPException(status_code=e.status, detail=str(e))


def _hacer(hacer):
    try:
        return hacer()
    except servicio.ErrorDeIntegracion as e:
        raise _http(e) from e


async def cuerpo_json(request: Request) -> Any:
    """El cuerpo JSON, con un error que se lee si no lo es."""
    crudo = await request.body()
    if not crudo.strip():
        raise HTTPException(status_code=422, detail="Falta el cuerpo del pedido (JSON).")
    import json

    try:
        return json.loads(crudo)
    except (ValueError, UnicodeDecodeError):
        raise HTTPException(status_code=422, detail="El cuerpo del pedido no es un JSON válido.")


# ─── La llave del pedido ─────────────────────────────────────────────────────

def llave_valida(request: Request) -> servicio.LlaveValida:
    """La llave, el interruptor, el freno y el estado de la cuenta. NO mira el
    plan: eso lo hace ``llave_del_pedido`` (todas menos ``GET /estado``)."""
    cabecera = request.headers.get("authorization") or ""
    if not cabecera.lower().startswith("bearer ") or not cabecera[7:].strip():
        raise HTTPException(status_code=401, detail="Falta la llave: manda la cabecera Authorization: Bearer <tu llave>.",
                            headers={"WWW-Authenticate": "Bearer"})
    llave = servicio.llave_por_secreto(cabecera[7:].strip())
    if llave is None:
        raise HTTPException(status_code=401, detail="La llave no es válida o fue revocada.",
                            headers={"WWW-Authenticate": "Bearer"})
    if not servicio.encendido():
        raise HTTPException(status_code=404, detail="Not Found")
    espera = servicio.frenar(llave.llave_id)
    if espera is not None:
        raise HTTPException(status_code=429, headers={"Retry-After": str(espera)},
                            detail=f"Demasiados pedidos con esta llave: a lo sumo {servicio.PEDIDOS_POR_MINUTO} por minuto. "
                                   f"Espera {espera} segundos.")
    from app.clientes import _aplicar_estado

    _aplicar_estado(llave.cliente, request)
    request.state.llave = llave
    return llave


def llave_del_pedido(llave: servicio.LlaveValida = Depends(llave_valida)) -> servicio.LlaveValida:
    """Además, el plan (2026-11-26): la integración es del plan pago. En plan
    gratis contesta 402 con ``X-Plan: gratis`` y un ``detail`` que se entiende
    en Postman. Las llaves no se borran al bajar a gratis: vuelven a servir al
    activar el plan."""
    from app.plan import INTEGRACION_API_ES_DEL_PLAN_PAGO, exigir_plan_pago

    exigir_plan_pago(llave.cliente, INTEGRACION_API_ES_DEL_PLAN_PAGO)
    return llave


def _base(llave: servicio.LlaveValida):
    from app.clientes import sesion_de

    db = sesion_de(llave.cliente)
    try:
        yield db
    finally:
        db.close()


def base_de_la_llave(llave: servicio.LlaveValida = Depends(llave_del_pedido)):
    """La base del supermercado de la llave (``sesion_de``: el único lugar de
    donde sale una sesión de cliente)."""
    yield from _base(llave)


def base_sin_plan(llave: servicio.LlaveValida = Depends(llave_valida)):
    """La de ``GET /estado``, que contesta también en plan gratis."""
    yield from _base(llave)


def sin_siesa(llave: servicio.LlaveValida = Depends(llave_del_pedido)) -> servicio.LlaveValida:
    """Un solo camino (conector Siesa, 2026-11-30): con Siesa conectado, la API
    no acepta productos ni ventas (409)."""
    from app.services import siesa

    if siesa.conectado(llave.cliente.slug):
        raise HTTPException(status_code=409, detail=(
            "El supermercado está conectado con Siesa: RECABRA lee de ahí los productos y las ventas, así que esta "
            "llave no puede mandarlos. Un supermercado se conecta por un solo camino."))
    return llave


def _anotar(db, request, llave, accion: str, detalle: str) -> None:
    anotar(db, request, "integracion", accion, entidad="integracion", entidad_id=llave.llave_id,
           detalle=f"{llave.firma} · {detalle}")


api = APIRouter(prefix="/integracion/v1", tags=["integración (API)"])


@api.get("/estado")
def estado(llave: servicio.LlaveValida = Depends(llave_valida), db: Session = Depends(base_sin_plan)):
    """El «ping»: contesta también en plan gratis y dice el plan, para que
    quien prueba vea por qué lo demás contesta 402."""
    from app.plan import INTEGRACION_API_ES_DEL_PLAN_PAGO, PLAN_GRATIS, plan_de

    plan = plan_de(llave.cliente.slug)
    return {
        "supermercado": llave.cliente.nombre,
        "llave": llave.nombre,
        "plan": plan,
        "integracion_activa": plan != PLAN_GRATIS,
        **({"aviso": INTEGRACION_API_ES_DEL_PLAN_PAGO} if plan == PLAN_GRATIS else {}),
        "version": servicio.VERSION,
        "api": servicio.ruta_base(),
        "limites": {"pedidos_por_minuto": servicio.PEDIDOS_POR_MINUTO,
                    "productos_por_pedido": servicio.PRODUCTOS_POR_PEDIDO,
                    "ventas_por_pedido": servicio.VENTAS_POR_PEDIDO},
        "recibido": servicio.estado_de_lo_recibido(db),
    }


@api.get("/sedes")
def sedes(db: Session = Depends(base_de_la_llave)):
    return {"sedes": [{"codigo": s["codigo"], "nombre": s["nombre"]} for s in servicio.sedes(db)]}


@api.get("/proveedores")
def proveedores(db: Session = Depends(base_de_la_llave)):
    from app.models.models import Supplier

    return {"proveedores": [
        {"nombre": s.name, "nit": s.nit or None, "nit_normalizado": servicio.nit_normalizado(s.nit) or None}
        for s in db.query(Supplier).order_by(Supplier.name).all()
    ]}


@api.put("/productos")
def cargar_productos(request: Request, llave: servicio.LlaveValida = Depends(sin_siesa),
                     cuerpo: Any = Depends(cuerpo_json), db: Session = Depends(base_de_la_llave)):
    r = _hacer(lambda: servicio.cargar_productos(db, cuerpo))
    _anotar(db, request, llave, "integracion.productos",
            f"productos: {r['creados']} nuevos, {r['actualizados']} actualizados, {len(r['rechazados'])} rechazados")
    db.commit()
    return r


@api.get("/productos")
def listar_productos(buscar: Optional[str] = None, pagina: int = 1, db: Session = Depends(base_de_la_llave)):
    return servicio.buscar_productos(db, buscar, pagina)


@api.delete("/productos/{id_externo}")
def baja_producto(id_externo: str, request: Request, llave: servicio.LlaveValida = Depends(sin_siesa),
                  db: Session = Depends(base_de_la_llave)):
    r = _hacer(lambda: servicio.dar_de_baja_producto(db, id_externo))
    _anotar(db, request, llave, "integracion.productos", f"producto {r['id_externo']} inactivo")
    db.commit()
    return r


@api.put("/ventas")
def cargar_ventas(request: Request, llave: servicio.LlaveValida = Depends(sin_siesa),
                  cuerpo: Any = Depends(cuerpo_json), db: Session = Depends(base_de_la_llave)):
    r = _hacer(lambda: servicio.cargar_ventas(db, cuerpo, llave.nombre))
    _anotar(db, request, llave, "integracion.ventas",
            f"ventas: {r['creados']} nuevas, {r['reemplazados']} reemplazadas, {len(r['rechazados'])} rechazadas")
    db.commit()
    return r


def _fecha_opcional(texto: Optional[str], cual: str):
    from datetime import date

    if not texto:
        return None
    try:
        return date.fromisoformat(texto.strip())
    except ValueError:
        raise HTTPException(status_code=422, detail=f"«{cual}» va como AAAA-MM-DD.")


@api.get("/ventas")
def listar_ventas(desde: Optional[str] = None, hasta: Optional[str] = None, sede: Optional[str] = None,
                  nit_proveedor: Optional[str] = None, db: Session = Depends(base_de_la_llave)):
    return servicio.listar_ventas(db, _fecha_opcional(desde, "desde"), _fecha_opcional(hasta, "hasta"), sede, nit_proveedor)


@api.get("/cobros")
def cobros(periodo: Optional[str] = None, estado: Optional[str] = None, db: Session = Depends(base_de_la_llave)):
    return _hacer(lambda: servicio.cobros_para_el_erp(db, periodo, estado))


@api.post("/cobros/{cobro_id}/resultado")
def resultado_del_cobro(cobro_id: str, request: Request, llave: servicio.LlaveValida = Depends(llave_del_pedido),
                        cuerpo: Any = Depends(cuerpo_json), db: Session = Depends(base_de_la_llave)):
    c, cambio = _hacer(lambda: servicio.contestar_cobro(db, cobro_id, cuerpo, llave.nombre))
    if cambio:
        que = f"documento N.º {c['documento']}" if c["estado"] == "registrado" else "rechazado"
        _anotar(db, request, llave, "integracion.cobro", f"cobro {c['id']} ({c['contrato']}): {que}")
        db.commit()
    r = {k: v for k, v in c.items() if k not in ("lease_id", "supplier_id")}
    return r


# ─── La app (con la sesión de siempre) ───────────────────────────────────────

def exige_encendido(_rol: str = Depends(require_auth)) -> None:
    """Como el chat: apagada, 404 a toda sesión válida, antes de mirar el rol."""
    if not servicio.encendido():
        raise HTTPException(status_code=404, detail="Not Found")


de_la_app = APIRouter(prefix="/integracion/app", tags=["integración (app)"], dependencies=[Depends(exige_encendido)])


def _cliente(request: Request):
    from app.clientes import cliente_del_pedido

    return cliente_del_pedido(request)


@de_la_app.get("/disponible")
def disponible(request: Request, _rol: str = Depends(require_auth), db: Session = Depends(get_db)):
    """Lo que necesita saber cualquier pantalla: si hay catálogo de productos
    para el planograma y si el dueño ya generó alguna llave (sin eso no se
    muestra la columna de Contratos). Sin plata."""
    from sqlalchemy import func

    from app.models.integracion import ProductoDelErp

    from app.services import siesa

    cliente = _cliente(request)
    # El conector Siesa (2026-11-30): con Siesa conectado, el catálogo es el
    # leído de Siesa; si no, el que mandó la API. Nunca los dos.
    con_siesa = siesa.conectado(cliente.slug)
    activos = (db.query(func.count(ProductoDelErp.id))
               .filter(servicio.filtro_de_origen(ProductoDelErp.origen, con_siesa), ProductoDelErp.activo.is_(True))
               .scalar() or 0)
    fuera = {"catalogo": int(activos), "llaves": bool(servicio.listar_llaves(cliente.slug))}
    # Sólo con el conector encendido, y sólo a quien administra.
    if siesa.encendido() and _rol == "admin":
        fuera["siesa"] = {"conectado": con_siesa}
    return fuera


@de_la_app.get("/productos")
def buscar_productos(request: Request, buscar: Optional[str] = None, id: Optional[str] = None,
                     db: Session = Depends(get_db)):
    """El buscador del planograma (cualquier sesión: no es plata). Con ``id``,
    ese producto (para reconocer uno ya elegido). Con Siesa conectado, busca en
    lo leído de Siesa; si no, en lo que mandó la API."""
    from app.services import siesa

    con_siesa = siesa.conectado(_cliente(request).slug)
    if id is not None:
        p = servicio.producto_por_id(db, id, siesa=con_siesa)
        return {"total": 1 if p else 0, "productos": [servicio._producto_publico(p)] if p else []}
    if len(" ".join((buscar or "").split())) < 2:
        return {"total": 0, "productos": []}
    return servicio.buscar_productos(db, buscar, 1, solo_activos=True, por_pagina=8, siesa=con_siesa)


@de_la_app.get("/tarjeta")
def tarjeta(duena: tuple = Depends(require_owner), db: Session = Depends(get_db)):
    cliente, _uid, _email = duena
    from app.plan import plan_de

    # El plan (2026-11-26): en gratis la tarjeta explica que es del plan pago
    # y no ofrece generar; las llaves de antes se ven y se pueden revocar.
    return {"api": servicio.ruta_base(), "tope": servicio.LLAVES_VIVAS, "plan": plan_de(cliente.slug),
            "llaves": servicio.listar_llaves(cliente.slug), "recibido": servicio.estado_de_lo_recibido(db)}


@de_la_app.post("/llaves")
def generar_llave(request: Request, duena: tuple = Depends(require_owner), cuerpo: Any = Depends(cuerpo_json),
                  db: Session = Depends(get_db)):
    cliente, uid, _email = duena
    # Después de saber que es el dueño (un administrador recibe el 403 de
    # siempre): en plan gratis, el 402 que abre «Activar el plan». Revocar
    # sigue andando siempre.
    from app.plan import INTEGRACION_ES_DEL_PLAN_PAGO, exigir_plan_pago

    exigir_plan_pago(cliente, INTEGRACION_ES_DEL_PLAN_PAGO)
    # Un solo camino (conector Siesa, 2026-11-30): con Siesa conectado no se
    # generan llaves.
    from app.services import siesa

    if siesa.conectado(cliente.slug):
        raise HTTPException(status_code=409, detail=(
            "Tu supermercado está conectado con Siesa: RECABRA lee de ahí los productos y las ventas. Para usar otro "
            "sistema por API, primero desconecta Siesa."))
    nombre = cuerpo.get("nombre") if isinstance(cuerpo, dict) else None
    publica, secreto = _hacer(lambda: servicio.generar_llave(cliente.slug, nombre, uid))
    anotar(db, request, "admin", "integracion.llave_alta", entidad="llave", entidad_id=publica["id"],
           detalle=f"{publica['nombre']} ({publica['pista']})")
    db.commit()
    return {**publica, "llave": secreto}


@de_la_app.delete("/llaves/{llave_id}")
def revocar_llave(llave_id: int, request: Request, duena: tuple = Depends(require_owner), db: Session = Depends(get_db)):
    cliente, uid, _email = duena
    publica = _hacer(lambda: servicio.revocar_llave(cliente.slug, llave_id, uid))
    anotar(db, request, "admin", "integracion.llave_baja", entidad="llave", entidad_id=publica["id"],
           detalle=f"{publica['nombre']} ({publica['pista']})")
    db.commit()
    return {"id": publica["id"], "revocada": True}


@de_la_app.get("/coleccion")
def coleccion(_duena: tuple = Depends(require_owner)):
    """La colección de Postman, la misma de ``docs/integracion/`` (una prueba
    lo asegura), como descarga."""
    datos = servicio.ruta_de_la_coleccion().read_bytes()
    return Response(content=datos, media_type="application/json", headers={
        "Content-Disposition": 'attachment; filename="recabra.postman_collection.json"',
        "Cache-Control": "private, no-store",
    })


@de_la_app.get("/ventas-del-periodo")
def ventas_del_periodo(request: Request, lease_id: int, desde: str, hasta: str, _rol: str = Depends(require_admin),
                       db: Session = Depends(get_db)):
    """Lo que el ERP mandó del proveedor del contrato, en su sede y su período:
    la PROPUESTA del corte. Nunca se carga sola. Con Siesa conectado, la cuenta
    sale de lo leído de Siesa (``services/siesa.propuesta``)."""
    from app.models.models import Space, SpaceLease
    from app.services import siesa

    d, h = _fecha_opcional(desde, "desde"), _fecha_opcional(hasta, "hasta")
    lease = db.get(SpaceLease, lease_id)
    if lease is None or d is None or h is None or h < d:
        raise HTTPException(status_code=404, detail="Not Found")
    if siesa.conectado(_cliente(request).slug):
        r = siesa.propuesta(db, lease, d, h)
        db.commit()
        return r
    space = db.get(Space, lease.space_id)
    sede = servicio._sede_del_espacio(space) if space else None
    nit = lease.supplier.nit if lease.supplier else None
    if not nit:
        return {"propuesta": None, "motivo": "sin_nit", "supplier_id": lease.supplier_id}
    if not sede:
        return {"propuesta": None, "motivo": "sin_sede"}
    r = servicio.ventas_del_periodo(db, sede, nit, d, h)
    return {"propuesta": r, "motivo": None if r else "sin_ventas", "sede": sede}


@de_la_app.get("/cobros")
def cobros_de_la_app(sede: Optional[str] = None, _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    return {"cobros": servicio.cobros_para_la_app(db, sede)}


@de_la_app.post("/cobros/{cobro_id}/volver-a-ofrecer")
def volver_a_ofrecer(cobro_id: str, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    r = _hacer(lambda: servicio.volver_a_ofrecer(db, cobro_id))
    anotar(db, request, rol, "integracion.cobro_reofrecido", entidad="cobro", entidad_id=cobro_id,
           detalle=f"cobro {cobro_id} vuelve a pendiente")
    db.commit()
    return r


@de_la_app.get("/proveedores")
def proveedores_con_nit(_rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    from app.models.models import Supplier

    return {"proveedores": [{"id": s.id, "nombre": s.name, "nit": s.nit or None}
                            for s in db.query(Supplier).order_by(Supplier.name).all()]}


@de_la_app.put("/proveedores/{supplier_id}/nit")
def poner_nit(supplier_id: int, request: Request, rol: str = Depends(require_admin), cuerpo: Any = Depends(cuerpo_json),
              db: Session = Depends(get_db)):
    from app.models.models import Supplier

    s = db.get(Supplier, supplier_id)
    if s is None:
        raise HTTPException(status_code=404, detail="Proveedor no encontrado")
    crudo = cuerpo.get("nit") if isinstance(cuerpo, dict) else None
    if crudo is not None and not isinstance(crudo, str):
        raise HTTPException(status_code=422, detail="El NIT va como texto: \"900.123.456-7\".")
    nit = _hacer(lambda: servicio.validar_nit(crudo))
    if (s.nit or None) != nit:
        s.nit = nit
        anotar(db, request, rol, "proveedor.nit", entidad="proveedor", entidad_id=s.id,
               detalle=f"{s.name}: {'NIT ' + nit if nit else 'sin NIT'}")
        db.commit()
    return {"id": s.id, "nombre": s.name, "nit": s.nit or None}
