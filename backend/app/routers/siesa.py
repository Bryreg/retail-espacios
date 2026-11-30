"""El conector Siesa (2026-11-30): las puertas. La lógica, en ``services/siesa.py``.

Todo bajo ``/api/integracion/app/siesa/…`` con la sesión de siempre, detrás de
la integración (``INTEGRACION_ERP``) y de su propio interruptor
(``CONECTOR_SIESA``): apagado, 404 a toda sesión válida (sin credencial, el 401
de siempre), como si no existiera.

* Sólo el **dueño**: probar, conectar, cambiar las credenciales y desconectar
  (y es del plan pago: en gratis, 402 como generar una llave).
* El **dueño y el administrador**: ver el estado (el administrador, sin
  credenciales), «Leer ahora», emparejar sedes, decidir los productos
  compartidos, la propuesta del corte y la columna de Contratos.
* El **trabajador**: nada (403).
"""
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.auth import require_admin, require_auth, sub_y_email_de_la_sesion
from app.database import get_db
from app.routers.derechos import require_owner
from app.routers.integracion import cuerpo_json
from app.services import integracion_erp, siesa
from app.services.bitacora import anotar


def exige_siesa(_rol: str = Depends(require_auth)) -> None:
    """Apagado (la integración o el conector), 404 antes de mirar el rol."""
    if not siesa.encendido():
        raise HTTPException(status_code=404, detail="Not Found")


rutas = APIRouter(prefix="/integracion/app/siesa", tags=["conector Siesa"], dependencies=[Depends(exige_siesa)])


def _http(e: siesa.ErrorDeConexion) -> HTTPException:
    return HTTPException(status_code=e.status, detail=str(e))


def _cliente(request: Request):
    from app.clientes import cliente_del_pedido

    return cliente_del_pedido(request)


def _es_duenio(request: Request, slug: str) -> bool:
    from app.clientes import sesion_registro
    from app.models.identidad import Membresia

    sub, _email = sub_y_email_de_la_sesion(request.headers.get("authorization"))
    if sub is None:
        return False
    reg = sesion_registro()
    try:
        m = (reg.query(Membresia).filter(Membresia.usuario_id == sub, Membresia.cliente_slug == slug,
                                         Membresia.activo == True).first())  # noqa: E712
        return m is not None and m.rol == "owner"
    finally:
        reg.close()


def _correo_del_duenio(slug: str) -> str | None:
    from app.clientes import sesion_registro
    from app.models.identidad import Membresia, Usuario

    reg = sesion_registro()
    try:
        fila = (reg.query(Usuario.email).join(Membresia, Membresia.usuario_id == Usuario.id)
                .filter(Membresia.cliente_slug == slug, Membresia.rol == "owner", Membresia.activo == True)  # noqa: E712
                .order_by(Membresia.id).first())
        return fila[0] if fila else None
    finally:
        reg.close()


def _sin_llave() -> HTTPException:
    return HTTPException(status_code=503, detail=(
        "RECABRA todavía no puede guardar credenciales de Siesa: falta la llave de cifrado del servidor. Las "
        "credenciales no se guardaron. Escríbele a RECABRA por el chat de ayuda."))


def _plan_pago(cliente) -> None:
    from app.plan import INTEGRACION_ES_DEL_PLAN_PAGO, exigir_plan_pago

    exigir_plan_pago(cliente, INTEGRACION_ES_DEL_PLAN_PAGO)


@rutas.get("")
def estado(request: Request, _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    cliente = _cliente(request)
    duenio = _es_duenio(request, cliente.slug)
    r = siesa.estado(db, cliente.slug, duenio=duenio)
    db.commit()
    if not duenio:
        r["duenio"] = _correo_del_duenio(cliente.slug)
    if duenio:
        r["llaves_vivas"] = len(integracion_erp.listar_llaves(cliente.slug))
    return r


def _probar(datos: dict, slug: str) -> dict:
    base = siesa.url_de(datos["ambiente"])
    if not base:
        return {"ok": False, "ambiente": datos["ambiente"], "razon_social": None, "centros": None, "consultas": [],
                "error": siesa.explicar("sin_produccion")}
    with siesa.ClienteSiesa(base, datos["id_compania"], datos["client_id"], datos["conni_key"], datos["conni_token"],
                            etiqueta=slug) as c:
        return siesa.probar(c, datos["ambiente"])


def _credenciales_del_cuerpo(cuerpo: Any, slug: str, permitir_guardadas: bool) -> dict:
    """Lo del formulario. Al CAMBIAR, una credencial vacía deja la guardada."""
    if permitir_guardadas and isinstance(cuerpo, dict):
        faltan = [c for c in ("client_id", "conni_key", "conni_token")
                  if not (isinstance(cuerpo.get(c), str) and cuerpo.get(c).strip())]
        if faltan:
            guardadas = siesa.credenciales_guardadas(slug)
            if guardadas is not None:
                cuerpo = {**cuerpo, **{c: guardadas[c] for c in faltan}}
    try:
        return siesa.validar_credenciales(cuerpo)
    except siesa.ErrorDeConexion as e:
        raise _http(e) from None


@rutas.post("/probar")
def probar(request: Request, duena: tuple = Depends(require_owner), cuerpo: Any = Depends(cuerpo_json),
           db: Session = Depends(get_db)):
    cliente, _uid, _email = duena
    _plan_pago(cliente)
    datos = _credenciales_del_cuerpo(cuerpo, cliente.slug, permitir_guardadas=True)
    r = _probar(datos, cliente.slug)
    if r["ok"]:
        r["desde"] = siesa._inicio_de_la_primera_lectura(db).isoformat()
    return r


@rutas.post("/conectar")
def conectar(request: Request, duena: tuple = Depends(require_owner), cuerpo: Any = Depends(cuerpo_json),
             db: Session = Depends(get_db)):
    """Conectar (o cambiar las credenciales): se prueba otra vez y sólo se guarda
    si Siesa contesta todas las consultas. Con llaves vivas de la API, pide
    ``revocar_llaves`` (un solo camino: lo dice la pantalla)."""
    cliente, uid, _email = duena
    _plan_pago(cliente)
    if not siesa.llave_lista():
        raise _sin_llave()
    ya = siesa.conexion_publica(cliente.slug, duenio=True) is not None
    datos = _credenciales_del_cuerpo(cuerpo, cliente.slug, permitir_guardadas=ya)
    llaves = integracion_erp.listar_llaves(cliente.slug)
    if llaves and not (isinstance(cuerpo, dict) and cuerpo.get("revocar_llaves") is True):
        raise HTTPException(status_code=409, detail=(
            f"Tu supermercado tiene {len(llaves)} llave{'s' if len(llaves) != 1 else ''} de la API para otro sistema. "
            "Un supermercado se conecta por un solo camino: al conectar Siesa se revocan y ese sistema deja de mandar "
            "datos. Lo que ya mandó se queda."))
    r = _probar(datos, cliente.slug)
    if not r["ok"]:
        raise HTTPException(status_code=422, detail={"mensaje": "No se conectó: " + r["error"]["titulo"], "prueba": r})
    for l in llaves:
        publica = integracion_erp.revocar_llave(cliente.slug, l["id"], uid)
        anotar(db, request, "admin", "integracion.llave_baja", entidad="llave", entidad_id=publica["id"],
               detalle=f"{publica['nombre']} ({publica['pista']}) · al conectar Siesa")
    try:
        publica, nueva = siesa.guardar_conexion(cliente.slug, datos, r.get("razon_social"), uid)
    except siesa.SinLlaveDeCredenciales:
        raise _sin_llave() from None
    amb = "producción" if datos["ambiente"] == "produccion" else "pruebas"
    anotar(db, request, "admin", "siesa.conectado" if nueva else "siesa.credenciales",
           entidad="siesa", entidad_id=cliente.slug,
           detalle=(f"Siesa {'conectado' if nueva else 'credenciales cambiadas'} · compañía {datos['id_compania']} · "
                    f"ambiente de {amb}"))
    db.commit()
    # La primera lectura empieza sola (en un hilo: no bloquea el pedido).
    leyendo = siesa.lanzar(cliente.slug) if nueva else False
    return {"conexion": publica, "nueva": nueva, "llaves_revocadas": len(llaves), "leyendo": leyendo}


@rutas.delete("")
def desconectar(request: Request, duena: tuple = Depends(require_owner), db: Session = Depends(get_db)):
    """Borra las credenciales. Lo que RECABRA ya leyó de Siesa se queda en la
    base del supermercado (no se borra nada sin confirmación) y no se mezcla
    con lo que llegue por la API."""
    cliente, _uid, _email = duena
    if not siesa.desconectar(cliente.slug):
        raise HTTPException(status_code=404, detail="Tu supermercado no está conectado con Siesa.")
    anotar(db, request, "admin", "siesa.desconectado", entidad="siesa", entidad_id=cliente.slug,
           detalle="Siesa desconectado: las credenciales se borraron; lo leído se queda")
    db.commit()
    return {"conectado": False}


@rutas.post("/leer")
def leer_ahora(request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    cliente = _cliente(request)
    if not siesa.conectado(cliente.slug):
        raise HTTPException(status_code=404, detail="Tu supermercado no está conectado con Siesa.")
    _plan_pago(cliente)
    if not siesa.lanzar(cliente.slug):
        raise HTTPException(status_code=409, detail="Ya hay una lectura de Siesa en curso: espera a que termine.")
    anotar(db, request, rol, "siesa.leer_ahora", entidad="siesa", entidad_id=cliente.slug, detalle="Leer ahora")
    db.commit()
    return {"empezo": True}


@rutas.get("/sedes")
def sedes(_rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    return siesa.sedes_y_centros(db)


@rutas.put("/sedes/{sede}")
def emparejar(sede: str, request: Request, rol: str = Depends(require_admin), cuerpo: Any = Depends(cuerpo_json),
              db: Session = Depends(get_db)):
    if not siesa.conectado(_cliente(request).slug):
        raise HTTPException(status_code=404, detail="Tu supermercado no está conectado con Siesa.")
    co = cuerpo.get("id_co") if isinstance(cuerpo, dict) else None
    if co is not None and not isinstance(co, str):
        raise HTTPException(status_code=422, detail="El centro de operación va como texto: \"001\".")
    try:
        r = siesa.emparejar(db, sede, co)
    except siesa.ErrorDeConexion as e:
        raise _http(e) from None
    anotar(db, request, rol, "siesa.sede", entidad="sede", entidad_id=r["sede"],
           detalle=(f"{r['sede']} con el centro de operación {r['id_co']}"
                    + (f" · {r.get('descripcion')}" if r.get("descripcion") else "")) if r["id_co"]
           else f"{r['sede']} sin centro de operación")
    db.commit()
    return r


@rutas.get("/compartidos")
def compartidos(_rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    return siesa.compartidos(db)


@rutas.put("/compartidos/{id_item}")
def decidir(id_item: str, request: Request, rol: str = Depends(require_admin), cuerpo: Any = Depends(cuerpo_json),
            db: Session = Depends(get_db)):
    if not siesa.conectado(_cliente(request).slug):
        raise HTTPException(status_code=404, detail="Tu supermercado no está conectado con Siesa.")
    decision = cuerpo.get("decision") if isinstance(cuerpo, dict) else None
    nit = cuerpo.get("nit") if isinstance(cuerpo, dict) else None
    try:
        r = siesa.decidir(db, id_item, decision, nit if isinstance(nit, str) else None, rol)
    except siesa.ErrorDeConexion as e:
        raise _http(e) from None
    que = f"cuenta para {r['proveedor']}" if r["decision"] == "cuenta" else "no cuenta para ningún contrato por %"
    anotar(db, request, rol, "siesa.compartido", entidad="producto", entidad_id=id_item,
           detalle=f"{r['nombre']} (ID {id_item} en Siesa): {que}")
    db.commit()
    return r


@rutas.get("/contratos")
def contratos(sede: Optional[str] = None, _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    return {"contratos": siesa.columna_de_contratos(db, sede)}
