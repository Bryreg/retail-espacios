"""Derechos del titular (Fase 3, Ley 1581/2012): export owner-only + solicitud
de supresión.

**Owner-only, definición ÚNICA usada acá** (contrato de la fase, [A]): JWT con
``sub`` + membresía ACTIVA con ``rol == "owner"`` sobre el cliente **del
pedido** (``cliente_del_pedido``), leída SIEMPRE con ``sesion_registro()`` --
nunca de la base de negocio. El rol ``admin`` del token NO alcanza: el owner
viaja como ``admin`` en el JWT desde la Fase 1 (spec, decisión 5), así que el
rol del TOKEN no distingue owner -- sólo la membresía lo dice. Consecuencia
directa: legado sin ``sub`` -> 403 (no hay con qué buscar membresía); una
cuenta real con membresía ``admin`` (no owner) -> 403; ``worker`` -> 403.

**Nada se borra nunca.** El export lee y la solicitud de supresión sólo
registra un pedido -- la ejecución real es MANUAL y fuera del sistema. Ningún
endpoint de este archivo escribe ni borra un solo dato de negocio.

**La frontera dura del export** (contrato [D]): sale sólo lo que se consulta
acá abajo -- ``Space``, ``SpaceLease``, ``Supplier`` y ``LayoutSnapshot`` de la
base DEL CLIENTE. Nunca se toca ``AuditEntry`` (bitácora, tiene IPs de
terceros), nunca ``AppConfig`` (guarda los hashes de las claves legadas), nunca
ninguna tabla de intentos ni ``estados_cliente``. No es una lista negra que
haya que mantener: es que el código de abajo simplemente no las consulta.

Router NUEVO, prefix ``/clientes`` -- mismo prefix que ``routers/alta.py``,
ambos con rutas literales (``/mi-export``, ``/solicitar-supresion``,
``/alta``), así que el orden entre los dos no cambia ningún resultado; se
declara antes en ``main.py`` porque así lo pide el contrato de esta fase.
"""
import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel

from app.auth import require_auth, sub_y_email_de_la_sesion
from app.services.bitacora import anotar, plural
from app.clientes import Cliente, cliente_del_pedido, sesion_de, sesion_registro
# Import a nivel de módulo: registra `solicitudes_supresion` y
# `export_attempts` en `Base.metadata` ANTES de que corra `create_all()` --
# mismo patrón que `plataforma_estado.py` con `models/plataforma.py`.
from app.fechas import hoy
from app.models.consentimiento import VERSION_POLITICA
from app.models.supresion import IntentoExport, SolicitudSupresion
# El default de `?meses=` del reporte de transparencia (Fase 7, Parte B): se
# importa de `plataforma_tendencia`, que es quien lo define, para que el
# horizonte por defecto de `/tendencia` y el de este endpoint no se puedan
# separar. `MESES_MAXIMO` se usa para validar `meses` ANTES de cobrar el
# freno de `/mi-reporte-plataforma` (ver el endpoint más abajo).
from app.plataforma_tendencia import MESES_DEFAULT, MESES_MAXIMO

router = APIRouter(prefix="/clientes", tags=["derechos"])

# Lo lee la persona en Ajustes › Cuenta (2026-11-20): decía «Solo el owner del
# cliente puede hacer esto», con la palabra técnica en inglés y «cliente» por
# supermercado. Las pruebas lo importan de acá, no lo copian.
MENSAJE_NO_OWNER = "Esto lo puede hacer sólo el dueño del supermercado, con su cuenta."

# 3 descargas por hora por usuario -- tabla propia (`export_attempts`), no
# contamina ningún otro freno del repo. Cuentan juntas las dos descargas
# completas: los datos del supermercado (`/mi-export`) y «Descargar mis datos»
# (`/auth/mis-datos`).
EXPORT_MAX_POR_HORA = 3
EXPORT_VENTANA_SEGUNDOS = 3600
# El reporte de transparencia cuenta APARTE (2026-11-22): compartía el cupo de
# 3 con las descargas y cada cambio de «Ventana» era un pedido, así que bajar
# los datos, bajar los propios y mirar el reporte dos veces dejaba a la dueña
# con una página vacía y «Ya descargaste tu export…» (no había descargado
# nada). Mirar no es descargar: un tope más alto, propio, que igual frena a un
# script que lo pide sin parar.
REPORTE_MAX_POR_HORA = 30
TIPO_DESCARGA = None
TIPO_REPORTE = "reporte"


# ─── Owner-only ────────────────────────────────────────────────────────────

def require_owner(
    request: Request,
    rol: str = Depends(require_auth),
    sub_email: tuple = Depends(sub_y_email_de_la_sesion),
    cliente: Cliente = Depends(cliente_del_pedido),
) -> tuple[Cliente, int, str]:
    """El cliente del pedido + quién es, sólo si es SU owner.

    Devuelve ``(cliente, usuario_id, email)`` -- lo que usan los dos endpoints
    de abajo. No mira ``rol`` (el del JWT) para nada: ese vale "admin" tanto
    para un owner como para un admin común (Fase 1, decisión 5), así que la
    única fuente de verdad es la membresía.
    """
    sub, email = sub_email
    if sub is None:
        # Legado (sin `sub`): no hay identidad de usuario contra la que buscar
        # una membresía. Nunca puede ser owner, por construcción.
        raise HTTPException(status_code=403, detail=MENSAJE_NO_OWNER)

    from app.models.identidad import Membresia

    reg = sesion_registro()
    try:
        membresia = (
            reg.query(Membresia)
            .filter(
                Membresia.usuario_id == sub,
                Membresia.cliente_slug == cliente.slug,
                Membresia.activo == True,  # noqa: E712
            )
            .first()
        )
    finally:
        reg.close()

    if membresia is None or membresia.rol != "owner":
        raise HTTPException(status_code=403, detail=MENSAJE_NO_OWNER)

    return cliente, sub, (email or "")


# ─── GET /clientes/mi-export ────────────────────────────────────────────────

def _hora_en_colombia(instante: datetime) -> str:
    """«4:05 p. m.»: la hora de Colombia, como se dice en la pantalla."""
    from app.fechas import ZONA_DEL_NEGOCIO

    local = instante.astimezone(ZONA_DEL_NEGOCIO)
    hora = local.hour % 12 or 12
    return f"{hora}:{local.minute:02d} {'a. m.' if local.hour < 12 else 'p. m.'}"


def _mensaje_de_freno(tipo: str | None, tope: int, desde: datetime) -> str:
    """Lo que lee la persona cuando llega al tope: qué hizo, cuántas veces, por
    qué hay un tope y desde qué hora puede de nuevo. Decía «Ya descargaste tu
    export el máximo de veces…», en inglés y aunque sólo hubiera mirado el
    reporte (2026-11-22)."""
    cuando = _hora_en_colombia(desde)
    if tipo == TIPO_REPORTE:
        return (
            f"Abriste el reporte de transparencia {tope} veces en la última hora, el máximo que "
            f"permite RECABRA para proteger la cuenta. Puedes volver a abrirlo desde las {cuando}."
        )
    return (
        f"Ya hiciste {tope} descargas de datos en la última hora (los del supermercado y los "
        f"tuyos cuentan juntas), el máximo que permite RECABRA para proteger la cuenta. "
        f"Puedes volver a descargar desde las {cuando}."
    )


def _chequear_y_anotar_freno_export(usuario_id: int, tipo: str | None = TIPO_DESCARGA) -> None:
    """429 si esta cuenta ya llegó al tope de la última hora para ese tipo de
    pedido: 3 descargas (``tipo`` None) o 30 aperturas del reporte."""
    tope = REPORTE_MAX_POR_HORA if tipo == TIPO_REPORTE else EXPORT_MAX_POR_HORA
    reg = sesion_registro()
    try:
        corte = datetime.now(timezone.utc) - timedelta(seconds=EXPORT_VENTANA_SEGUNDOS)
        # Barrer lo viejo acá evita una tarea aparte -- la tabla es diminuta,
        # mismo espíritu que `frenar_si_hay_muchos_fallos` en `routers/auth.py`.
        reg.query(IntentoExport).filter(IntentoExport.at < corte).delete(synchronize_session=False)
        reg.commit()

        mismo_tipo = (
            IntentoExport.tipo == tipo if tipo is not None else IntentoExport.tipo.is_(None)
        )
        previos = (
            reg.query(IntentoExport.at)
            .filter(IntentoExport.usuario_id == usuario_id, IntentoExport.at >= corte, mismo_tipo)
            .order_by(IntentoExport.at.asc())
            .all()
        )
        if len(previos) >= tope:
            # Se libera un lugar cuando el más viejo de los que cuentan cumple
            # la hora.
            primero = previos[len(previos) - tope][0]
            if primero.tzinfo is None:
                primero = primero.replace(tzinfo=timezone.utc)
            raise HTTPException(
                status_code=429,
                detail=_mensaje_de_freno(tipo, tope, primero + timedelta(seconds=EXPORT_VENTANA_SEGUNDOS)),
            )

        reg.add(IntentoExport(usuario_id=usuario_id, at=datetime.now(timezone.utc), tipo=tipo))
        reg.commit()
    finally:
        reg.close()


def _valor_status(status) -> str:
    return status.value if hasattr(status, "value") else str(status)


def _space_dict(s) -> dict:
    return {
        "id": s.id,
        "code": s.code,
        "svg_id": s.svg_id,
        "name": s.name,
        "zone": s.zone,
        "sede": s.sede,
        "area_m2": s.area_m2,
        "status": _valor_status(s.status),
        "notes": s.notes,
    }


def _lease_dict(lease) -> dict:
    # El owner es admin: acá NO se redacta plata (contrato [D]) -- a
    # diferencia de las respuestas normales de `spaces.py`, que sí lo hacen
    # para `worker`.
    return {
        "id": lease.id,
        "space_id": lease.space_id,
        "supplier_id": lease.supplier_id,
        "marca": lease.marca,
        "start_date": lease.start_date.isoformat() if lease.start_date else None,
        "end_date": lease.end_date.isoformat() if lease.end_date else None,
        "monthly_rent": lease.monthly_rent,
        "is_active": lease.is_active,
        "notes": lease.notes,
    }


def _fila_dict(fila) -> dict:
    """Una fila de las tablas de Vender (``models/vender.py``), columna por
    columna, con las fechas en ISO. Son tablas nuevas y chicas, de columnas
    planas: lo que se les agregue mañana sale solo, porque todo es negocio del
    cliente (precio, cobro por ventas, reservas) y el owner es admin."""
    fuera = {}
    for col in fila.__table__.columns:
        valor = getattr(fila, col.name)
        fuera[col.name] = valor.isoformat() if hasattr(valor, "isoformat") else valor
    return fuera


def _condiciones_comerciales(db) -> dict:
    """Lo que el rediseño de Vender guarda de cada contrato, tabla por tabla."""
    from app.models.vender import (
        CobroPorVenta, CondicionesDeContrato, ContratoReemplazado, CorteDeVenta, MontajePendiente, PrecioDeReserva,
        ReservaDeEspacio,
    )

    tablas = (CondicionesDeContrato, PrecioDeReserva, CobroPorVenta, CorteDeVenta, MontajePendiente,
              ReservaDeEspacio, ContratoReemplazado)
    return {
        t.__tablename__: [_fila_dict(f) for f in db.query(t).all()]
        for t in tablas
    }


def _supplier_dict(sup) -> dict:
    return {
        "id": sup.id,
        "name": sup.name,
        "contact_name": sup.contact_name,
        "phone": sup.phone,
        "email": sup.email,
        "notes": sup.notes,
    }


@router.get("/mi-export")
def mi_export(request: Request, dueno: tuple = Depends(require_owner)):
    """El JSON completo de los datos de negocio del cliente del owner.

    Freno: 3 por hora por ``usuario_id``. Frontera dura, ver el docstring del
    módulo -- lo único que se consulta es lo de abajo, nada más.
    """
    from app.models.models import LayoutSnapshot, Space, SpaceLease, Supplier

    cliente, usuario_id, _email = dueno
    _chequear_y_anotar_freno_export(usuario_id)

    db = sesion_de(cliente)
    try:
        spaces = [_space_dict(s) for s in db.query(Space).order_by(Space.id).all()]
        leases = [_lease_dict(l) for l in db.query(SpaceLease).order_by(SpaceLease.id).all()]
        suppliers = [_supplier_dict(s) for s in db.query(Supplier).order_by(Supplier.id).all()]
        condiciones = _condiciones_comerciales(db)

        layouts: dict = {}
        for snap in db.query(LayoutSnapshot).order_by(LayoutSnapshot.sede).all():
            try:
                layouts[snap.sede] = json.loads(snap.fixtures_json or "[]")
            except (TypeError, ValueError):
                # Un JSON corrupto no puede tirar abajo todo el export -- se
                # entrega la crudeza en vez de nada, y no se inventa un dato.
                layouts[snap.sede] = snap.fixtures_json
        # La bitácora del supermercado (2026-11-22): bajar todos los datos no
        # dejaba rastro. Va con la sesión del dueño (su correo lo agrega
        # `anotar`).
        anotar(db, request, "admin", "datos.descarga", entidad="cliente",
               detalle=f"{plural(len(leases), 'contrato', 'contratos')} · "
                       f"{plural(len(suppliers), 'proveedor', 'proveedores')}")
        db.commit()
    finally:
        db.close()

    payload = {
        "cliente": {"slug": cliente.slug, "nombre": cliente.nombre},
        "generado_en": datetime.now(timezone.utc).isoformat(),
        "version_politica": VERSION_POLITICA,
        "spaces": spaces,
        "leases": leases,
        "suppliers": suppliers,
        "layouts": layouts,
        # Cómo se escribió el precio, el de las reservas, el cobro por ventas
        # con sus cortes, los montajes que esperan zona y las reservas de
        # espacio (`models/vender.py`).
        "condiciones_comerciales": condiciones,
    }

    nombre_archivo = f"recabra-export-{cliente.slug}-{hoy().isoformat()}.json"
    return Response(
        content=json.dumps(payload, ensure_ascii=False),
        media_type="application/json",
        headers={"Content-Disposition": f'attachment; filename="{nombre_archivo}"'},
    )


# ─── POST /clientes/solicitar-supresion ─────────────────────────────────────

class SolicitarSupresionIn(BaseModel):
    motivo: Optional[str] = None


def _solicitud_dict(fila: SolicitudSupresion) -> dict:
    return {
        "id": fila.id,
        "cliente_slug": fila.cliente_slug,
        "usuario_id": fila.usuario_id,
        "email": fila.email,
        "motivo": fila.motivo,
        "estado": fila.estado,
        "creado_en": fila.creado_en,
        "atendido_en": fila.atendido_en,
        "atendido_por": fila.atendido_por,
        "nota": fila.nota,
    }


@router.post("/solicitar-supresion", status_code=201)
def solicitar_supresion(
    payload: SolicitarSupresionIn, request: Request, dueno: tuple = Depends(require_owner),
):
    """El owner PIDE la supresión de su cliente -- no se borra nada acá.

    Una PENDIENTE por cliente a la vez: reintentar con otro motivo mientras la
    primera sigue sin atender no abre una segunda cola -- 409.
    """
    cliente, usuario_id, email = dueno

    reg = sesion_registro()
    try:
        ya_pendiente = (
            reg.query(SolicitudSupresion)
            .filter(
                SolicitudSupresion.cliente_slug == cliente.slug,
                SolicitudSupresion.estado == "pendiente",
            )
            .first()
        )
        if ya_pendiente is not None:
            raise HTTPException(
                status_code=409,
                detail="Ya hay una solicitud de supresión pendiente para este supermercado: RECABRA la está revisando.",
            )

        motivo = (payload.motivo or "").strip() or None
        fila = SolicitudSupresion(
            cliente_slug=cliente.slug,
            usuario_id=usuario_id,
            email=email,
            motivo=motivo,
            estado="pendiente",
            creado_en=datetime.now(timezone.utc),
        )
        reg.add(fila)
        reg.commit()
        salida = _solicitud_dict(fila)
    finally:
        reg.close()
    # Y en la bitácora del supermercado (2026-11-22), con su propio commit: la
    # solicitud ya está en el registro. El motivo no va (es texto libre).
    db = sesion_de(cliente)
    try:
        anotar(db, request, "admin", "supresion.solicitud", entidad="cliente",
               detalle=f"Solicitud n.º {salida['id']}")
        db.commit()
    finally:
        db.close()
    return salida


# ─── GET /clientes/mi-reporte-plataforma ────────────────────────────────────
#
# Ruta LITERAL más, en el mismo prefix que ``/mi-export`` y
# ``/solicitar-supresion`` -- mismo comentario de siempre sobre el orden entre
# routers (no choca con nada de ``routers/alta.py``).

@router.get("/mi-reporte-plataforma")
def mi_reporte_plataforma(meses: int = MESES_DEFAULT, dueno: tuple = Depends(require_owner)):
    """El reporte de transparencia (Fase 7, Parte B) del cliente del owner.

    ``?meses=N`` (default 12, 1..24) -- 422 si se sale de rango. El slug
    NUNCA sale de un parámetro: sale de ``cliente_del_pedido`` a través de
    ``require_owner``, así que un owner sólo puede pedir el reporte de SU
    propio cliente, nunca el de otro (contrato [A] de este módulo).

    **La validación de ``meses`` va ANTES del freno.** Se chequea
    ``1 <= meses <= MESES_MAXIMO`` y se responde 422 ANTES de tocar
    ``_chequear_y_anotar_freno_export``: un pedido inválido (que de todos
    modos iba a terminar en 422 dentro de ``armar_reporte``) nunca puede
    consumir cupo del propio titular -- tres ``meses=0`` seguidos no pueden
    dejarlo sin poder ejercer su derecho de acceso durante una hora.

    **Freno propio, de 30 por hora** (2026-11-22; era el MISMO de 3 que
    ``/mi-export``): la misma tabla ``export_attempts``, con ``tipo =
    "reporte"`` (migración ``0003``). Compartido, mirar el reporte y cambiar la
    ventana gastaba el cupo de las descargas y la pantalla decía «Ya
    descargaste tu export…» sin haber descargado nada. El reporte es un
    resumen, no la base entera: 30 por hora alcanza para leerlo con calma y
    sigue frenando a un script que lo pide sin parar.

    **No anota bitácora.** ``bitacora_plataforma`` registra accesos DEL
    OPERADOR a datos de negocio de un cliente -- esto es al revés: el DUEÑO
    mirando sus propios datos. Anotarlo acá sería registrar que alguien miró
    lo suyo, que no es lo que la bitácora existe para constatar.
    """
    from app.plataforma_reporte import ClienteDesconocido, MesesInvalidos, armar_reporte

    cliente, usuario_id, _email = dueno

    if not (1 <= meses <= MESES_MAXIMO):
        raise HTTPException(status_code=422, detail=f"Los meses van de 1 a {MESES_MAXIMO}.")

    _chequear_y_anotar_freno_export(usuario_id, TIPO_REPORTE)

    try:
        # Sin los accesos del operador (decisión del dueño, 2026-11-25): el
        # registro se sigue guardando, pero es sólo de RECABRA.
        return armar_reporte(cliente.slug, meses, con_accesos=False)
    except MesesInvalidos as e:
        # Red de seguridad: `armar_reporte` valida `meses` de nuevo (y valida
        # otras formas inválidas, como un `meses` no convertible a int que
        # FastAPI ya habría rechazado con 422 antes de llegar acá). No se
        # borra el except sólo porque el chequeo de arriba ya cubre el caso
        # común.
        raise HTTPException(status_code=422, detail=str(e)) from e
    except ClienteDesconocido as e:
        # No debería poder pasar -- `cliente` ya vino resuelto por
        # `cliente_del_pedido`/`require_owner` -- pero si el registro
        # cambiara debajo de la sesión, el mismo texto fijo que en
        # `/plataforma/tendencia` y sin filtrar nada del driver.
        raise HTTPException(status_code=404, detail="No hay un cliente con ese código.") from e
