"""El chat de servicio al cliente de RECABRA (decisión del dueño, 2026-11-25).

La dueña o el dueño del supermercado (membresía ``owner``, nunca un
administrador ni un trabajador) escribe desde el botón «Ayuda» de la app; la
operadora responde desde la consola (Mensajes). Sirve, sobre todo, para mandar
el comprobante de una transferencia: un mensaje puede ir asociado a la cuenta de
cobro pendiente y llevar UN adjunto (PDF o imagen, hasta 5 MB).

── El interruptor ─────────────────────────────────────────────────────────────

Todo queda APAGADO salvo que ``CHAT_DE_SERVICIO`` valga ``1``, ``true``, ``si``,
``sí`` u ``on``. Apagado, la app y la consola son exactamente las de antes y
todas las rutas del chat contestan 404. Se enciende cuando la política de datos
publicada diga qué se guarda del chat y de los adjuntos.

── Sin tiempo real ────────────────────────────────────────────────────────────

Nada de WebSocket: el panel abierto pregunta cada ~15 s y el botón «Ayuda»
pregunta, con poca frecuencia, si hay algo sin leer. Un solo proceso alcanza.

── Lo que se cuida ────────────────────────────────────────────────────────────

* **Aislamiento**: todo se busca por el cliente de la sesión y su fundación
  (``cliente_creado``). Un adjunto de otro supermercado da el mismo 404 que uno
  que no existe.
* **Adjuntos**: el tipo sale de los bytes (``tipo_por_contenido``), nunca de la
  extensión ni de la cabecera del navegador; el nombre se sanea y lleva la
  extensión del tipo verdadero. Se sirven siempre como descarga
  (``Content-Disposition: attachment``) y con ``nosniff``: un HTML disfrazado
  de PDF ni siquiera entra.
* **Freno**: ``MENSAJES_POR_HORA`` mensajes y ``ADJUNTOS_POR_HORA`` adjuntos por
  supermercado y por hora (429), contando filas como el pago en línea.
* **Correos** (por la cola de correos, sin el texto del mensaje, sin el
  adjunto y sin datos bancarios): al escribir el supermercado, a quienes operan
  la plataforma; al responder RECABRA, a los dueños. A lo sumo uno por
  conversación cada ``MINUTOS_ENTRE_CORREOS`` en cada sentido (un UPDATE
  condicionado: dos mensajes a la vez no mandan dos correos).
* **Constancia**: lo que lee la operadora de un supermercado queda en
  ``bitacora_plataforma`` (llega al reporte de transparencia de ese cliente).
  Como el panel abierto vuelve a preguntar cada pocos segundos, la misma
  lectura se anota una vez cada ``MINUTOS_ENTRE_CONSTANCIAS``.
* **Borrado**: al borrar el supermercado se borra todo (``olvidar_cliente``).
"""
from __future__ import annotations

import logging
import os
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from html import escape

log = logging.getLogger("recabra.chat")

VALORES_ENCENDIDO = frozenset({"1", "true", "si", "sí", "on"})
#: El tope de un adjunto, en bytes.
TOPE_ADJUNTO = 5 * 1024 * 1024
TOPE_TEXTO = 4000
MENSAJES_POR_HORA = 30
ADJUNTOS_POR_HORA = 10
MINUTOS_ENTRE_CORREOS = 30
MINUTOS_ENTRE_CONSTANCIAS = 10
#: Cuántos mensajes trae una lectura (los últimos).
MENSAJES_POR_LECTURA = 200

HORARIO = "Respondemos de lunes a viernes, de 8:00 a. m. a 5:00 p. m."
NO_EXISTE = "Not Found"

#: Los tipos que se aceptan: el MIME y la extensión con que se guarda.
TIPOS = {
    "application/pdf": "pdf",
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}


class ErrorDeChat(Exception):
    """El texto va tal cual al ``detail``."""

    status = 422


class NoExiste(ErrorDeChat):
    status = 404


class Demasiados(ErrorDeChat):
    status = 429


class Demasiado(ErrorDeChat):
    status = 413


# ─── El interruptor ──────────────────────────────────────────────────────────

def encendido() -> bool:
    return (os.getenv("CHAT_DE_SERVICIO") or "").strip().lower() in VALORES_ENCENDIDO


# ─── Adjuntos ────────────────────────────────────────────────────────────────

def tipo_por_contenido(datos: bytes) -> str | None:
    """El tipo VERDADERO del archivo, por sus primeros bytes («bytes mágicos»).
    ``None`` si no es un PDF, un JPG, un PNG ni un WEBP."""
    if not datos:
        return None
    if datos.startswith(b"%PDF-"):
        return "application/pdf"
    if datos.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if datos.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if len(datos) >= 12 and datos[:4] == b"RIFF" and datos[8:12] == b"WEBP":
        return "image/webp"
    return None


_NO_PERMITIDO = re.compile(r"[^\w .,()\-]+", re.UNICODE)


def nombre_saneado(nombre: str | None, tipo: str) -> str:
    """Sólo el nombre (sin carpetas), sin caracteres de control ni símbolos
    raros, de a lo sumo 80 letras, y con la extensión del tipo verdadero."""
    crudo = unicodedata.normalize("NFC", (nombre or "").replace("\\", "/").split("/")[-1])
    crudo = "".join(c for c in crudo if unicodedata.category(c)[0] != "C")
    base = crudo.rsplit(".", 1)[0] if "." in crudo else crudo
    base = _NO_PERMITIDO.sub("", base).strip(" .-")
    base = re.sub(r"\s+", " ", base)[:80].strip(" .-") or "adjunto"
    return f"{base}.{TIPOS[tipo]}"


def validar_adjunto(datos: bytes, nombre: str | None) -> tuple[str, str]:
    """``(tipo, nombre saneado)`` o un 422 que se lee."""
    if len(datos) > TOPE_ADJUNTO:
        raise Demasiado("El archivo pesa más de 5 MB.")
    tipo = tipo_por_contenido(datos)
    if tipo is None:
        raise ErrorDeChat("Sólo se pueden adjuntar archivos PDF o imágenes JPG, PNG o WEBP.")
    return tipo, nombre_saneado(nombre, tipo)


# ─── Utilidades ──────────────────────────────────────────────────────────────

def _ahora() -> datetime:
    return datetime.now(timezone.utc)


def _como_utc(instante):
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def _iso(instante) -> str | None:
    utc = _como_utc(instante)
    return utc.isoformat() if utc is not None else None


def _texto(texto: str | None) -> str:
    limpio = (texto or "").replace("\r\n", "\n").strip()
    limpio = "".join(c for c in limpio if c in "\n\t" or unicodedata.category(c)[0] != "C")
    if len(limpio) > TOPE_TEXTO:
        raise ErrorDeChat(f"El mensaje es muy largo: a lo sumo {TOPE_TEXTO} caracteres.")
    return limpio


def _cliente(reg, slug: str):
    from app.models.models import ClienteRow

    return reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()


def _misma_fundacion(conv, cliente) -> bool:
    a, b = _como_utc(conv.cliente_creado), _como_utc(getattr(cliente, "creado", None))
    if a is None or b is None:
        return a is None and b is None
    return abs((a - b).total_seconds()) < 1


def _conversacion(reg, cliente, *, crear: bool = False):
    """La conversación de ESTA fundación del cliente (o ``None``)."""
    from sqlalchemy.exc import IntegrityError

    from app.models.chat import ConversacionDeServicio

    if not hasattr(cliente, "creado"):
        # El `Cliente` de la sesión no trae la fundación: la fila del registro, sí.
        cliente = _cliente(reg, cliente.slug)
        if cliente is None:
            return None
    candidatas = (
        reg.query(ConversacionDeServicio)
        .filter(ConversacionDeServicio.cliente_slug == cliente.slug)
        .order_by(ConversacionDeServicio.id.desc())
        .all()
    )
    for c in candidatas:
        if _misma_fundacion(c, cliente):
            return c
    if not crear:
        return None
    nueva = ConversacionDeServicio(cliente_slug=cliente.slug, cliente_creado=cliente.creado, estado="abierta",
                                   creada_en=_ahora(), leido_cliente_hasta=0, leido_recabra_hasta=0)
    reg.add(nueva)
    try:
        reg.commit()
    except IntegrityError:
        # Dos primeros mensajes a la vez: gana uno y el otro usa la suya.
        reg.rollback()
        return _conversacion(reg, cliente, crear=False)
    return nueva


def _facturas_validas(reg, slug: str) -> dict[int, str | None]:
    """{id: número} de las cuentas de cobro de la suscripción de HOY del
    cliente: una de otra suscripción (de otro, o de un cliente borrado con el
    mismo código) no existe para éste."""
    from app.models.cobro import FacturaCobro, Suscripcion

    sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
    if sus is None:
        return {}
    return {f.id: f.numero for f in reg.query(FacturaCobro).filter(FacturaCobro.suscripcion_id == sus.id).all()}


def _mensajes(reg, conv, *, para: str, usuario_id: int | None = None) -> list[dict]:
    """Los últimos mensajes, como los ve ``para`` (``cliente`` o ``recabra``).
    Al supermercado nunca le llega quién de RECABRA respondió."""
    from sqlalchemy.orm import defer

    from app.models.chat import AdjuntoDeServicio, MensajeDeServicio

    filas = (
        reg.query(MensajeDeServicio)
        .filter(MensajeDeServicio.conversacion_id == conv.id)
        .order_by(MensajeDeServicio.id.desc())
        .limit(MENSAJES_POR_LECTURA)
        .all()
    )
    filas.reverse()
    ids = [m.id for m in filas]
    adjuntos = {}
    if ids:
        for a in (
            reg.query(AdjuntoDeServicio).options(defer(AdjuntoDeServicio.datos))
            .filter(AdjuntoDeServicio.mensaje_id.in_(ids)).all()
        ):
            adjuntos[a.mensaje_id] = {"id": a.id, "nombre": a.nombre, "tipo": a.tipo, "tamano": a.tamano}
    numeros = _facturas_validas(reg, conv.cliente_slug)
    salida = []
    for m in filas:
        fila = {
            "id": m.id,
            "autor": m.autor,
            "texto": m.texto or "",
            "creado_en": _iso(m.creado_en),
            "adjunto": adjuntos.get(m.id),
            "factura": ({"id": m.factura_id, "numero": numeros.get(m.factura_id)}
                        if m.factura_id is not None and m.factura_id in numeros else None),
        }
        if para == "cliente":
            fila["propio"] = m.autor == "cliente" and usuario_id is not None and m.usuario_id == usuario_id
            if m.autor == "cliente":
                fila["leido"] = m.id <= (conv.leido_recabra_hasta or 0)
        else:
            fila["leido"] = m.id <= (conv.leido_cliente_hasta or 0) if m.autor == "recabra" else None
        salida.append(fila)
    return salida


def _sin_leer(reg, conv, *, para: str) -> int:
    from app.models.chat import MensajeDeServicio

    if conv is None:
        return 0
    de = "recabra" if para == "cliente" else "cliente"
    hasta = conv.leido_cliente_hasta if para == "cliente" else conv.leido_recabra_hasta
    return (
        reg.query(MensajeDeServicio.id)
        .filter(MensajeDeServicio.conversacion_id == conv.id, MensajeDeServicio.autor == de,
                MensajeDeServicio.id > (hasta or 0))
        .count()
    )


def _ultimo_id(reg, conv) -> int:
    from sqlalchemy import func

    from app.models.chat import MensajeDeServicio

    return reg.query(func.max(MensajeDeServicio.id)).filter(MensajeDeServicio.conversacion_id == conv.id).scalar() or 0


def _frenar(reg, slug: str, *, con_adjunto: bool) -> None:
    """``MENSAJES_POR_HORA`` mensajes y ``ADJUNTOS_POR_HORA`` adjuntos del
    supermercado por hora. Lo que responde RECABRA no cuenta."""
    from app.models.chat import AdjuntoDeServicio, MensajeDeServicio

    desde = _ahora() - timedelta(hours=1)
    n = (
        reg.query(MensajeDeServicio.id)
        .filter(MensajeDeServicio.cliente_slug == slug, MensajeDeServicio.autor == "cliente",
                MensajeDeServicio.creado_en >= desde)
        .count()
    )
    if n >= MENSAJES_POR_HORA:
        raise Demasiados("Mandaste muchos mensajes en la última hora. Espera un rato y vuelve a escribir.")
    if con_adjunto:
        a = (
            reg.query(AdjuntoDeServicio.id)
            .join(MensajeDeServicio, MensajeDeServicio.id == AdjuntoDeServicio.mensaje_id)
            .filter(AdjuntoDeServicio.cliente_slug == slug, MensajeDeServicio.autor == "cliente",
                    AdjuntoDeServicio.creado_en >= desde)
            .count()
        )
        if a >= ADJUNTOS_POR_HORA:
            raise Demasiados("Adjuntaste muchos archivos en la última hora. Espera un rato y vuelve a intentar.")


def _guardar(reg, conv, *, autor: str, texto: str, usuario_id=None, operadora=None, factura_id=None,
             adjunto: tuple[bytes, str, str] | None = None):
    from app.models.chat import AdjuntoDeServicio, MensajeDeServicio

    ahora = _ahora()
    m = MensajeDeServicio(conversacion_id=conv.id, cliente_slug=conv.cliente_slug, autor=autor, texto=texto,
                          usuario_id=usuario_id, operadora=operadora, factura_id=factura_id, creado_en=ahora)
    reg.add(m)
    reg.flush()
    if adjunto is not None:
        datos, tipo, nombre = adjunto
        reg.add(AdjuntoDeServicio(mensaje_id=m.id, cliente_slug=conv.cliente_slug, nombre=nombre, tipo=tipo,
                                  tamano=len(datos), datos=datos, creado_en=ahora))
    conv.ultimo_mensaje_en = ahora
    if autor == "cliente":
        # Un mensaje nuevo del supermercado reabre lo resuelto.
        conv.estado = "abierta"
        conv.resuelta_en = None
        conv.resuelta_por = None
        conv.leido_cliente_hasta = max(conv.leido_cliente_hasta or 0, m.id)
    else:
        conv.leido_recabra_hasta = max(conv.leido_recabra_hasta or 0, m.id)
    reg.commit()
    return m


def _toca_correo(reg, conv_id: int, columna: str) -> bool:
    """El freno de los correos: marca la conversación y dice si ESTE llamado
    ganó el turno (a lo sumo uno cada ``MINUTOS_ENTRE_CORREOS``)."""
    from sqlalchemy import or_, update

    from app.models.chat import ConversacionDeServicio

    col = getattr(ConversacionDeServicio, columna)
    ahora = _ahora()
    hecho = reg.execute(
        update(ConversacionDeServicio)
        .where(ConversacionDeServicio.id == conv_id,
               or_(col.is_(None), col < ahora - timedelta(minutes=MINUTOS_ENTRE_CORREOS)))
        .values({columna: ahora})
        .execution_options(synchronize_session=False)
    )
    reg.commit()
    return hecho.rowcount == 1


# ─── Lo que ve y hace el dueño ───────────────────────────────────────────────

def sin_leer_del_cliente(cliente) -> dict:
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        return {"sin_leer": _sin_leer(reg, _conversacion(reg, cliente), para="cliente")}
    finally:
        reg.close()


def chat_del_cliente(cliente, usuario_id: int) -> dict:
    """La conversación, vista por el dueño. Queda leído lo que respondió RECABRA."""
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        conv = _conversacion(reg, cliente)
        if conv is None:
            return {"horario": HORARIO, "estado": None, "mensajes": [], "sin_leer": 0}
        ultimo = _ultimo_id(reg, conv)
        if ultimo > (conv.leido_cliente_hasta or 0):
            conv.leido_cliente_hasta = ultimo
            reg.commit()
        return {
            "horario": HORARIO,
            "estado": conv.estado,
            "mensajes": _mensajes(reg, conv, para="cliente", usuario_id=usuario_id),
            "sin_leer": 0,
        }
    finally:
        reg.close()


def escribir_del_cliente(cliente, usuario_id: int, texto: str | None, factura_id: int | None,
                         adjunto: tuple[bytes, str | None] | None) -> tuple[dict, bool]:
    """Guarda el mensaje del dueño. Devuelve ``(mensaje, toca_avisar)``:
    ``toca_avisar`` si a la operadora le corresponde un correo (el freno)."""
    from app.clientes import sesion_registro

    limpio = _texto(texto)
    validado = None
    if adjunto is not None:
        datos, nombre = adjunto
        tipo, nombre_ok = validar_adjunto(datos, nombre)
        validado = (datos, tipo, nombre_ok)
    if not limpio and validado is None:
        raise ErrorDeChat("Escribe un mensaje o adjunta un archivo.")
    reg = sesion_registro()
    try:
        if factura_id is not None and factura_id not in _facturas_validas(reg, cliente.slug):
            raise NoExiste("No hay una cuenta de cobro con ese número.")
        _frenar(reg, cliente.slug, con_adjunto=validado is not None)
        conv = _conversacion(reg, cliente, crear=True)
        m = _guardar(reg, conv, autor="cliente", texto=limpio, usuario_id=usuario_id, factura_id=factura_id,
                     adjunto=validado)
        toca = _toca_correo(reg, conv.id, "correo_a_recabra_en")
        uno = next(x for x in _mensajes(reg, conv, para="cliente", usuario_id=usuario_id) if x["id"] == m.id)
        return uno, toca
    finally:
        reg.close()


def adjunto_del_cliente(cliente, adjunto_id: int):
    """El adjunto, sólo si es de la conversación de ESTE supermercado."""
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        conv = _conversacion(reg, cliente)
        if conv is None:
            raise NoExiste(NO_EXISTE)
        return _adjunto_de(reg, conv, adjunto_id)
    finally:
        reg.close()


def _adjunto_de(reg, conv, adjunto_id: int):
    from app.models.chat import AdjuntoDeServicio, MensajeDeServicio

    fila = (
        reg.query(AdjuntoDeServicio)
        .join(MensajeDeServicio, MensajeDeServicio.id == AdjuntoDeServicio.mensaje_id)
        .filter(AdjuntoDeServicio.id == adjunto_id, MensajeDeServicio.conversacion_id == conv.id)
        .first()
    )
    if fila is None:
        raise NoExiste(NO_EXISTE)
    reg.expunge(fila)
    return fila


# ─── La consola de la operadora ──────────────────────────────────────────────

def resumen_para_la_consola() -> dict:
    """Sólo cuántas: sin nombres ni textos (no necesita constancia)."""
    from sqlalchemy import func

    from app.clientes import sesion_registro
    from app.models.chat import ConversacionDeServicio, MensajeDeServicio

    reg = sesion_registro()
    try:
        sin_leer = (
            reg.query(func.count(func.distinct(MensajeDeServicio.conversacion_id)))
            .join(ConversacionDeServicio, ConversacionDeServicio.id == MensajeDeServicio.conversacion_id)
            .filter(MensajeDeServicio.autor == "cliente",
                    MensajeDeServicio.id > ConversacionDeServicio.leido_recabra_hasta)
            .scalar() or 0
        )
        abiertas = reg.query(ConversacionDeServicio.id).filter(ConversacionDeServicio.estado == "abierta").count()
        return {"sin_leer": int(sin_leer), "abiertas": int(abiertas), "horario": HORARIO}
    finally:
        reg.close()


def bandeja() -> dict:
    """La lista de conversaciones: la más reciente arriba."""
    from app.clientes import sesion_registro
    from app.models.chat import ConversacionDeServicio, MensajeDeServicio
    from app.models.models import ClienteRow

    reg = sesion_registro()
    try:
        clientes = {c.slug: c for c in reg.query(ClienteRow).all()}
        convs = (
            reg.query(ConversacionDeServicio)
            .filter(ConversacionDeServicio.ultimo_mensaje_en.isnot(None))
            .order_by(ConversacionDeServicio.ultimo_mensaje_en.desc(), ConversacionDeServicio.id.desc())
            .all()
        )
        filas = []
        for conv in convs:
            cliente = clientes.get(conv.cliente_slug)
            # La de una fundación anterior del mismo código no es de nadie.
            if cliente is None or not _misma_fundacion(conv, cliente):
                continue
            ultimo = (
                reg.query(MensajeDeServicio)
                .filter(MensajeDeServicio.conversacion_id == conv.id)
                .order_by(MensajeDeServicio.id.desc()).first()
            )
            if ultimo is None:
                continue
            from app.models.chat import AdjuntoDeServicio

            con_adjunto = reg.query(AdjuntoDeServicio.id).filter(AdjuntoDeServicio.mensaje_id == ultimo.id).first()
            vista = (ultimo.texto or "").replace("\n", " ").strip()
            filas.append({
                "slug": cliente.slug,
                "nombre": cliente.nombre,
                "estado": conv.estado,
                "sin_leer": _sin_leer(reg, conv, para="recabra"),
                "ultimo_en": _iso(conv.ultimo_mensaje_en),
                "ultimo_autor": ultimo.autor,
                "ultimo_texto": vista[:120],
                "ultimo_con_adjunto": con_adjunto is not None,
            })
        return {
            "horario": HORARIO,
            "sin_leer": sum(1 for f in filas if f["sin_leer"]),
            "abiertas": sum(1 for f in filas if f["estado"] == "abierta"),
            "conversaciones": filas,
        }
    finally:
        reg.close()


def _contexto(slug: str) -> dict:
    """Lo que la consola ya sabe del cliente: plan, estado de cuenta y la
    cuenta de cobro pendiente. Nunca los datos para transferir."""
    from app.plan import plan_de
    from app.services.cobranza import mi_suscripcion

    datos = mi_suscripcion(slug)
    sus = datos.get("suscripcion")
    prox = datos.get("proxima_factura")
    return {
        "plan": plan_de(slug),
        "suscripcion": ({"valor_cop": sus["valor_cop"], "unidad": sus["unidad"], "cantidad": sus["cantidad"],
                         "modo": sus["modo"]} if sus else None),
        "estado_cuenta": datos["estado"]["estado"],
        "cuenta_pendiente": ({
            "id": prox["id"], "numero": prox["numero"], "periodo": prox["periodo"],
            "vence_el": prox["vence_el"].isoformat() if prox.get("vence_el") else None,
            "total_cop": prox["total_cop"], "saldo_cop": prox["saldo_cop"], "en_disputa": prox["en_disputa"],
        } if prox else None),
    }


def _cliente_o_404(reg, slug: str):
    cliente = _cliente(reg, (slug or "").strip().lower())
    if cliente is None:
        raise NoExiste("No hay un supermercado con ese código.")
    return cliente


def conversacion_para_la_consola(slug: str) -> dict:
    """La conversación de un supermercado, con su contexto. Queda leído."""
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        cliente = _cliente_o_404(reg, slug)
        conv = _conversacion(reg, cliente)
        cuerpo = {"slug": cliente.slug, "nombre": cliente.nombre, "horario": HORARIO,
                  "estado": None, "mensajes": []}
        if conv is not None:
            ultimo = _ultimo_id(reg, conv)
            if ultimo > (conv.leido_recabra_hasta or 0):
                conv.leido_recabra_hasta = ultimo
                reg.commit()
            cuerpo["estado"] = conv.estado
            cuerpo["resuelta_en"] = _iso(conv.resuelta_en)
            cuerpo["mensajes"] = _mensajes(reg, conv, para="recabra")
        slug_real = cliente.slug
    finally:
        reg.close()
    try:
        cuerpo["contexto"] = _contexto(slug_real)
    except Exception:  # noqa: BLE001 — el contexto no tumba la conversación
        log.exception("No se pudo armar el contexto del chat de %s", slug_real)
        cuerpo["contexto"] = None
    return cuerpo


def responder(slug: str, operadora: str, texto: str | None,
              adjunto: tuple[bytes, str | None] | None) -> tuple[dict, list[str], bool]:
    """La respuesta de RECABRA. Devuelve ``(mensaje, correos de los dueños,
    toca_avisar)``."""
    from app.clientes import sesion_registro
    from app.services.plan import duenos_de

    limpio = _texto(texto)
    validado = None
    if adjunto is not None:
        datos, nombre = adjunto
        tipo, nombre_ok = validar_adjunto(datos, nombre)
        validado = (datos, tipo, nombre_ok)
    if not limpio and validado is None:
        raise ErrorDeChat("Escribe la respuesta o adjunta un archivo.")
    reg = sesion_registro()
    try:
        cliente = _cliente_o_404(reg, slug)
        conv = _conversacion(reg, cliente, crear=True)
        m = _guardar(reg, conv, autor="recabra", texto=limpio, operadora=operadora, adjunto=validado)
        toca = _toca_correo(reg, conv.id, "correo_al_cliente_en")
        destinos = [d["email"] for d in duenos_de(reg, cliente.slug)]
        uno = next(x for x in _mensajes(reg, conv, para="recabra") if x["id"] == m.id)
        return uno, destinos, toca
    finally:
        reg.close()


def marcar_resuelta(slug: str, operadora: str) -> dict:
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        cliente = _cliente_o_404(reg, slug)
        conv = _conversacion(reg, cliente)
        if conv is None:
            raise NoExiste("Este supermercado todavía no escribió.")
        conv.estado = "resuelta"
        conv.resuelta_en = _ahora()
        conv.resuelta_por = operadora
        reg.commit()
        return {"slug": cliente.slug, "estado": conv.estado, "resuelta_en": _iso(conv.resuelta_en)}
    finally:
        reg.close()


def adjunto_para_la_consola(adjunto_id: int):
    """``(adjunto, slug)``: cualquier adjunto, para la operadora (con
    constancia en el router)."""
    from app.clientes import sesion_registro
    from app.models.chat import AdjuntoDeServicio

    reg = sesion_registro()
    try:
        fila = reg.query(AdjuntoDeServicio).filter(AdjuntoDeServicio.id == adjunto_id).first()
        if fila is None:
            raise NoExiste(NO_EXISTE)
        reg.expunge(fila)
        return fila
    finally:
        reg.close()


# ─── Constancia ──────────────────────────────────────────────────────────────

def anotar_lectura(email: str, accion: str, periodo: str) -> None:
    """Una línea en ``bitacora_plataforma``, salvo que la misma operadora haya
    anotado la misma lectura en los últimos ``MINUTOS_ENTRE_CONSTANCIAS`` (el
    panel abierto vuelve a preguntar cada pocos segundos). Nunca propaga."""
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma

    try:
        reg = sesion_registro()
        try:
            desde = _ahora() - timedelta(minutes=MINUTOS_ENTRE_CONSTANCIAS)
            ya = (
                reg.query(BitacoraPlataforma.id)
                .filter(BitacoraPlataforma.email == email, BitacoraPlataforma.accion == accion,
                        BitacoraPlataforma.periodo == periodo, BitacoraPlataforma.en >= desde)
                .first()
            )
            if ya is None:
                reg.add(BitacoraPlataforma(email=email, accion=accion, periodo=periodo, en=_ahora()))
                reg.commit()
        finally:
            reg.close()
    except Exception:  # noqa: BLE001
        log.exception("No se pudo anotar la lectura %s del chat", accion)


# ─── Correos ─────────────────────────────────────────────────────────────────

def correo_a_recabra(nombre: str, slug: str, con_adjunto: bool) -> tuple[str, str]:
    """El aviso a quienes operan la plataforma. Sin el texto del mensaje (puede
    llevar datos de una cuenta) y sin el adjunto."""
    from app.services.mailer import html_shell

    asunto = "RECABRA · mensaje nuevo de un supermercado"
    filas = [("Supermercado", escape(nombre or slug)), ("Código", escape(slug)),
             ("Adjunto", "Sí" if con_adjunto else "No")]
    pie = ("Escribió por el chat de servicio al cliente. Léelo y respóndelo desde la consola: Mensajes. "
           f"Mientras no lo leas no llegan más avisos de este supermercado durante {MINUTOS_ENTRE_CORREOS} minutos.")
    return asunto, html_shell(asunto, filas, pie)


def correo_al_cliente(nombre: str) -> tuple[str, str]:
    """El aviso a los dueños: que RECABRA respondió, con el enlace a la app.
    Sin el texto de la respuesta."""
    from app.services.mailer import app_base_url, html_shell

    asunto = "RECABRA te respondió"
    url = escape(app_base_url())
    filas = [("Supermercado", escape(nombre or ""))]
    pie = ("Tienes una respuesta de servicio al cliente de RECABRA. Para leerla, entra a "
           f'<a href="{url}">{url}</a> y toca «Ayuda», abajo a la derecha.')
    return asunto, html_shell(asunto, filas, pie)


# ─── El borrado ──────────────────────────────────────────────────────────────

def olvidar_cliente(reg, slug: str) -> None:
    """En la transacción del borrado de un supermercado: su conversación, sus
    mensajes y sus adjuntos (de TODAS sus fundaciones). Son datos personales y
    bancarios, no constancia contable."""
    from app.models.chat import AdjuntoDeServicio, ConversacionDeServicio, MensajeDeServicio

    for modelo, columna in (
        (AdjuntoDeServicio, AdjuntoDeServicio.cliente_slug),
        (MensajeDeServicio, MensajeDeServicio.cliente_slug),
        (ConversacionDeServicio, ConversacionDeServicio.cliente_slug),
    ):
        reg.query(modelo).filter(columna == slug).delete(synchronize_session=False)
