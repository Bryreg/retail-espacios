"""El plan de cada supermercado: nacer gratis, pedir la activación, activarlo y
bajarlo (2026-11-23). Las tablas, en ``models/plan.py``; la compuerta, en
``app/plan.py``.

**«Activar el plan» es UNA función: ``activar_plan``.** Hoy la llama la consola
cuando la operadora ve entrar la transferencia (``origen="operadora"``, con la
referencia del banco). Es el punto de enganche de una pasarela, que todavía NO
está conectada (decisión del dueño: transferencia ahora, Wompi después):

    El día que se conecte, el webhook firmado de la pasarela —una ruta nueva,
    pública, que verifica la firma del evento contra el secreto de la pasarela—
    llama ``activar_plan(slug, origen="pasarela", referencia_pago=<id de la
    transacción aprobada>, actor=ACTOR_PASARELA)``. No hay nada más que
    escribir: la función ya es idempotente por referencia (un evento que llega
    dos veces no hace nada la segunda), deja el historial, cierra la solicitud
    pendiente, invalida la caché de la compuerta y le escribe al dueño. Las
    pantallas no cambian: «Activar el plan» ya muestra «cómo se paga» desde lo
    que contesta ``mi_plan`` (``como_se_paga``), que pasaría a traer el enlace.

Nada de acá toca el estado de cuenta (``estados_cliente``): bajar a gratis no
es «sólo lectura». En gratis los contratos que ya existían se siguen viendo y
siguen corriendo —montajes, vencimientos, avisos—; lo que se frena es crear,
renovar, editar o confirmar (la compuerta).
"""
import logging
import os
from datetime import datetime, timezone
from html import escape

from sqlalchemy.exc import IntegrityError

from app.fechas import ZONA_DEL_NEGOCIO
from app.plan import PLAN_GRATIS, PLAN_PAGO, invalidar_cache_plan, plan_de

log = logging.getLogger("recabra.plan")

ACTOR_ALTA = "sistema:alta"
ACTOR_PASARELA = "sistema:pasarela"

CLIENTE_DESCONOCIDO = "No hay un cliente con ese código."

#: Lo que incluye cada plan, dicho una sola vez para la pantalla («Activar el
#: plan») y para quien arme la portada. Sin cifras ni promesas: sólo lo que el
#: sistema hace de verdad.
#:
#: Desde el 2026-11-26 (decisión del dueño) los planogramas y la integración
#: con el ERP son del plan pago: el gratis sirve para dibujar el plano, los
#: muebles y conocer el sistema. La integración se nombra SÓLO con el
#: interruptor ``INTEGRACION_ERP`` encendido (``incluye_pago``): apagada, no
#: existe en la app y la pantalla no la promete.
INCLUYE_GRATIS = (
    "Dibujar el plano de tus sedes y sus muebles",
    "Cargar tarifas de referencia y temporadas",
    "Invitar a tu equipo",
    "Recorrer una sede de ejemplo con contratos ya hechos",
)
INCLUYE_PAGO = (
    "Hacer contratos y reservas con tus proveedores",
    "Renovar, editar y cargar contratos por planilla",
    "Armar y publicar planogramas, con su guía de montaje",
    "Avisos por correo de contratos, montajes y vencimientos",
    "Indicadores, montajes y pendientes sobre tus contratos",
)
INCLUYE_PAGO_INTEGRACION = "Conectar tu ERP con la API de integración, sin costo aparte"


def incluye_pago() -> list[str]:
    """Lo que suma el plan pago, con la integración sólo si está encendida."""
    from app.services import integracion_erp

    return list(INCLUYE_PAGO) + ([INCLUYE_PAGO_INTEGRACION] if integracion_erp.encendido() else [])


class ErrorDePlan(Exception):
    """El texto va tal cual al ``detail`` de la respuesta."""

    status = 422


class NoEncontrado(ErrorDePlan):
    status = 404


class Conflicto(ErrorDePlan):
    status = 409


# ─── El precio y cómo se paga: configurables, nunca inventados ────────────────

UNIDADES_DE_PRECIO = ("supermercado_mes", "sede_mes")


def precio() -> dict | None:
    """El precio del plan pago, de ``PLAN_PRECIO_COP`` (pesos enteros, al mes)
    y ``PLAN_PRECIO_UNIDAD`` (``supermercado_mes`` —por defecto— o
    ``sede_mes``); por sede puede traer además el descuento por cantidad
    (``PLAN_DESCUENTO_DESDE_SEDE``, ``PLAN_DESCUENTO_PCT``) y desde cuántas
    sedes se cotiza (``PLAN_COTIZAR_MAS_DE_SEDES``). **Sin la variable no hay precio**: la pantalla dice que
    RECABRA escribe con el valor; no inventa un número (decisión del dueño: el
    precio todavía no está definido)."""
    crudo = (os.getenv("PLAN_PRECIO_COP") or "").strip().replace(".", "").replace(" ", "")
    if not crudo.isdigit() or int(crudo) <= 0:
        return None
    unidad = (os.getenv("PLAN_PRECIO_UNIDAD") or "supermercado_mes").strip().lower()
    if unidad not in UNIDADES_DE_PRECIO:
        unidad = "supermercado_mes"
    valor = int(crudo)
    resultado = {"valor_cop": valor, "unidad": unidad}
    if unidad == "sede_mes":
        # El descuento por cantidad de sedes (decisión del dueño, 2026-11-23:
        # con 6 sedes o más, 20 % menos en TODAS —no sólo en las adicionales—,
        # y con más de 10 se cotiza). Como el precio,
        # sale de variables y sin ellas no se dice nada: son las mismas que lee
        # la página pública (`frontend/scripts/sitio/config.mjs`).
        desde = _entero_de("PLAN_DESCUENTO_DESDE_SEDE", 2, 10_000)
        pct = _entero_de("PLAN_DESCUENTO_PCT", 1, 90)
        if desde and pct:
            resultado["descuento"] = {
                "desde_sede": desde, "pct": pct, "valor_cop": round(valor * (100 - pct) / 100),
            }
        mas_de = _entero_de("PLAN_COTIZAR_MAS_DE_SEDES", 1, 100_000)
        if mas_de:
            resultado["cotizar_mas_de_sedes"] = mas_de
    return resultado


def _entero_de(variable: str, minimo: int, maximo: int) -> int | None:
    crudo = (os.getenv(variable) or "").strip()
    if not crudo.isdigit():
        return None
    valor = int(crudo)
    return valor if minimo <= valor <= maximo else None


def _cuando_mostrar_la_transferencia() -> str:
    """``PLAN_MOSTRAR_TRANSFERENCIA``: ``con_solicitud`` (por defecto), ``siempre``
    o ``nunca``. Los datos bancarios de RECABRA no se le entregan a cualquiera
    que funde un supermercado con dos pedidos (revisión de C2): por defecto los
    ve el dueño DESPUÉS de pedir la activación, que deja constancia de quién."""
    valor = (os.getenv("PLAN_MOSTRAR_TRANSFERENCIA") or "con_solicitud").strip().lower()
    return valor if valor in ("con_solicitud", "siempre", "nunca") else "con_solicitud"


def _instrucciones_para(tiene_solicitud: bool) -> tuple[str | None, bool]:
    """``(texto, pendiente_de_pedir)``: los datos para transferir si le tocan
    verlos; ``pendiente_de_pedir`` dice que aparecen al pedir la activación."""
    from app.services.cobranza_automatica import instrucciones_de_transferencia

    cuando = _cuando_mostrar_la_transferencia()
    texto = instrucciones_de_transferencia()
    if cuando == "nunca" or texto is None:
        return None, False
    if cuando == "siempre" or tiene_solicitud:
        return texto, False
    return None, True


# ─── Lecturas ─────────────────────────────────────────────────────────────────

def _iso(instante: datetime | None) -> str | None:
    if instante is None:
        return None
    if instante.tzinfo is None:  # SQLite devuelve las fechas sin huso
        instante = instante.replace(tzinfo=timezone.utc)
    return instante.isoformat()


def _dia_de_colombia(instante: datetime | None) -> str | None:
    if instante is None:
        return None
    if instante.tzinfo is None:
        instante = instante.replace(tzinfo=timezone.utc)
    return instante.astimezone(ZONA_DEL_NEGOCIO).date().isoformat()


def _solicitud_pendiente(reg, slug: str):
    from app.models.plan import SolicitudDeActivacion

    return (
        reg.query(SolicitudDeActivacion)
        .filter(SolicitudDeActivacion.cliente_slug == slug, SolicitudDeActivacion.estado == "pendiente")
        .order_by(SolicitudDeActivacion.id.desc())
        .first()
    )


def duenos_de(reg, slug: str) -> list[dict]:
    """Los dueños ACTIVOS del supermercado: nombre y correo. Lo ve un
    administrador («pedíselo a…») —que ya los ve en Ajustes › Equipo— y lo usa
    el correo de confirmación."""
    from app.models.identidad import Membresia, Usuario

    filas = (
        reg.query(Usuario.nombre, Usuario.email)
        .join(Membresia, Membresia.usuario_id == Usuario.id)
        .filter(Membresia.cliente_slug == slug, Membresia.rol == "owner", Membresia.activo.is_(True))
        .order_by(Usuario.id)
        .all()
    )
    return [{"nombre": n, "email": e} for n, e in filas if e]


def mi_plan(slug: str, *, es_admin: bool, es_duena: bool, sedes: int | None = None) -> dict:
    """Lo que la pantalla necesita saber del plan, SEGÚN QUIÉN PREGUNTA.

    · **Trabajador**: el plan y nada más. Nunca un precio ni cómo se paga.
    · **Administrador que no es dueño**: que hay que activar, si ya se pidió y a
      quién pedírselo (los dueños). Sin precio y sin datos para pagar.
    · **Dueño**: además el precio (si está configurado) y cómo se paga. Con
      el pago en línea encendido (``services/pago_en_linea.py``), también el
      precio en línea y el total para sus ``sedes`` (``como_se_paga.en_linea``).
    """
    from app.clientes import sesion_registro

    plan = plan_de(slug)
    cuerpo: dict = {"plan": plan, "duena": bool(es_duena)}
    if not es_admin or plan != PLAN_GRATIS:
        return cuerpo

    reg = sesion_registro()
    try:
        pendiente = _solicitud_pendiente(reg, slug)
        cuerpo["solicitud"] = (
            {"enviada_en": _iso(pendiente.creada_en), "enviada_el": _dia_de_colombia(pendiente.creada_en)}
            if pendiente is not None else None
        )
        cuerpo["incluye_gratis"] = list(INCLUYE_GRATIS)
        cuerpo["incluye_pago"] = incluye_pago()
        if not es_duena:
            cuerpo["duenos"] = [d["nombre"] or d["email"] for d in duenos_de(reg, slug)]
            return cuerpo
    finally:
        reg.close()

    texto, al_pedir = _instrucciones_para(cuerpo["solicitud"] is not None)
    cuerpo["precio"] = precio()
    cuerpo["como_se_paga"] = {
        "medio": "transferencia",
        "instrucciones": texto,
        "instrucciones_al_pedir": al_pedir,
    }
    from app.services import pago_en_linea

    # El pago en línea con Wompi (2026-11-25): sólo con las cuatro variables
    # cargadas; si no, la clave no viaja y la pantalla es la de antes.
    conf = pago_en_linea.configuracion_para(slug)
    if conf is not None:
        cuerpo["como_se_paga"]["en_linea"] = pago_en_linea.para_la_pantalla(conf, sedes or 1)
    return cuerpo


def historial(slug: str) -> list[dict]:
    from app.clientes import sesion_registro
    from app.models.plan import CambioDePlan

    reg = sesion_registro()
    try:
        filas = (
            reg.query(CambioDePlan).filter(CambioDePlan.cliente_slug == slug)
            .order_by(CambioDePlan.id.desc()).limit(100).all()
        )
        return [_cambio_dict(c) for c in filas]
    finally:
        reg.close()


def _cambio_dict(c) -> dict:
    return {
        "id": c.id, "de": c.de, "a": c.a, "motivo": c.motivo, "actor": c.actor, "origen": c.origen,
        "referencia_pago": c.referencia_pago, "en": _iso(c.en),
    }


def _solicitud_dict(s, nombre_del_cliente: str | None = None) -> dict:
    return {
        "id": s.id, "cliente_slug": s.cliente_slug, "cliente_nombre": nombre_del_cliente,
        "email": s.email, "estado": s.estado, "creada_en": _iso(s.creada_en),
        "atendida_en": _iso(s.atendida_en), "atendida_por": s.atendida_por,
    }


def planes_para_la_consola() -> dict:
    """La consola: el plan de CADA cliente (con ``sin_fila`` para los de antes,
    que están completos sin haber pasado por acá) y las solicitudes de
    activación, las pendientes primero."""
    from app.clientes import es_el_de_siempre, sesion_registro
    from app.models.cobro import Suscripcion
    from app.models.models import ClienteRow
    from app.models.plan import PlanDeCliente, SolicitudDeActivacion

    reg = sesion_registro()
    try:
        clientes = reg.query(ClienteRow).order_by(ClienteRow.slug).all()
        nombres = {c.slug: c.nombre for c in clientes}
        planes = {p.slug: p for p in reg.query(PlanDeCliente).all()}
        con_suscripcion = {s for (s,) in reg.query(Suscripcion.cliente_slug).all()}
        solicitudes = (
            reg.query(SolicitudDeActivacion)
            .order_by(SolicitudDeActivacion.estado != "pendiente", SolicitudDeActivacion.id.desc())
            .limit(200).all()
        )
        pendientes = {s.cliente_slug for s in solicitudes if s.estado == "pendiente"}
        return {
            "clientes": [
                {
                    "slug": c.slug, "nombre": c.nombre, "activo": c.activo,
                    "plan": planes[c.slug].plan if c.slug in planes else PLAN_PAGO,
                    "sin_fila": c.slug not in planes,
                    "cambiado_en": _iso(planes[c.slug].cambiado_en) if c.slug in planes else None,
                    "cambiado_por": planes[c.slug].cambiado_por if c.slug in planes else None,
                    "solicitud_pendiente": c.slug in pendientes,
                    # Para «Activar plan»: si ya tiene suscripción no se le
                    # pide otra; y el de la base principal no baja a gratis.
                    "tiene_suscripcion": c.slug in con_suscripcion,
                    "base_principal": es_el_de_siempre(c),
                }
                for c in clientes
            ],
            "solicitudes": [_solicitud_dict(s, nombres.get(s.cliente_slug)) for s in solicitudes],
            "precio": precio(),
            # El cobro por sede (2026-11-27): sólo encendido, para que «Activar
            # plan» pregunte qué sede se agrega.
            **({"cobro_por_sede": True} if _cobro_por_sede_encendido() else {}),
        }
    finally:
        reg.close()


def _cobro_por_sede_encendido() -> bool:
    from app.services.cobro_por_sede import encendido

    return encendido()


# ─── Escrituras ───────────────────────────────────────────────────────────────

def plan_al_fundar() -> str:
    """Con qué plan nace un supermercado que se funda por el autoservicio:
    ``PLAN_AL_FUNDAR``, ``gratis`` (por defecto, la decisión del dueño) o
    ``pago``. Es el interruptor para apagar el plan gratis sin desplegar: con
    ``pago``, el alta vuelve a ser la de antes (sin fila de plan, completo)."""
    valor = (os.getenv("PLAN_AL_FUNDAR") or PLAN_GRATIS).strip().lower()
    return PLAN_PAGO if valor == PLAN_PAGO else PLAN_GRATIS


def nacer_gratis(reg, slug: str) -> None:
    """El alta self-service: el cliente nuevo nace en plan gratis. En la
    transacción del alta (no hace commit). Si quedaba una fila de un cliente
    borrado con el mismo slug —no debería: ``olvidar_cliente``—, se pisa."""
    from app.models.plan import CambioDePlan, PlanDeCliente

    ahora = datetime.now(timezone.utc)
    fila = reg.query(PlanDeCliente).filter(PlanDeCliente.slug == slug).first()
    if fila is None:
        reg.add(PlanDeCliente(slug=slug, plan=PLAN_GRATIS, cambiado_en=ahora, cambiado_por=ACTOR_ALTA))
    else:
        fila.plan, fila.cambiado_en, fila.cambiado_por = PLAN_GRATIS, ahora, ACTOR_ALTA
    reg.add(CambioDePlan(
        cliente_slug=slug, de="—", a=PLAN_GRATIS, motivo="Alta por el autoservicio",
        actor=ACTOR_ALTA, origen="alta", en=ahora,
    ))
    invalidar_cache_plan(slug)


def _texto(valor, largo: int, nombre: str, obligatorio: bool = False) -> str | None:
    limpio = " ".join(str(valor or "").split())
    if not limpio:
        if obligatorio:
            raise ErrorDePlan(f"{nombre} es obligatorio.")
        return None
    if len(limpio) > largo:
        raise ErrorDePlan(f"{nombre} no puede pasar de {largo} caracteres.")
    return limpio


def _mover(reg, slug: str, a: str, motivo: str, actor: str, origen: str, referencia: str | None) -> dict:
    """Sube (o crea) la fila del plan y deja el cambio en el historial. No hace
    commit. Devuelve ``{"plan", "movido", "de"}``."""
    from app.clientes import es_el_de_siempre
    from app.models.models import ClienteRow
    from app.models.plan import CambioDePlan, PlanDeCliente

    cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
    if cliente is None:
        raise NoEncontrado(CLIENTE_DESCONOCIDO)
    fila = reg.query(PlanDeCliente).filter(PlanDeCliente.slug == slug).with_for_update().first()
    de = fila.plan if fila is not None else PLAN_PAGO
    if de == a:
        return {"plan": a, "movido": False, "de": de, "nombre": cliente.nombre}
    if a == PLAN_GRATIS and es_el_de_siempre(cliente):
        raise Conflicto(
            "El cliente de la base principal no baja a plan gratis: es el de siempre y queda completo."
        )
    ahora = datetime.now(timezone.utc)
    if fila is None:
        reg.add(PlanDeCliente(slug=slug, plan=a, cambiado_en=ahora, cambiado_por=actor))
    else:
        fila.plan, fila.cambiado_en, fila.cambiado_por = a, ahora, actor
    reg.add(CambioDePlan(
        cliente_slug=slug, de=de, a=a, motivo=motivo, actor=actor, origen=origen,
        referencia_pago=referencia, en=ahora,
    ))
    return {"plan": a, "movido": True, "de": de, "nombre": cliente.nombre}


def activar_plan(slug: str, *, origen: str, referencia_pago: str | None, actor: str,
                 motivo: str | None = None, tareas=None) -> dict:
    """Pasa el cliente al plan pago. **El único camino que activa**: la consola
    hoy (``origen="operadora"``), el webhook de la pasarela mañana
    (``origen="pasarela"``; ver el docstring del módulo).

    · ``referencia_pago``: la del banco o la de la transacción. Obligatoria.
      Con ``origen="pasarela"`` vuelve idempotente al llamado: la misma
      referencia dos veces no hace nada la segunda.
    · Cierra la solicitud de activación pendiente («atendida»).
    · Le escribe a los dueños («su plan está activo»). Con ``tareas`` (las
      ``BackgroundTasks`` del pedido) el correo sale después de la respuesta;
      sin ellas, acá mismo, y si falla no deshace la activación.

    Devuelve ``{"plan", "movido", "de", "avisados"}``.
    """
    from app.clientes import sesion_registro
    from app.models.plan import CambioDePlan, SolicitudDeActivacion

    if origen not in ("operadora", "pasarela"):
        raise ErrorDePlan("Origen inválido: operadora o pasarela.")
    referencia = _texto(referencia_pago, 200, "La referencia del pago", obligatorio=True)
    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        if origen == "pasarela":
            repetido = (
                reg.query(CambioDePlan.id)
                .filter(CambioDePlan.cliente_slug == slug, CambioDePlan.origen == "pasarela",
                        CambioDePlan.referencia_pago == referencia, CambioDePlan.a == PLAN_PAGO)
                .first()
            )
            if repetido is not None:
                return {"plan": PLAN_PAGO, "movido": False, "de": plan_de(slug), "avisados": 0}
        hecho = _mover(reg, slug, PLAN_PAGO, _texto(motivo, 300, "El motivo") or "Pago recibido",
                       actor, origen, referencia)
        ahora = datetime.now(timezone.utc)
        for s in (reg.query(SolicitudDeActivacion)
                  .filter(SolicitudDeActivacion.cliente_slug == slug,
                          SolicitudDeActivacion.estado == "pendiente").all()):
            s.estado, s.atendida_en, s.atendida_por = "atendida", ahora, actor
        destinatarios = [d["email"] for d in duenos_de(reg, slug)] if hecho["movido"] else []
        reg.commit()
    finally:
        reg.close()
    invalidar_cache_plan(slug)
    if hecho["movido"]:
        log.warning("Plan activado: %s (origen %s)", slug, origen)
        _avisar_activacion(destinatarios, hecho["nombre"], tareas)
    return {"plan": PLAN_PAGO, "movido": hecho["movido"], "de": hecho["de"], "avisados": len(destinatarios)}


def cambiar_plan(slug: str, plan: str, motivo: str, actor: str) -> dict:
    """La operadora cambia el plan a mano, en cualquiera de los dos sentidos,
    con motivo (una cortesía, una baja por falta de pago, deshacer un error).
    Sin referencia de pago y sin correo: para registrar un pago está
    ``activar_plan``. Bajar a gratis NO toca los contratos que ya existen."""
    from app.clientes import sesion_registro
    from app.models.plan import PLANES

    plan = (plan or "").strip().lower()
    if plan not in PLANES:
        raise ErrorDePlan(f"Plan inválido: debe ser uno de {', '.join(PLANES)}.")
    motivo_limpio = _texto(motivo, 300, "El motivo", obligatorio=True)
    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        hecho = _mover(reg, slug, plan, motivo_limpio, actor, "operadora", None)
        reg.commit()
    finally:
        reg.close()
    invalidar_cache_plan(slug)
    if hecho["movido"]:
        log.warning("Plan cambiado a mano: %s → %s", slug, plan)
    return {"plan": plan, "movido": hecho["movido"], "de": hecho["de"]}


def pedir_activacion(slug: str, usuario_id: int | None, email: str) -> tuple[dict, bool]:
    """«Pedir la activación». Devuelve ``(solicitud, creada)``: si ya había una
    pendiente, la misma y ``False`` —ni otra fila ni otro correo—."""
    from app.clientes import sesion_registro
    from app.models.plan import SolicitudDeActivacion

    if plan_de(slug) != PLAN_GRATIS:
        raise Conflicto("El plan de este supermercado ya está activo.")
    reg = sesion_registro()
    try:
        ya = _solicitud_pendiente(reg, slug)
        if ya is not None:
            return _solicitud_dict(ya), False
        nueva = SolicitudDeActivacion(cliente_slug=slug, usuario_id=usuario_id, email=(email or "").strip().lower())
        reg.add(nueva)
        try:
            reg.commit()
        except IntegrityError:
            # Dos pedidos a la vez: el índice único dejó pasar uno solo.
            reg.rollback()
            ya = _solicitud_pendiente(reg, slug)
            if ya is None:
                raise
            return _solicitud_dict(ya), False
        return _solicitud_dict(nueva), True
    finally:
        reg.close()


def descartar_solicitud(solicitud_id: int, actor: str) -> dict:
    """La operadora cierra una solicitud sin activar (un error, un duplicado
    de palabra). El dueño puede volver a pedirla."""
    from app.clientes import sesion_registro
    from app.models.plan import SolicitudDeActivacion

    reg = sesion_registro()
    try:
        s = reg.query(SolicitudDeActivacion).filter(SolicitudDeActivacion.id == solicitud_id).first()
        if s is None:
            raise NoEncontrado("No hay una solicitud con ese número.")
        if s.estado != "pendiente":
            raise Conflicto("Esa solicitud ya estaba cerrada.")
        s.estado, s.atendida_en, s.atendida_por = "descartada", datetime.now(timezone.utc), actor
        reg.commit()
        return _solicitud_dict(s)
    finally:
        reg.close()


def olvidar_cliente(reg, slug: str) -> None:
    """Lo que se va con un cliente borrado, en la transacción del borrado: su
    plan, su historial y sus solicitudes. Quien funde de nuevo ese slug nace
    gratis por el alta y no hereda nada."""
    from app.models.plan import CambioDePlan, PlanDeCliente, SolicitudDeActivacion

    for modelo, columna in (
        (PlanDeCliente, PlanDeCliente.slug),
        (CambioDePlan, CambioDePlan.cliente_slug),
        (SolicitudDeActivacion, SolicitudDeActivacion.cliente_slug),
    ):
        reg.query(modelo).filter(columna == slug).delete(synchronize_session=False)
    from app.services import cobro_por_sede

    cobro_por_sede.olvidar_cliente(reg, slug)
    invalidar_cache_plan(slug)


# ─── Correos ──────────────────────────────────────────────────────────────────
#
# Del registro, no de la base de un supermercado: salen como el aviso del alta
# (`routers/alta._avisar_al_operador`), sin pasar por la cola de correos del
# cliente. Los de cobro van en «usted» (regla del dueño).

def correo_de_solicitud(nombre: str, slug: str, email: str) -> tuple[str, str]:
    """Asunto y cuerpo del aviso a quienes operan la plataforma."""
    from app.services.mailer import html_shell

    asunto = "RECABRA · piden activar el plan"
    filas = [("Supermercado", escape(nombre)), ("Código", escape(slug)), ("Lo pidió", escape(email))]
    pie = ("Está en plan gratis y su dueño pidió pasar al plan pago. Cuando llegue el pago, "
           "actívalo desde la consola: Lo operativo › Planes › «Activar plan».")
    return asunto, html_shell(asunto, filas, pie)


def _avisar_activacion(destinatarios: list[str], nombre: str, tareas) -> None:
    from app.services.mailer import app_base_url, html_shell, send_mail_to_bg

    if not destinatarios:
        return
    asunto = "Su plan de RECABRA está activo"
    filas = [("Supermercado", escape(nombre or "")), ("Plan", "Pago, activo")]
    pie = (
        "Recibimos su pago y su plan quedó activo: ya puede guardar contratos, reservas y planogramas. "
        "Si todavía tiene la sede de ejemplo, puede borrarla desde Ajustes › Sedes. "
        f'Ingrese en <a href="{escape(app_base_url())}">{escape(app_base_url())}</a>.'
    )
    html = html_shell(asunto, filas, pie)
    if tareas is not None:
        tareas.add_task(send_mail_to_bg, destinatarios, asunto, html)
        return
    try:
        send_mail_to_bg(destinatarios, asunto, html)
    except Exception:  # noqa: BLE001 — el plan ya quedó activo
        log.exception("No salió el correo de plan activo")
