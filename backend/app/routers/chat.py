"""El chat de servicio al cliente (2026-11-25). La lógica, en
``services/chat_de_servicio.py``; acá sólo las puertas.

Del supermercado (sólo el DUEÑO: ``require_owner``, la membresía ``owner``;
un administrador o un trabajador recibe 403). Exentas del corte por estado de
cuenta (``clientes._EXENTOS_PARA_PONERSE_AL_DIA``): en sólo lectura o
suspendida es justo cuando hay que mandar el comprobante.

* ``GET  /api/clientes/mi-chat`` — la conversación (queda leída).
* ``GET  /api/clientes/mi-chat/sin-leer`` — cuántas respuestas sin leer.
* ``POST /api/clientes/mi-chat/mensajes`` — un mensaje (formulario: ``texto``,
  ``factura_id`` opcional, ``archivo`` opcional).
* ``GET  /api/clientes/mi-chat/adjuntos/{id}`` — un adjunto de SU conversación.

De la consola (``require_operador``, bajo ``/api/plataforma``):

* ``GET  /api/plataforma/mensajes/resumen`` — cuántas sin leer y abiertas.
* ``GET  /api/plataforma/mensajes`` — la bandeja (constancia ``mensajes``).
* ``GET  /api/plataforma/mensajes/adjuntos/{id}`` — un adjunto (constancia).
* ``GET  /api/plataforma/mensajes/{slug}`` — la conversación y su contexto
  (constancia ``mensajes_cliente``).
* ``POST /api/plataforma/mensajes/{slug}`` — responder (constancia).
* ``POST /api/plataforma/mensajes/{slug}/resuelto`` — «Marcar resuelto».

Con el chat apagado (``CHAT_DE_SERVICIO`` sin encender) todas contestan 404 a
cualquier sesión válida, antes de mirar el rol: no existen. Sin sesión, el 401
de siempre.
"""
from typing import Optional
from urllib.parse import quote

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Response, UploadFile
from sqlalchemy.orm import Session

from app.auth import require_auth
from app.database import get_db
from app.routers.derechos import require_owner
from app.routers.plataforma import require_operador
from app.services import chat_de_servicio as servicio
from app.services.subidas import leer_con_tope


def exige_encendido(_rol: str = Depends(require_auth)) -> None:
    """Apagado, 404 a toda sesión válida (dueño, administrador, trabajador,
    operadora): la ruta no existe. Va DESPUÉS de comprobar la sesión —un token
    vencido o de otro uso, como el enlace de montaje, recibe el 401 de
    siempre (`test_montaje_enlace`)— y ANTES de mirar el rol."""
    if not servicio.encendido():
        raise HTTPException(status_code=404, detail="Not Found")


router = APIRouter(tags=["chat de servicio"], dependencies=[Depends(exige_encendido)])
#: Las dos rutas LITERALES de la consola van en un router aparte, incluido
#: ANTES que el de plataforma: en `/api/plataforma` las literales se declaran
#: antes que las paramétricas (`test_d42`), y las paramétricas del chat van
#: después de `/tendencia` (`test_t27`), en `router`, incluido después.
router_consola_literal = APIRouter(tags=["chat de servicio"], dependencies=[Depends(exige_encendido)])


def _chat(hacer):
    try:
        return hacer()
    except servicio.ErrorDeChat as e:
        raise HTTPException(status_code=e.status, detail=str(e)) from e


async def _leer(archivo: Optional[UploadFile]):
    if archivo is None or not (archivo.filename or "").strip():
        return None
    datos = await leer_con_tope(archivo, servicio.TOPE_ADJUNTO, "El archivo pesa más de 5 MB.")
    return datos, archivo.filename


def _entregar(adjunto) -> Response:
    """Siempre como DESCARGA, con el tipo comprobado al subirlo y ``nosniff``
    (la CSP de siempre la pone ``main.cabeceras_de_seguridad``)."""
    ascii_ = adjunto.nombre.encode("ascii", "replace").decode("ascii").replace("?", "_").replace('"', "_")
    return Response(
        content=adjunto.datos,
        media_type=adjunto.tipo,
        headers={
            "Content-Disposition": f"attachment; filename=\"{ascii_}\"; filename*=UTF-8''{quote(adjunto.nombre)}",
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


# ─── El supermercado (sólo el dueño) ─────────────────────────────────────────

@router.get("/clientes/mi-chat/sin-leer")
def mi_chat_sin_leer(duena: tuple = Depends(require_owner)):
    cliente, _usuario_id, _email = duena
    return servicio.sin_leer_del_cliente(cliente)


@router.get("/clientes/mi-chat/adjuntos/{adjunto_id}")
def mi_chat_adjunto(adjunto_id: int, duena: tuple = Depends(require_owner)):
    cliente, _usuario_id, _email = duena
    return _entregar(_chat(lambda: servicio.adjunto_del_cliente(cliente, adjunto_id)))


@router.get("/clientes/mi-chat")
def mi_chat(duena: tuple = Depends(require_owner)):
    cliente, usuario_id, _email = duena
    return servicio.chat_del_cliente(cliente, usuario_id)


@router.post("/clientes/mi-chat/mensajes")
async def mi_chat_escribir(
    tareas: BackgroundTasks,
    texto: str = Form(""),
    factura_id: Optional[int] = Form(None),
    archivo: Optional[UploadFile] = File(None),
    duena: tuple = Depends(require_owner),
    db: Session = Depends(get_db),
):
    from starlette.concurrency import run_in_threadpool

    from app.plataforma_estado import correos_de_operador
    from app.services.cola_de_correos import encolar_correo

    cliente, usuario_id, _email = duena
    adjunto = await _leer(archivo)
    mensaje, toca = await run_in_threadpool(
        lambda: _chat(lambda: servicio.escribir_del_cliente(cliente, usuario_id, texto, factura_id, adjunto))
    )
    destino = correos_de_operador()
    if toca and destino:
        asunto, html = servicio.correo_a_recabra(cliente.nombre, cliente.slug, adjunto is not None)
        encolar_correo(tareas, db, None, destino, asunto, html)
    return mensaje


# ─── La consola de la operadora ──────────────────────────────────────────────

@router_consola_literal.get("/plataforma/mensajes/resumen")
def consola_resumen(email: str = Depends(require_operador)):
    return servicio.resumen_para_la_consola()


@router_consola_literal.get("/plataforma/mensajes")
def consola_bandeja(email: str = Depends(require_operador)):
    from app.plataforma_metricas import periodo_actual

    cuerpo = servicio.bandeja()
    servicio.anotar_lectura(email, "mensajes", periodo_actual())
    return cuerpo


@router.get("/plataforma/mensajes/adjuntos/{adjunto_id}")
def consola_adjunto(adjunto_id: int, email: str = Depends(require_operador)):
    from app.plataforma_metricas import periodo_actual

    adjunto = _chat(lambda: servicio.adjunto_para_la_consola(adjunto_id))
    servicio.anotar_lectura(email, "mensajes_cliente", f"{adjunto.cliente_slug}:{periodo_actual()}")
    return _entregar(adjunto)


@router.get("/plataforma/mensajes/{slug}")
def consola_conversacion(slug: str, email: str = Depends(require_operador)):
    from app.plataforma_metricas import periodo_actual

    cuerpo = _chat(lambda: servicio.conversacion_para_la_consola(slug))
    servicio.anotar_lectura(email, "mensajes_cliente", f"{cuerpo['slug']}:{periodo_actual()}")
    return cuerpo


@router.post("/plataforma/mensajes/{slug}")
async def consola_responder(
    slug: str,
    tareas: BackgroundTasks,
    texto: str = Form(""),
    archivo: Optional[UploadFile] = File(None),
    email: str = Depends(require_operador),
):
    from starlette.concurrency import run_in_threadpool

    from app.clientes import buscar, motor_de
    from app.plataforma_metricas import periodo_actual
    from app.routers.plataforma import _anotar_consulta
    from app.services.cola_de_correos import encolar_en_motor

    adjunto = await _leer(archivo)
    mensaje, destinos, toca = await run_in_threadpool(
        lambda: _chat(lambda: servicio.responder(slug, email, texto, adjunto))
    )
    slug_real = (slug or "").strip().lower()
    _anotar_consulta(email, "mensaje_respuesta", f"{slug_real}:{periodo_actual()}")
    if toca and destinos:
        cliente = buscar(slug_real)
        if cliente is not None:
            asunto, html = servicio.correo_al_cliente(cliente.nombre)
            encolar_en_motor(tareas, motor_de(cliente), None, destinos, asunto, html)
    return mensaje


@router.post("/plataforma/mensajes/{slug}/resuelto")
def consola_resuelto(slug: str, email: str = Depends(require_operador)):
    from app.plataforma_metricas import periodo_actual
    from app.routers.plataforma import _anotar_consulta

    cuerpo = _chat(lambda: servicio.marcar_resuelta(slug, email))
    _anotar_consulta(email, "mensaje_resuelto", f"{cuerpo['slug']}:{periodo_actual()}")
    return cuerpo
