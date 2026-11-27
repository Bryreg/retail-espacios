"""La cobranza de la suscripción, a mano (C1).

Tres cosas viven acá, y las tres las usa la consola de la operadora
(``routers/plataforma.py``):

1. **``mover_estado``: el ÚNICO camino que cambia ``estados_cliente``.** Antes
   el cuerpo estaba adentro del PATCH de la consola; ahora el PATCH lo llama y
   hace exactamente lo mismo que hacía —valida, sube o crea la fila, invalida
   los cachés— más una cosa: deja una fila en ``cambios_estado_cuenta``, porque
   ``estados_cliente`` sólo guarda el último cambio y la cobranza necesita la
   historia. Si mañana el estado lo mueve otra cosa (la escalera de C2), pasa
   por acá y hereda las mismas reglas.

2. **Las cuentas puras**: si una factura está saldada (``factura_saldada``),
   cuántos días de atraso hay (``dias_de_atraso``) y qué estado de cuenta le
   CORRESPONDERÍA a un cliente según sus facturas (``estado_objetivo``). Se
   muestra en la consola al lado del estado real, se usa para levantar el
   estado cuando un pago deja al cliente al día y, desde C2, la escalera
   automática lo aplica (``services/cobranza_automatica.py``).

3. **La cartera y sus formularios**: la suscripción de cada cliente, emitir una
   cuenta de cobro, registrar un pago, anularla o marcarla en disputa.

── Lo que decidió la dueña (2026-10-13) y esto respeta ──────────────────────

· **Lo de acá no le corta el servicio a nadie.** Ningún camino de este módulo
  empeora un estado por su cuenta: lo único que hace solo es LEVANTARLO, y sólo
  si la operadora lo pide al registrar el pago y el cliente queda AL DÍA
  («levantar el estado si queda al día»). El que empeora es la escalera de C2,
  y sólo con su interruptor prendido.
· **Nunca suspensión automática.** ``estado_objetivo`` no devuelve
  ``suspendido`` jamás: lo más grave que corresponde por atraso es sólo
  lectura, a los ``dia_solo_lectura`` días (30, el piso) de vencida la factura
  y nunca antes de ``DIAS_AVISO_SOLO_LECTURA`` días después de que salió el
  aviso formal por correo (revisión de C2: sin aviso entregado no hay corte).
  Suspender lo decide una persona con el PATCH de siempre.
· **Sin suscripción no hay cobranza**: todo cliente sin fila en
  ``suscripciones`` es EXENTO. No aparece con deuda, no se le emite nada y nada
  de acá le mueve el estado. **Galerías** (el cliente de la base principal)
  también es exento de todo lo automático aunque tenga una suscripción manual
  —que sólo sirve para ver sus cuentas de cobro en la cartera—: ningún camino
  del sistema le mueve el estado, ni la escalera ni el «levantar» de un pago.
· **Al empeorar, el sistema nunca pisa a una persona.** Un estado puesto por la
  operadora sólo lo cambia el sistema para MEJORAR, y sólo cuando ella lo pidió.
  Lo firma ``sistema:cobranza``; el correo de ella queda en el pago
  (``registrado_por``). Así un estado que puso el sistema se distingue siempre
  del que puso una persona, y la escalera de C2 sabe cuál puede tocar.
· **Los motivos que escribe el sistema no llevan montos.** El motivo le llega a
  la dueña del supermercado y la franja de «pago pendiente» se ve en Vender,
  delante de los proveedores.
· **«Vencida» es ``vence_el < hoy``**, con el hoy de Colombia
  (``app/fechas.py``): el día del vencimiento todavía está a tiempo.
"""
import logging
import re
from datetime import date, datetime, timedelta, timezone
from decimal import ROUND_HALF_UP, Decimal

from sqlalchemy.exc import IntegrityError

from app.fechas import hoy as hoy_en_colombia
from app.plataforma_estado import ESTADOS_CUENTA, invalidar_cache_estado

log = logging.getLogger("recabra.cobranza")

# Quién firma lo que hace el sistema. Todo actor que empiece con `sistema:` es
# una máquina; cualquier otro es el correo de una persona.
ACTOR_SISTEMA = "sistema:cobranza"
PREFIJO_SISTEMA = "sistema:"

# Mil pesos de tolerancia: lo que el redondeo de una retención le puede quitar
# a una transferencia que paga exacto.
TOLERANCIA_COP = 1_000

#: Con cuánta anticipación sale el aviso formal de sólo lectura, y cuántos días
#: tienen que correr DESDE QUE SALIÓ antes de que la cuenta pase a sólo lectura.
#: Sin aviso entregado no hay sólo lectura: ni con el interruptor recién
#: prendido sobre una deuda vieja, ni con una cuenta de cobro cargada tarde, ni
#: con el correo caído (revisión de C2, hallazgo alto).
DIAS_AVISO_SOLO_LECTURA = 10
#: El piso de ``dia_solo_lectura``: la dueña decidió «sólo lectura a los 30 días
#: de vencida». Se puede dar más aire, no menos.
DIA_SOLO_LECTURA_MINIMO = 30
#: El tope de plata de una cuenta de cobro o de un pago: diez mil millones.
TOPE_COP = 10_000_000_000

# Qué tan grave es cada estado. Mejorar es bajar en esta escala.
GRAVEDAD = {"activo": 0, "gracia": 1, "solo_lectura": 2, "suspendido": 3}

CLIENTE_DESCONOCIDO = "No hay un cliente con ese código."
FACTURA_DESCONOCIDA = "No hay una cuenta de cobro con ese número interno."

_MESES = ("ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic")
_PERIODO = re.compile(r"^(\d{4})-(0[1-9]|1[0-2])(?:\.\.(\d{4})-(0[1-9]|1[0-2]))?$")


class ErrorDeCobranza(Exception):
    """Lo que la consola tiene que leer: el texto va tal cual al ``detail``."""

    status = 422


class DatoInvalido(ErrorDeCobranza):
    status = 422


class NoEncontrado(ErrorDeCobranza):
    status = 404


class Conflicto(ErrorDeCobranza):
    status = 409


class _ElQueCorresponde:
    """El estado que no se elige: se calcula de las facturas, adentro de la
    misma transacción que lo escribe. No es una cadena a propósito: ningún
    cuerpo de un PATCH puede llegar a parecerse a esto."""

    def __repr__(self) -> str:
        return "EL_QUE_CORRESPONDE"


EL_QUE_CORRESPONDE = _ElQueCorresponde()


def es_del_sistema(actor: str | None) -> bool:
    return bool(actor) and actor.startswith(PREFIJO_SISTEMA)


def _fecha_humana(d: date) -> str:
    """``15-nov-2026``: el motivo lo lee una persona, no una máquina."""
    return f"{d.day}-{_MESES[d.month - 1]}-{d.year}"


# ════════════════════════════════════════════════════════════════════════════
# Las cuentas puras
# ════════════════════════════════════════════════════════════════════════════

def abonado(pagos) -> int:
    """Lo que cuenta como pagado de una factura: lo recibido más lo que el
    supermercado retuvo y el descuento por transferencia que aplicó un pago
    (2026-11-25), de los pagos aprobados."""
    return sum(
        (p.valor_recibido_cop or 0) + (p.retefuente_cop or 0) + (p.reteica_cop or 0) + (p.reteiva_cop or 0)
        + (getattr(p, "descuento_cop", 0) or 0)
        for p in pagos
        if p.estado == "aprobado"
    )


def retenido(pagos) -> int:
    """Las retenciones que ya se registraron en los pagos aprobados."""
    return sum(
        (p.retefuente_cop or 0) + (p.reteica_cop or 0) + (p.reteiva_cop or 0) for p in pagos if p.estado == "aprobado"
    )


def lo_que_se_paga(factura, pagos) -> dict:
    """Cuánto se paga HOY de una cuenta de cobro emitida, por cada camino
    (2026-11-25). PURA.

    · ``retenciones_pendientes``: las estimadas que todavía no se registraron
      en un pago. Mientras haya, el supermercado las descuenta él mismo: se
      paga el NETO.
    · ``por_transferencia_cop``: el saldo, menos esas retenciones, menos el
      descuento por transferencia (que se aplica entero al pago que la salda).
    · ``en_linea_cop``: el saldo, sin descuento. ``None`` si quedan
      retenciones por registrar: un pago con tarjeta o PSE no trae el
      certificado ni el detalle de lo retenido, y la cuenta no cerraría
      (decisión de esta sesión, dicha en el informe: con retenciones, se paga
      por transferencia).
    """
    if factura.estado != "emitida":
        return {"retenciones_pendientes_cop": 0, "por_transferencia_cop": 0, "en_linea_cop": None}
    saldo = max(factura.total_cop - abonado(pagos), 0)
    pendientes = max((factura.retenciones_estimadas_cop or 0) - retenido(pagos), 0)
    neto = max(saldo - pendientes, 0)
    descuento = getattr(factura, "descuento_transferencia_cop", 0) or 0
    return {
        "retenciones_pendientes_cop": pendientes,
        "por_transferencia_cop": max(neto - descuento, 0),
        "en_linea_cop": saldo if pendientes == 0 and saldo > 0 else None,
    }


def factura_saldada(factura, pagos) -> bool:
    """¿Lo recibido más las retenciones cubren el total? Con ``TOLERANCIA_COP``
    de margen por redondeo. Las retenciones cuentan aunque el certificado no
    haya llegado: el certificado es seguimiento contable, no plata que falte."""
    return abonado(pagos) >= factura.total_cop - TOLERANCIA_COP


def esta_vencida(factura, hoy: date) -> bool:
    """Emitida, impaga y con el vencimiento ATRÁS: el día que vence todavía no."""
    return factura.estado == "emitida" and factura.vence_el is not None and factura.vence_el < hoy


def dias_de_atraso(facturas, hoy: date) -> int | None:
    """Días desde el vencimiento de la factura vencida más vieja, sin contar
    las que están en disputa. ``None`` si no hay ninguna vencida."""
    vencidas = [f for f in facturas if esta_vencida(f, hoy) and not f.en_disputa]
    if not vencidas:
        return None
    return max((hoy - f.vence_el).days for f in vencidas)


def fecha_de_solo_lectura(suscripcion, factura, avisada_el: date | None = None) -> date:
    """El día en que esa cuenta de cobro, impaga, pone la cuenta en sólo
    lectura. PURA.

    ``dia_solo_lectura`` días después del vencimiento, o el día siguiente al
    fin de la prórroga si termina después. Y, con ``avisada_el`` (el día en que
    salió el aviso formal), nunca antes de ``DIAS_AVISO_SOLO_LECTURA`` días
    después: un aviso que salió tarde corre la fecha. Para PREVER la fecha de
    una cuenta de cobro cuyo aviso todavía no salió, se pasa ``avisada_el=hoy``
    (lo más temprano que puede salir)."""
    dia = factura.vence_el + timedelta(days=suscripcion.dia_solo_lectura)
    prorroga = suscripcion.prorroga_hasta
    if prorroga is not None and prorroga >= dia:
        dia = prorroga + timedelta(days=1)
    if avisada_el is not None:
        dia = max(dia, avisada_el + timedelta(days=DIAS_AVISO_SOLO_LECTURA))
    return dia


def dia_del_aviso_formal(suscripcion, factura) -> date:
    """El día en que le toca salir al aviso formal de sólo lectura: diez días
    antes de la fecha de sólo lectura. PURA."""
    return fecha_de_solo_lectura(suscripcion, factura) - timedelta(days=DIAS_AVISO_SOLO_LECTURA)


def estado_objetivo(suscripcion, facturas, hoy: date, avisos: dict | None = None) -> str:
    """El estado de cuenta que le correspondería a un cliente con suscripción.
    PURA: no lee la base, no mira el estado actual ni quién lo puso.

    · sin facturas vencidas (o sólo en disputa) → ``activo``;
    · con alguna vencida → ``gracia``, salvo que una ya haya llegado a su
      ``fecha_de_solo_lectura`` → ``solo_lectura``. Esa fecha es
      ``dia_solo_lectura`` días después del vencimiento, se corre con una
      prórroga vigente (con prórroga no se pasa de gracia) y —con ``avisos``—
      exige el aviso formal entregado ``DIAS_AVISO_SOLO_LECTURA`` días antes.

    ``avisos`` es ``factura_id → día en que salió su aviso formal``
    (``avisos_formales``). Lo pasa todo lo que APLICA la escalera —una
    suscripción automática—: sin aviso entregado no hay sólo lectura. ``None``
    (una suscripción manual) es la regla sin aviso, la que la consola muestra
    como «correspondería» para que la operadora decida a mano.

    **Nunca ``suspendido``**: suspender lo decide una persona.
    """
    vencidas = [f for f in facturas if esta_vencida(f, hoy) and not f.en_disputa]
    if not vencidas:
        return "activo"
    for f in vencidas:
        if avisos is None:
            corte = fecha_de_solo_lectura(suscripcion, f)
        else:
            avisada = avisos.get(f.id)
            if avisada is None:
                continue  # sin aviso formal entregado, no hay sólo lectura
            corte = fecha_de_solo_lectura(suscripcion, f, avisada)
        if hoy >= corte:
            return "solo_lectura"
    return "gracia"


def _como_utc(instante: datetime | None) -> datetime | None:
    """SQLite devuelve las marcas sin zona; son UTC (así se escriben)."""
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def avisos_formales(reg, suscripcion, facturas, hoy: date) -> dict:
    """``factura_id → día (de Colombia) en que salió su aviso formal de sólo
    lectura``, leído de ``avisos_cobro`` (la fila queda sólo si el correo
    salió: si el envío falla, se borra).

    Con ``hoy`` en el FUTURO —un ensayo de «¿qué pasa el 15-nov?»—, la cuenta de
    cobro que todavía no tiene su aviso lo recibe el día que le toca (o hoy, si
    ya le tocaba), como si la escalera corriera cada día hasta entonces: si no,
    el ensayo diría «gracia» para siempre de toda cuenta cuyo aviso todavía no
    salió."""
    from app.fechas import ZONA_DEL_NEGOCIO
    from app.models.cobro import AvisoCobro

    ids = [f.id for f in facturas]
    avisos: dict = {}
    if ids:
        for a in (
            reg.query(AvisoCobro)
            .filter(AvisoCobro.factura_id.in_(ids), AvisoCobro.hito == "aviso_solo_lectura")
            .all()
        ):
            avisos[a.factura_id] = _como_utc(a.enviado_en).astimezone(ZONA_DEL_NEGOCIO).date()
    real = hoy_en_colombia()
    if hoy > real:
        for f in facturas:
            if f.id in avisos or f.estado != "emitida" or f.en_disputa or f.vence_el is None:
                continue
            previsto = max(dia_del_aviso_formal(suscripcion, f), real)
            if previsto <= hoy:
                avisos[f.id] = previsto
    return avisos


def motivo_del_sistema(estado: str, facturas, hoy: date) -> str:
    """El motivo que escribe el sistema: una fecha, nunca un monto (lo lee la
    dueña del supermercado, y la franja se ve en Vender delante de proveedores)."""
    vencidas = [f for f in facturas if esta_vencida(f, hoy) and not f.en_disputa]
    if estado == "activo" or not vencidas:
        return "La suscripción está al día."
    desde = _fecha_humana(min(f.vence_el for f in vencidas))
    if estado == "gracia":
        return f"Pago de la suscripción pendiente: la cuenta de cobro venció el {desde}."
    return (
        f"Pago de la suscripción vencido desde el {desde}: la cuenta queda en sólo lectura "
        "hasta ponerse al día. Los datos no se borran."
    )


def _miles(n: int) -> str:
    """``1234567`` → ``1.234.567``: los pesos se escriben como en Colombia."""
    return f"{n:,}".replace(",", ".")


def _redondear(x: Decimal) -> int:
    return int(x.quantize(Decimal(1), rounding=ROUND_HALF_UP))


def retenciones_estimadas(suscripcion, subtotal_cop: int, iva_cop: int) -> int:
    """Lo que se espera que el supermercado retenga: retefuente y reteICA sobre
    el subtotal, reteIVA sobre el IVA. Es una estimación para calcular el neto;
    lo que vale es lo que se registra en cada pago."""
    tasa = Decimal(str(suscripcion.retefuente_pct or 0)) + Decimal(str(suscripcion.reteica_pct or 0))
    base = Decimal(subtotal_cop) * tasa / 100 + Decimal(iva_cop) * Decimal(str(suscripcion.reteiva_pct or 0)) / 100
    return _redondear(base)


def rango_del_periodo(periodo: str) -> tuple[int, int]:
    """``2026-11`` → ``(m, m)``; ``2026-11..2027-01`` → ``(desde, hasta)``, en
    meses contados desde el año cero. Levanta ``DatoInvalido``."""
    m = _PERIODO.match((periodo or "").strip())
    if not m:
        raise DatoInvalido("El período va como 2026-11, o 2026-11..2027-01 si cubre varios meses.")
    desde = int(m.group(1)) * 12 + int(m.group(2))
    hasta = int(m.group(3)) * 12 + int(m.group(4)) if m.group(3) else desde
    if hasta < desde:
        raise DatoInvalido("El período termina antes de empezar.")
    if hasta - desde >= 24:
        raise DatoInvalido("Un período puede cubrir hasta 24 meses.")
    return desde, hasta


def _mes(n: int) -> str:
    return f"{(n - 1) // 12:04d}-{(n - 1) % 12 + 1:02d}"


def periodo_normalizado(periodo: str) -> str:
    """El período como se guarda: ``2026-11..2026-11`` es ``2026-11``."""
    desde, hasta = rango_del_periodo(periodo)
    return _mes(desde) if desde == hasta else f"{_mes(desde)}..{_mes(hasta)}"


def meses_del_periodo(periodo: str) -> int:
    """``2026-11`` → 1; ``2026-11..2027-01`` → 3. Levanta ``DatoInvalido``."""
    desde, hasta = rango_del_periodo(periodo)
    return hasta - desde + 1


# ════════════════════════════════════════════════════════════════════════════
# El interruptor
# ════════════════════════════════════════════════════════════════════════════

def _olvidar_caches(slug: str) -> None:
    """Tras el commit, no antes: si el commit fallara, el caché de un estado
    viejo no tendría por qué invalidarse. Y también el de MÉTRICAS (hallazgo
    M-1): el estado viaja adentro del JSON de métricas, y sin esto la operadora
    veía el estado viejo en el panel hasta 5 minutos después de su propio cambio."""
    from app.plataforma_metricas import limpiar_cache_metricas

    invalidar_cache_estado(slug)
    limpiar_cache_metricas()


def _fila_estado(slug: str, fila, *, movido: bool, de: str, razon: str | None) -> dict:
    return {
        "slug": slug,
        "estado": fila.estado if fila is not None else "activo",
        "motivo": fila.motivo if fila is not None else None,
        "cambiado_en": fila.cambiado_en if fila is not None else None,
        "cambiado_por": fila.cambiado_por if fila is not None else None,
        "movido": movido,
        "de": de,
        "razon": razon,
    }


def _por_que_no_se_mueve(antes: str, nuevo: str, fila, actor: str, *,
                         solo_mejorar: bool, mejorar_sobre_una_persona: bool) -> str | None:
    """Las reglas que separan a una persona de una máquina. ``None`` = se mueve."""
    sube = GRAVEDAD[nuevo] > GRAVEDAD.get(antes, 0)
    baja = GRAVEDAD[nuevo] < GRAVEDAD.get(antes, 0)
    if solo_mejorar and not baja:
        return "no_mejora"
    if not es_del_sistema(actor):
        return None  # una persona siempre puede: es el PATCH de siempre
    if nuevo == antes:
        return "sin_cambio"
    puesto_por_una_persona = (
        fila is not None and antes != "activo" and not es_del_sistema(fila.cambiado_por)
    )
    if puesto_por_una_persona and (sube or not mejorar_sobre_una_persona):
        return "lo_puso_una_persona"
    return None


def mover_estado(
    slug: str,
    estado,
    motivo: str | None,
    actor: str,
    *,
    solo_mejorar: bool = False,
    mejorar_sobre_una_persona: bool = False,
    solo_a_activo: bool = False,
    de_la_suscripcion: int | None = None,
    hoy: date | None = None,
    ensayo: bool = False,
    nunca_desde_suspendido: bool = False,
) -> dict:
    """El único camino que cambia ``estados_cliente``.

    Con un estado escrito (el PATCH de la consola) hace lo de siempre: valida
    contra ``ESTADOS_CUENTA`` y exige motivo —también para «activo»—, sube o
    crea la fila con ``cambiado_por = actor``, y después del commit invalida el
    caché del estado (el corte se siente en el pedido siguiente) y el de las
    métricas. Lo nuevo: cada cambio deja su fila en ``cambios_estado_cuenta``.

    Con ``EL_QUE_CORRESPONDE`` el estado no se elige: se calcula con
    ``estado_objetivo`` sobre las facturas de la suscripción, **adentro de la
    misma transacción que escribe** y con la suscripción y el estado tomados con
    ``FOR UPDATE`` en Postgres. Si entre que alguien decidió levantar y esto
    corre entró otra factura o un pago, cuenta con lo de ahora, no con lo de
    antes. Para una suscripción automática el cálculo lee también los avisos
    formales que salieron (``avisos_formales``): sin aviso entregado no hay
    sólo lectura. Un cliente sin suscripción no se mueve (exento), tampoco el
    de la base principal (Galerías, exento aunque alguien le hubiera cargado
    una), ni uno cuya suscripción ya no es ``de_la_suscripcion`` (el slug lo
    tomó otro cliente). Con ``solo_a_activo`` (levantar tras un pago) se mueve
    sólo si lo que corresponde es ``activo``: un abono que no deja al día no
    baja nada.

    Las reglas de máquina (``actor`` que empieza con ``sistema:``): nunca
    empeora un estado puesto por una persona; lo mejora sólo con
    ``mejorar_sobre_una_persona`` (la operadora lo pidió); y no reescribe un
    estado igual al que ya hay. ``solo_mejorar`` corta todo lo que no sea bajar
    en la escala de gravedad.

    Devuelve la fila como quedó (``slug``, ``estado``, ``motivo``,
    ``cambiado_en``, ``cambiado_por``) más ``movido``, ``de`` y ``razon`` (por
    qué no se movió: ``exento`` · ``otra_suscripcion`` · ``no_queda_al_dia`` ·
    ``no_mejora`` · ``sin_cambio`` · ``lo_puso_una_persona``). Levanta ``DatoInvalido`` (estado
    o motivo) y ``NoEncontrado`` (el cliente no existe).

    Con ``ensayo`` (la escalera de C2 con ``COBRANZA_AUTOMATICA`` apagado, y
    «Correr cobranza (ensayo)» de la consola) decide EXACTAMENTE igual —el
    mismo cálculo, las mismas reglas, en la misma transacción— y no escribe
    nada: devuelve lo que habría quedado, con ``ensayo: True``. Que el ensayo y
    lo real pasen por el mismo código es lo que hace que el ensayo valga.
    """
    from app.clientes import es_el_de_siempre, sesion_registro
    from app.models.cobro import CambioEstadoCuenta, FacturaCobro, Suscripcion
    from app.models.models import ClienteRow
    from app.models.plataforma import EstadoCliente

    calcular = estado is EL_QUE_CORRESPONDE
    if not calcular:
        estado = (estado or "").strip().lower()
        if estado not in ESTADOS_CUENTA:
            raise DatoInvalido(f"Estado inválido: debe ser uno de {', '.join(ESTADOS_CUENTA)}")
        motivo = (motivo or "").strip()
        if not motivo:
            raise DatoInvalido("El motivo es obligatorio.")
    actor = (actor or "").strip()
    if not actor:
        raise DatoInvalido("Falta quién hace el cambio.")
    slug = (slug or "").strip().lower()
    dia = hoy or hoy_en_colombia()

    # Dos intentos: si la cuenta no tenía fila de estado y otro camino la crea
    # en el mismo instante (la pasada de la escalera y la que dispara un pago),
    # `FOR UPDATE` no tiene qué bloquear —tampoco en Postgres— y el segundo
    # INSERT choca con la llave. Se vuelve a leer y se decide de nuevo, sobre
    # la fila que dejó el otro.
    for intento in (1, 2):
        reg = sesion_registro()
        try:
            cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
            if cliente is None:
                raise NoEncontrado(CLIENTE_DESCONOCIDO)
            sus = (
                reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug)
                .with_for_update().first()
            )
            fila = (
                reg.query(EstadoCliente).filter(EstadoCliente.slug == slug)
                .with_for_update().first()
            )
            antes = fila.estado if fila is not None else "activo"
            if nunca_desde_suspendido and antes == "suspendido":
                # El pago en línea (2026-11-25): deja al día, pero levantar una
                # suspensión lo decide siempre una persona.
                return _fila_estado(slug, fila, movido=False, de=antes, razon="suspendido")

            nuevo, texto = estado, motivo
            if calcular:
                if sus is None or es_el_de_siempre(cliente):
                    return _fila_estado(slug, fila, movido=False, de=antes, razon="exento")
                if de_la_suscripcion is not None and sus.id != de_la_suscripcion:
                    return _fila_estado(slug, fila, movido=False, de=antes, razon="otra_suscripcion")
                facturas = reg.query(FacturaCobro).filter(FacturaCobro.suscripcion_id == sus.id).all()
                avisos = avisos_formales(reg, sus, facturas, dia) if sus.modo == "automatico" else None
                nuevo = estado_objetivo(sus, facturas, dia, avisos)
                if solo_a_activo and nuevo != "activo":
                    return _fila_estado(slug, fila, movido=False, de=antes, razon="no_queda_al_dia")
                texto = (motivo or "").strip() or motivo_del_sistema(nuevo, facturas, dia)

            razon = _por_que_no_se_mueve(
                antes, nuevo, fila, actor,
                solo_mejorar=solo_mejorar, mejorar_sobre_una_persona=mejorar_sobre_una_persona,
            )
            if razon is not None:
                return _fila_estado(slug, fila, movido=False, de=antes, razon=razon)
            if ensayo:
                reg.rollback()  # suelta el FOR UPDATE: no se escribió nada
                return {
                    "slug": slug, "estado": nuevo, "motivo": texto,
                    "cambiado_en": None, "cambiado_por": actor,
                    "movido": True, "de": antes, "razon": None, "ensayo": True,
                }

            ahora = datetime.now(timezone.utc)
            if fila is None:
                fila = EstadoCliente(slug=slug, estado=nuevo, motivo=texto, cambiado_en=ahora, cambiado_por=actor)
                reg.add(fila)
            else:
                fila.estado = nuevo
                fila.motivo = texto
                fila.cambiado_en = ahora
                fila.cambiado_por = actor
            reg.add(CambioEstadoCuenta(
                cliente_slug=slug,
                suscripcion_id=sus.id if sus is not None else None,
                de=antes, a=nuevo, motivo=texto, actor=actor, en=ahora,
            ))
            try:
                reg.commit()
            except IntegrityError:
                reg.rollback()
                if intento == 2:
                    raise
                continue
            resultado = _fila_estado(slug, fila, movido=True, de=antes, razon=None)
            break
        finally:
            reg.close()

    _olvidar_caches(slug)
    return resultado


def levantar_si_corresponde(slug: str, *, de_la_suscripcion: int | None = None, hoy: date | None = None,
                            nunca_desde_suspendido: bool = False) -> dict:
    """Después de un pago, si la operadora lo pidió: si el cliente quedó AL DÍA,
    el estado vuelve a ``activo``; si no, no se toca (``no_queda_al_dia``). Es
    lo que dice la casilla —«si con este pago queda al día»—: un abono parcial
    no convierte la suspensión que puso ella en un sólo lectura del sistema
    (revisión de C2). Nunca sube. Lo firma ``sistema:cobranza``, de modo que la
    escalera de C2 lo reconozca como suyo."""
    return mover_estado(
        slug, EL_QUE_CORRESPONDE, None, ACTOR_SISTEMA,
        solo_mejorar=True, mejorar_sobre_una_persona=True, solo_a_activo=True,
        de_la_suscripcion=de_la_suscripcion, hoy=hoy, nunca_desde_suspendido=nunca_desde_suspendido,
    )


# ════════════════════════════════════════════════════════════════════════════
# La cartera: lo que la consola lee y escribe
# ════════════════════════════════════════════════════════════════════════════

def _texto(valor, largo: int, nombre: str) -> str | None:
    """Un texto opcional: sin espacios de más, vacío = ``None``, con tope."""
    if valor is None:
        return None
    limpio = " ".join(str(valor).split())
    if not limpio:
        return None
    if len(limpio) > largo:
        raise DatoInvalido(f"{nombre} puede tener hasta {largo} caracteres.")
    return limpio


def _entero(valor, minimo: int, maximo: int, nombre: str) -> int:
    if valor is None or isinstance(valor, bool):
        raise DatoInvalido(f"Falta {nombre}.")
    try:
        n = int(valor)
    except (TypeError, ValueError) as e:
        raise DatoInvalido(f"{nombre} tiene que ser un número entero.") from e
    if n != valor:
        raise DatoInvalido(f"{nombre} tiene que ser un número entero.")
    if not (minimo <= n <= maximo):
        raise DatoInvalido(f"{nombre} va de {_miles(minimo)} a {_miles(maximo)}.")
    return n


def _datos_de_facturacion(datos: dict) -> dict:
    """Razón social, NIT, correo de facturación y municipio, limpios. Los
    valida igual la operadora (la suscripción entera) que la dueña del
    supermercado (sólo esto, desde Configuración → Suscripción)."""
    correo = _texto(datos.get("correo_facturacion"), 254, "El correo de facturación")
    if correo is not None and (" " in correo or not re.fullmatch(r"[^@]+@[^@]+\.[^@]+", correo)):
        raise DatoInvalido("El correo de facturación no parece un correo.")
    return {
        "razon_social": _texto(datos.get("razon_social"), 200, "La razón social"),
        "nit": _texto(datos.get("nit"), 40, "El NIT"),
        "correo_facturacion": correo,
        "municipio": _texto(datos.get("municipio"), 100, "El municipio"),
    }


def _porcentaje(valor, nombre: str) -> float:
    try:
        x = float(valor or 0)
    except (TypeError, ValueError) as e:
        raise DatoInvalido(f"{nombre} tiene que ser un número.") from e
    if not (0 <= x <= 100):
        raise DatoInvalido(f"{nombre} va de 0 a 100.")
    return round(x, 4)


def _suscripcion_dict(s) -> dict:
    return {
        "id": s.id,
        "modo": s.modo,
        "valor_cop": s.valor_cop,
        "unidad": s.unidad,
        "cantidad": s.cantidad,
        "periodicidad_meses": s.periodicidad_meses,
        "plazo_pago_dias": s.plazo_pago_dias,
        "dia_solo_lectura": s.dia_solo_lectura,
        "prorroga_hasta": s.prorroga_hasta,
        "contrato_ref": s.contrato_ref,
        "razon_social": s.razon_social,
        "nit": s.nit,
        "correo_facturacion": s.correo_facturacion,
        "municipio": s.municipio,
        "retefuente_pct": s.retefuente_pct,
        "reteica_pct": s.reteica_pct,
        "reteiva_pct": s.reteiva_pct,
        "actualizado_por": s.actualizado_por,
        "actualizado_en": s.actualizado_en,
    }


def _pago_dict(p) -> dict:
    return {
        "id": p.id,
        "medio": p.medio,
        "valor_recibido_cop": p.valor_recibido_cop,
        "descuento_cop": p.descuento_cop or 0,
        "retefuente_cop": p.retefuente_cop,
        "reteica_cop": p.reteica_cop,
        "reteiva_cop": p.reteiva_cop,
        "certificado_recibido": p.certificado_recibido,
        "ref_externa": p.ref_externa,
        "estado": p.estado,
        "recibido_el": p.recibido_el,
        "registrado_por": p.registrado_por,
    }


def _factura_dict(f, pagos, hoy: date) -> dict:
    cubierto = abonado(pagos)
    vencida = esta_vencida(f, hoy)
    return {
        "id": f.id,
        "numero": f.numero,
        "cufe": f.cufe,
        "periodo": f.periodo,
        "emitida_el": f.emitida_el,
        "vence_el": f.vence_el,
        "subtotal_cop": f.subtotal_cop,
        "iva_cop": f.iva_cop,
        "total_cop": f.total_cop,
        "retenciones_estimadas_cop": f.retenciones_estimadas_cop,
        "neto_esperado_cop": f.neto_esperado_cop,
        "descuento_transferencia_cop": f.descuento_transferencia_cop or 0,
        **lo_que_se_paga(f, pagos),
        "estado": f.estado,
        "en_disputa": bool(f.en_disputa),
        "motivo_disputa": f.motivo_disputa,
        "motivo_anulacion": f.motivo_anulacion,
        "pagada_el": f.pagada_el,
        "abonado_cop": cubierto,
        # Lo que falta: sólo una factura emitida debe algo.
        "saldo_cop": max(f.total_cop - cubierto, 0) if f.estado == "emitida" else 0,
        "vencida": vencida,
        "dias_atraso": (hoy - f.vence_el).days if vencida else None,
        "pagos": [_pago_dict(p) for p in sorted(pagos, key=lambda p: (p.recibido_el, p.id))],
    }


def cartera(hoy: date | None = None) -> dict:
    """Una fila por cliente del registro (activos y archivados): su estado de
    cuenta, y si tiene suscripción, sus facturas, cuánto debe, cuántos días de
    atraso y qué estado le correspondería. Un cliente sin suscripción sale
    ``exento``, sin deuda y sin facturas: no es «al día», es «fuera»."""
    from app.clientes import es_el_de_siempre, sesion_registro
    from app.models.cobro import FacturaCobro, PagoCobro, Suscripcion
    from app.models.models import ClienteRow
    from app.models.plataforma import EstadoCliente

    dia = hoy or hoy_en_colombia()
    reg = sesion_registro()
    try:
        clientes = reg.query(ClienteRow).order_by(ClienteRow.slug).all()
        estados = {e.slug: e for e in reg.query(EstadoCliente).all()}
        suscripciones = {s.cliente_slug: s for s in reg.query(Suscripcion).all()}
        ids = [s.id for s in suscripciones.values()]
        facturas_por_sus: dict[int, list] = {i: [] for i in ids}
        pagos_por_factura: dict[int, list] = {}
        if ids:
            facturas = reg.query(FacturaCobro).filter(FacturaCobro.suscripcion_id.in_(ids)).all()
            for f in facturas:
                facturas_por_sus[f.suscripcion_id].append(f)
                pagos_por_factura[f.id] = []
            if facturas:
                for p in reg.query(PagoCobro).filter(PagoCobro.factura_id.in_([f.id for f in facturas])).all():
                    pagos_por_factura[p.factura_id].append(p)

        filas = []
        from app.services import cobro_por_sede as por_sede

        for c in clientes:
            e = estados.get(c.slug)
            s = suscripciones.get(c.slug)
            fila = {
                "slug": c.slug,
                "nombre": c.nombre,
                "activo": c.activo,
                "base_principal": es_el_de_siempre(c),
                "estado": e.estado if e is not None else "activo",
                "cambiado_por": e.cambiado_por if e is not None else None,
                "exento": s is None,
                "suscripcion": None,
                "estado_correspondiente": None,
                "dias_atraso": None,
                "saldo_pendiente_cop": None,
                "proxima_factura": None,
                "ultimo_pago": None,
                "facturas": [],
            }
            if s is not None:
                propias = facturas_por_sus.get(s.id, [])
                dicts = {f.id: _factura_dict(f, pagos_por_factura.get(f.id, []), dia) for f in propias}
                impagas = sorted(
                    (f for f in propias if f.estado == "emitida"),
                    key=lambda f: (f.vence_el, f.id),
                )
                pagos = [
                    (p, f) for f in propias for p in pagos_por_factura.get(f.id, []) if p.estado == "aprobado"
                ]
                ultimo = max(pagos, key=lambda pf: (pf[0].recibido_el, pf[0].id), default=None)
                # Lo mismo que aplicaría la escalera: para una automática, sin
                # aviso formal entregado no corresponde sólo lectura. Galerías
                # no tiene «correspondería»: nada del sistema la mueve.
                avisos = avisos_formales(reg, s, propias, dia) if s.modo == "automatico" else None
                fila.update({
                    "suscripcion": _suscripcion_dict(s),
                    "estado_correspondiente": (
                        None if es_el_de_siempre(c) else estado_objetivo(s, propias, dia, avisos)
                    ),
                    "dias_atraso": dias_de_atraso(propias, dia),
                    "saldo_pendiente_cop": sum(dicts[f.id]["saldo_cop"] for f in impagas),
                    "proxima_factura": dicts[impagas[0].id] if impagas else None,
                    "ultimo_pago": (
                        {**_pago_dict(ultimo[0]), "factura_id": ultimo[1].id, "factura_numero": ultimo[1].numero}
                        if ultimo is not None else None
                    ),
                    "facturas": [
                        dicts[f.id]
                        for f in sorted(propias, key=lambda f: (f.emitida_el or f.vence_el, f.id), reverse=True)
                    ],
                })
            if por_sede.encendido():
                # El cobro por sede (2026-11-27): lo que está en el registro,
                # sin abrir la base del cliente.
                fila["cobro_por_sede"] = por_sede.resumen_del_registro(reg, c.slug)
            filas.append(fila)
    finally:
        reg.close()
    from app.services.cobranza_automatica import automatica_prendida

    # Si la escalera aplica lo que «correspondería» o sólo lo ensaya: la consola
    # lo dice al lado de cada diferencia, para que no se lea como una promesa.
    return {"hoy": dia, "cobranza_automatica": automatica_prendida(), "clientes": filas}


def guardar_suscripcion(slug: str, datos: dict, actor: str) -> dict:
    """Crea o reemplaza la suscripción de un cliente. Todo el cuerpo manda: lo
    que no viene vuelve a su valor por defecto, como en un PUT.

    Pasar a automático exige ``contrato_ref`` (422): es la base para restringir
    una cuenta, y sin ella la escalera no tiene de dónde agarrarse.
    ``dia_solo_lectura`` va de 30 a 365: la dueña decidió «sólo lectura a los
    30 días»; se puede dar más aire, no menos (422).

    El cliente de la base principal (Galerías) no pasa nunca a automático
    (409): la dueña lo dejó EXENTO de la cobranza automática. Manual sí, para
    que sus cuentas de cobro se vean en la cartera; pero ningún camino del
    sistema le mueve el estado —ni la escalera ni el «levantar» de un pago— y la
    cartera no le calcula «correspondería» (``mover_estado`` y ``cartera``)."""
    from app.clientes import es_el_de_siempre, sesion_registro
    from app.models.cobro import MODOS_COBRO, UNIDADES_COBRO, Suscripcion
    from app.models.models import ClienteRow

    modo = (datos.get("modo") or "manual").strip().lower()
    if modo not in MODOS_COBRO:
        raise DatoInvalido(f"Modo inválido: debe ser uno de {', '.join(MODOS_COBRO)}.")
    unidad = (datos.get("unidad") or "supermercado_mes").strip().lower()
    if unidad not in UNIDADES_COBRO:
        raise DatoInvalido(f"Unidad inválida: debe ser una de {', '.join(UNIDADES_COBRO)}.")
    facturacion = _datos_de_facturacion(datos)
    limpio = {
        "modo": modo,
        "valor_cop": _entero(datos.get("valor_cop"), 1, 1_000_000_000, "El valor pactado"),
        "unidad": unidad,
        "cantidad": _entero(datos.get("cantidad", 1), 1, 10_000, "La cantidad"),
        "periodicidad_meses": _entero(datos.get("periodicidad_meses", 1), 1, 12, "La periodicidad"),
        "plazo_pago_dias": _entero(datos.get("plazo_pago_dias", 30), 0, 180, "El plazo de pago"),
        "dia_solo_lectura": _entero(
            datos.get("dia_solo_lectura", DIA_SOLO_LECTURA_MINIMO), DIA_SOLO_LECTURA_MINIMO, 365,
            "El día de sólo lectura",
        ),
        "prorroga_hasta": datos.get("prorroga_hasta"),
        "contrato_ref": _texto(datos.get("contrato_ref"), 200, "La referencia del contrato"),
        **facturacion,
        "retefuente_pct": _porcentaje(datos.get("retefuente_pct"), "La retefuente"),
        "reteica_pct": _porcentaje(datos.get("reteica_pct"), "La reteICA"),
        "reteiva_pct": _porcentaje(datos.get("reteiva_pct"), "La reteIVA"),
    }
    if modo == "automatico" and not limpio["contrato_ref"]:
        raise DatoInvalido(
            "El modo automático necesita la referencia del contrato firmado o de los términos "
            "aceptados: sin eso no hay base para restringir la cuenta de nadie."
        )

    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if cliente is None:
            raise NoEncontrado(CLIENTE_DESCONOCIDO)
        if modo == "automatico" and es_el_de_siempre(cliente):
            raise Conflicto(
                "El cliente de la base principal queda fuera de la cobranza automática: "
                "su suscripción puede ser manual, nunca automática."
            )
        ahora = datetime.now(timezone.utc)
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
        if sus is None:
            sus = Suscripcion(cliente_slug=slug, creado_por=actor, creado_en=ahora)
            reg.add(sus)
        for campo, valor in limpio.items():
            setattr(sus, campo, valor)
        sus.actualizado_por = actor
        sus.actualizado_en = ahora
        try:
            reg.commit()
        except IntegrityError as e:
            reg.rollback()
            raise Conflicto(
                "Alguien acaba de cargar la suscripción de este cliente: recarga la cartera y vuelve a intentar."
            ) from e
        return _suscripcion_dict(sus)
    finally:
        reg.close()


def emitir_factura(slug: str, datos: dict, actor: str, *, hoy: date | None = None) -> dict:
    """Registra una cuenta de cobro (o factura) ya emitida fuera de RECABRA.

    El subtotal, si no viene, es lo pactado por los meses del período; el
    vencimiento, si no viene, es la emisión más el plazo de pago. Las
    retenciones estimadas y el neto salen de los porcentajes de la suscripción.
    Nombre y NIT se COPIAN a la factura: es la constancia de a quién se le cobró.

    Un mes se cobra una sola vez: ninguna cuenta de cobro viva de la misma
    suscripción puede cubrir un mes de éste (409). Antes se comparaba el texto
    del período, y «2026-11», «2026-11..2026-12» y «2026-11..2026-11» entraban
    las tres (revisión de C2). El período se guarda normalizado
    (``2026-11..2026-11`` → ``2026-11``), y el subtotal —escrito o calculado—
    no pasa de ``TOPE_COP`` (422).
    """
    from app.clientes import sesion_registro
    from app.models.cobro import FacturaCobro, Suscripcion
    from app.models.models import ClienteRow

    dia = hoy or hoy_en_colombia()
    periodo = periodo_normalizado(datos.get("periodo") or "")
    desde, hasta = rango_del_periodo(periodo)
    meses = hasta - desde + 1
    numero = _texto(datos.get("numero"), 40, "El número")
    if numero is None:
        raise DatoInvalido("El número de la cuenta de cobro es obligatorio.")
    cufe = _texto(datos.get("cufe"), 200, "El CUFE")
    emitida_el = datos.get("emitida_el") or dia
    iva = _entero(datos.get("iva_cop") or 0, 0, 1_000_000_000, "El IVA")
    descuento = _entero(datos.get("descuento_transferencia_cop") or 0, 0, TOPE_COP, "El descuento por transferencia")

    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if cliente is None:
            raise NoEncontrado(CLIENTE_DESCONOCIDO)
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
        if sus is None:
            raise Conflicto(
                "Este cliente no tiene suscripción: está exento de la cobranza. "
                "Carga su suscripción antes de emitirle una cuenta de cobro."
            )
        if datos.get("subtotal_cop") is None:
            subtotal = sus.valor_cop * sus.cantidad * meses
            if subtotal > TOPE_COP:
                raise DatoInvalido(
                    f"Lo pactado por {meses} meses da {_miles(subtotal)} pesos: pasa el tope de "
                    f"{_miles(TOPE_COP)} de una cuenta de cobro. Pártela en períodos más cortos."
                )
        else:
            subtotal = _entero(datos.get("subtotal_cop"), 0, TOPE_COP, "El subtotal")
        total = subtotal + iva
        if total <= 0:
            raise DatoInvalido("Una cuenta de cobro por cero pesos no se registra.")
        if descuento >= total:
            raise DatoInvalido("El descuento por transferencia tiene que ser menor que el total de la cuenta de cobro.")
        vence_el = datos.get("vence_el") or (emitida_el + timedelta(days=sus.plazo_pago_dias))
        if vence_el < emitida_el:
            raise DatoInvalido("La cuenta de cobro no puede vencer antes de emitirse.")

        vivas = (
            reg.query(FacturaCobro)
            .filter(FacturaCobro.suscripcion_id == sus.id, FacturaCobro.estado != "anulada")
            .order_by(FacturaCobro.id)
            .all()
        )
        for viva in vivas:
            try:
                otra_desde, otra_hasta = rango_del_periodo(viva.periodo)
            except DatoInvalido:
                continue
            if otra_desde <= hasta and desde <= otra_hasta:
                raise Conflicto(
                    f"Ya hay una cuenta de cobro viva que cubre meses de {periodo} para este cliente "
                    f"({viva.numero}, {viva.periodo}): un mes se cobra una sola vez. Si salió mal, "
                    "anúlala primero."
                )
        if reg.query(FacturaCobro.id).filter(FacturaCobro.numero == numero).first() is not None:
            raise Conflicto(f"El número {numero} ya está usado: los números no se repiten, ni los de una anulada.")

        retenciones = retenciones_estimadas(sus, subtotal, iva)
        ahora = datetime.now(timezone.utc)
        factura = FacturaCobro(
            suscripcion_id=sus.id,
            cliente_slug=slug,
            cliente_nombre=sus.razon_social or cliente.nombre,
            nit=sus.nit,
            periodo=periodo,
            numero=numero,
            cufe=cufe,
            emitida_el=emitida_el,
            vence_el=vence_el,
            subtotal_cop=subtotal,
            iva_cop=iva,
            total_cop=total,
            retenciones_estimadas_cop=retenciones,
            neto_esperado_cop=total - retenciones,
            descuento_transferencia_cop=descuento,
            estado="emitida",
            en_disputa=False,
            creado_por=actor,
            creado_en=ahora,
            actualizado_por=actor,
            actualizado_en=ahora,
        )
        reg.add(factura)
        try:
            reg.commit()
        except IntegrityError as e:
            reg.rollback()
            raise Conflicto(
                "Otra cuenta de cobro con ese período o ese número acaba de registrarse: recarga la cartera."
            ) from e
        return _factura_dict(factura, [], dia)
    finally:
        reg.close()


def registrar_pago(factura_id: int, datos: dict, actor: str, *, hoy: date | None = None,
                   en_linea: bool = False) -> dict:
    """Un pago manual contra UNA factura: lo recibido, lo que el supermercado
    retuvo y la referencia del banco (obligatoria, y repetible: la misma
    transferencia puede pagar varias cuentas de cobro, una parte en cada una).

    Si con esto la factura queda saldada, pasa a ``pagada``. Y si la operadora
    marcó ``levantar_estado`` y el cliente quedó al día, el estado de cuenta
    vuelve a ``activo`` firmado por ``sistema:cobranza``; si no quedó al día, o
    no lo marcó, el estado no se toca.

    **El descuento por transferencia** (2026-11-25): un pago por
    ``transferencia`` que, sumándole el descuento de la cuenta de cobro, la deja
    saldada, lleva ese descuento (``descuento_cop``, lo que haga falta hasta el
    total y no más) y cuenta como pagado. Un abono que no la salda no lleva
    descuento; el pago que la cierre, sí. ``otro`` y ``en_linea`` no llevan
    descuento: es por transferencia.

    ``en_linea=True`` lo usa sólo el pago confirmado por Wompi
    (``services/pago_en_linea.py``): es la única manera de registrar el medio
    ``en_linea``; la consola no puede elegirlo.
    """
    from app.clientes import sesion_registro
    from app.models.cobro import MEDIO_CON_DESCUENTO, MEDIOS_DE_LA_CONSOLA, FacturaCobro, PagoCobro

    dia = hoy or hoy_en_colombia()
    medio = (datos.get("medio") or "transferencia").strip().lower()
    if en_linea:
        medio = "en_linea"
    elif medio not in MEDIOS_DE_LA_CONSOLA:
        raise DatoInvalido(f"Medio inválido: debe ser uno de {', '.join(MEDIOS_DE_LA_CONSOLA)}.")
    recibido = _entero(datos.get("valor_recibido_cop"), 0, TOPE_COP, "El valor recibido")
    retefuente = _entero(datos.get("retefuente_cop") or 0, 0, TOPE_COP, "La retefuente")
    reteica = _entero(datos.get("reteica_cop") or 0, 0, TOPE_COP, "La reteICA")
    reteiva = _entero(datos.get("reteiva_cop") or 0, 0, TOPE_COP, "La reteIVA")
    if recibido + retefuente + reteica + reteiva <= 0:
        raise DatoInvalido("Un pago por cero pesos no se registra.")
    ref = _texto(datos.get("ref_externa"), 120, "La referencia")
    if ref is None:
        raise DatoInvalido("La referencia del pago es obligatoria (la del banco, o la del recibo).")
    recibido_el = datos.get("recibido_el") or dia
    if recibido_el > dia:
        raise DatoInvalido("Un pago no se registra con fecha futura.")

    reg = sesion_registro()
    try:
        factura = reg.query(FacturaCobro).filter(FacturaCobro.id == factura_id).with_for_update().first()
        if factura is None:
            raise NoEncontrado(FACTURA_DESCONOCIDA)
        if factura.estado != "emitida":
            raise Conflicto(f"Esta cuenta de cobro está {factura.estado}: no recibe pagos.")
        previos = reg.query(PagoCobro).filter(PagoCobro.factura_id == factura.id).all()
        falta = factura.total_cop - abonado(previos)
        cubre = recibido + retefuente + reteica + reteiva
        descuento = 0
        if medio == MEDIO_CON_DESCUENTO and (factura.descuento_transferencia_cop or 0) > 0:
            if cubre + factura.descuento_transferencia_cop >= falta - TOLERANCIA_COP:
                descuento = max(0, min(factura.descuento_transferencia_cop, falta - cubre))
        if cubre > falta + TOLERANCIA_COP:
            raise Conflicto(
                f"El pago supera lo que falta de esta cuenta de cobro ({_miles(falta)} pesos). Si la "
                "transferencia pagó varias, registra en cada una la parte que le toca, con la misma "
                "referencia."
            )
        pago = PagoCobro(
            factura_id=factura.id,
            medio=medio,
            valor_recibido_cop=recibido,
            retefuente_cop=retefuente,
            reteica_cop=reteica,
            reteiva_cop=reteiva,
            descuento_cop=descuento,
            certificado_recibido=bool(datos.get("certificado_recibido")),
            ref_externa=ref,
            estado="aprobado",
            recibido_el=recibido_el,
            registrado_por=actor,
            creado_en=datetime.now(timezone.utc),
        )
        reg.add(pago)
        pagos = previos + [pago]
        if factura_saldada(factura, pagos):
            factura.estado = "pagada"
            factura.pagada_el = max(p.recibido_el for p in pagos if p.estado == "aprobado")
        factura.actualizado_por = actor
        factura.actualizado_en = datetime.now(timezone.utc)
        reg.commit()
        slug, suscripcion_id = factura.cliente_slug, factura.suscripcion_id
        resultado = {"factura": _factura_dict(factura, pagos, dia), "pago": _pago_dict(pago), "estado_cuenta": None}
    finally:
        reg.close()

    if datos.get("levantar_estado"):
        try:
            resultado["estado_cuenta"] = levantar_si_corresponde(
                slug, de_la_suscripcion=suscripcion_id, hoy=dia,
            )
        except NoEncontrado:
            # El cliente de esta factura ya no existe (se borró y la factura
            # quedó de constancia): no hay estado que levantar.
            resultado["estado_cuenta"] = {"movido": False, "razon": "sin_cliente"}
    return resultado


def _factura_para_cambiar(reg, factura_id: int):
    from app.models.cobro import FacturaCobro

    factura = reg.query(FacturaCobro).filter(FacturaCobro.id == factura_id).with_for_update().first()
    if factura is None:
        raise NoEncontrado(FACTURA_DESCONOCIDA)
    return factura


def _pagos_de(reg, factura_id: int) -> list:
    from app.models.cobro import PagoCobro

    return reg.query(PagoCobro).filter(PagoCobro.factura_id == factura_id).all()


def anular_factura(factura_id: int, motivo: str, actor: str, *, hoy: date | None = None) -> dict:
    """Una cuenta de cobro que salió mal se anula, con motivo. No se borra: el
    número queda usado. Una con pagos no se anula (habría que devolver plata)."""
    from app.clientes import sesion_registro

    motivo = _texto(motivo, 300, "El motivo")
    if motivo is None:
        raise DatoInvalido("El motivo es obligatorio.")
    reg = sesion_registro()
    try:
        factura = _factura_para_cambiar(reg, factura_id)
        if factura.estado == "anulada":
            raise Conflicto("Esta cuenta de cobro ya está anulada.")
        pagos = _pagos_de(reg, factura.id)
        if factura.estado == "pagada" or abonado(pagos) > 0:
            raise Conflicto("Esta cuenta de cobro tiene pagos registrados: no se anula.")
        factura.estado = "anulada"
        factura.motivo_anulacion = motivo
        factura.actualizado_por = actor
        factura.actualizado_en = datetime.now(timezone.utc)
        reg.commit()
        return _factura_dict(factura, pagos, hoy or hoy_en_colombia())
    finally:
        reg.close()


def marcar_disputa(factura_id: int, en_disputa: bool, motivo: str, actor: str, *, hoy: date | None = None) -> dict:
    """Pone o saca la marca de disputa, con motivo. Una factura en disputa no
    cuenta para el atraso: no se le corre la escalera a lo que se discute."""
    from app.clientes import sesion_registro

    motivo = _texto(motivo, 300, "El motivo")
    if motivo is None:
        raise DatoInvalido("El motivo es obligatorio.")
    reg = sesion_registro()
    try:
        factura = _factura_para_cambiar(reg, factura_id)
        if factura.estado != "emitida":
            raise Conflicto(f"Esta cuenta de cobro está {factura.estado}: sólo una emitida se discute.")
        factura.en_disputa = bool(en_disputa)
        factura.motivo_disputa = motivo
        factura.actualizado_por = actor
        factura.actualizado_en = datetime.now(timezone.utc)
        reg.commit()
        return _factura_dict(factura, _pagos_de(reg, factura.id), hoy or hoy_en_colombia())
    finally:
        reg.close()


def olvidar_cliente(reg, slug: str) -> None:
    """Lo que se va con un cliente borrado, en la transacción del borrado: su
    suscripción y su historial de estados SIN suscripción (que colgaría del slug
    y lo heredaría quien lo funde de nuevo). Las facturas, los pagos y el
    historial atado a la suscripción se quedan: son constancia contable, y como
    cuelgan de un id de suscripción que no se vuelve a usar, nadie los hereda."""
    from app.models.cobro import CambioEstadoCuenta, Suscripcion

    reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).delete(synchronize_session=False)
    reg.query(CambioEstadoCuenta).filter(
        CambioEstadoCuenta.cliente_slug == slug,
        CambioEstadoCuenta.suscripcion_id.is_(None),
    ).delete(synchronize_session=False)


# ════════════════════════════════════════════════════════════════════════════
# Lo que ve la dueña del supermercado (C2)
# ════════════════════════════════════════════════════════════════════════════
#
# Su sección «Suscripción» de Configuración, y lo que BloqueoCuenta le muestra
# tras un clic cuando la cuenta está suspendida. Sólo la dueña: el router lo
# pide con `require_owner` (la membresía `owner`, no el rol del token). Su gente
# (admin no dueña, worker, mercaderista) no ve un monto jamás.
#
# Es lo mismo que la cartera de la consola, recortado a UN cliente y sin lo que
# es de RECABRA: ni quién de RECABRA registró qué (correos de la operadora), ni
# las notas de anulación o de disputa, ni la referencia del contrato.

#: Cuántas cuentas de cobro, pagos y cambios de estado ve la dueña: un año.
HISTORIAL_DE_LA_DUENA = 12


def _quien_para_la_duena(actor: str | None) -> str:
    """El actor de un cambio de estado, dicho para la dueña del supermercado:
    el correo de la operadora no es suyo."""
    return "automático" if es_del_sistema(actor) else "RECABRA"


def _factura_para_la_duena(f, pagos, hoy: date) -> dict:
    completo = _factura_dict(f, pagos, hoy)
    return {
        clave: completo[clave]
        for clave in (
            "id", "numero", "periodo", "emitida_el", "vence_el", "subtotal_cop", "iva_cop",
            "total_cop", "retenciones_estimadas_cop", "neto_esperado_cop", "estado", "en_disputa",
            "pagada_el", "abonado_cop", "saldo_cop", "vencida", "dias_atraso",
            "descuento_transferencia_cop", "retenciones_pendientes_cop", "por_transferencia_cop", "en_linea_cop",
        )
    } | {"electronica": bool(f.cufe)}


def mi_suscripcion(slug: str, *, hoy: date | None = None) -> dict:
    """Todo lo que la dueña de ``slug`` necesita para saber qué debe y pagarlo.

    · ``estado``: el de su cuenta, con el motivo (es la dueña: le corresponde).
    · ``suscripcion``: lo pactado y sus datos de facturación (``None`` si el
      cliente no tiene suscripción: está exento, no hay nada que pagar).
    · ``proxima_factura``: la impaga sin disputa que vence primero (la que
      cuenta para el atraso; si todas están en disputa, la que vence primero),
      con total, retenciones estimadas y neto; y, si su cobro es automático y
      la escalera está prendida, desde qué día la cuenta pasaría a sólo
      lectura si sigue impaga (corrida si el aviso formal todavía no salió).
    · ``facturas``, ``pagos`` y ``cambios``: el último año.
    · ``instrucciones_transferencia``: el texto de
      ``COBRO_INSTRUCCIONES_TRANSFERENCIA`` (los datos bancarios viven en el
      entorno, nunca en el repo), o ``None`` si no está configurado. **Sólo
      con suscripción**: el alta es self-service, y sin esto cualquiera que
      fundara un supermercado se llevaba la cuenta bancaria de RECABRA con dos
      pedidos (revisión de C2).
    """
    from sqlalchemy import or_

    from app.clientes import sesion_registro
    from app.models.cobro import CambioEstadoCuenta, FacturaCobro, PagoCobro, Suscripcion
    from app.models.plataforma import EstadoCliente
    from app.services.cobranza_automatica import automatica_prendida, instrucciones_de_transferencia

    dia = hoy or hoy_en_colombia()
    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        fila = reg.query(EstadoCliente).filter(EstadoCliente.slug == slug).first()
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
        facturas, pagos_por_factura = [], {}
        if sus is not None:
            facturas = reg.query(FacturaCobro).filter(FacturaCobro.suscripcion_id == sus.id).all()
            pagos_por_factura = {f.id: [] for f in facturas}
            if facturas:
                for p in reg.query(PagoCobro).filter(PagoCobro.factura_id.in_(list(pagos_por_factura))).all():
                    pagos_por_factura[p.factura_id].append(p)
        # Su historia: la de esta suscripción, más los cambios de antes de que
        # tuviera una (esos cuelgan del slug). Los de una suscripción ajena —la
        # de un cliente borrado que tenía este mismo slug— no son suyos.
        condicion = CambioEstadoCuenta.suscripcion_id.is_(None) & (CambioEstadoCuenta.cliente_slug == slug)
        if sus is not None:
            condicion = or_(condicion, CambioEstadoCuenta.suscripcion_id == sus.id)
        cambios = (
            reg.query(CambioEstadoCuenta).filter(condicion)
            .order_by(CambioEstadoCuenta.en.desc(), CambioEstadoCuenta.id.desc())
            .limit(HISTORIAL_DE_LA_DUENA * 2).all()
        )

        estado = {
            "estado": fila.estado if fila is not None else "activo",
            "motivo": fila.motivo if fila is not None and fila.estado != "activo" else None,
            "cambiado_en": fila.cambiado_en if fila is not None else None,
        }
        cuerpo = {
            "hoy": dia,
            "estado": estado,
            "suscripcion": None,
            "proxima_factura": None,
            "facturas": [],
            "pagos": [],
            "cambios": [
                {"en": c.en, "de": c.de, "a": c.a, "motivo": c.motivo, "por": _quien_para_la_duena(c.actor)}
                for c in cambios
            ],
            "instrucciones_transferencia": None,
            # Si se puede pagar en línea con Wompi (2026-11-25): sólo con las
            # cuatro variables cargadas. Apagado, la pantalla es la de antes.
            "pago_en_linea": False,
        }
        if sus is None:
            return cuerpo
        from app.services.pago_en_linea import configuracion_para

        cuerpo["pago_en_linea"] = configuracion_para(slug) is not None
        cuerpo["instrucciones_transferencia"] = instrucciones_de_transferencia()

        cuerpo["suscripcion"] = {
            clave: getattr(sus, clave)
            for clave in (
                "modo", "valor_cop", "unidad", "cantidad", "periodicidad_meses", "plazo_pago_dias",
                "dia_solo_lectura", "prorroga_hasta", "razon_social", "nit", "correo_facturacion",
                "municipio", "retefuente_pct", "reteica_pct", "reteiva_pct",
            )
        }
        recientes = sorted(facturas, key=lambda f: (f.emitida_el or f.vence_el, f.id), reverse=True)
        cuerpo["facturas"] = [
            _factura_para_la_duena(f, pagos_por_factura[f.id], dia) for f in recientes[:HISTORIAL_DE_LA_DUENA]
        ]
        # La próxima es la que cuenta para el atraso: la impaga SIN disputa que
        # vence primero. Si la más vieja está en disputa y otra no, mostrar la
        # discutida escondía que la otra la va a dejar en sólo lectura.
        impagas = sorted(
            (f for f in facturas if f.estado == "emitida"), key=lambda f: (f.en_disputa, f.vence_el, f.id),
        )
        if impagas:
            primera = impagas[0]
            proxima = _factura_para_la_duena(primera, pagos_por_factura[primera.id], dia)
            proxima["solo_lectura_desde"] = None
            if sus.modo == "automatico" and automatica_prendida() and not primera.en_disputa:
                avisada = avisos_formales(reg, sus, facturas, dia).get(primera.id)
                proxima["solo_lectura_desde"] = fecha_de_solo_lectura(sus, primera, avisada or dia)
            cuerpo["proxima_factura"] = proxima
        from app.services import cobro_por_sede

        if cobro_por_sede.aplica_a(slug):
            # El cobro por sede (2026-11-27): «Sedes de tu plan» y, si la
            # próxima cuenta salió de una propuesta, su renglón por sede.
            cuerpo["cobro_por_sede"] = True
            if cuerpo.get("proxima_factura"):
                cuerpo["proxima_factura"]["por_sede"] = cobro_por_sede.detalle_de_la_factura(
                    reg, cuerpo["proxima_factura"]["id"])
        numeros = {f.id: f.numero for f in facturas}
        pagos = sorted(
            (p for lista in pagos_por_factura.values() for p in lista if p.estado == "aprobado"),
            key=lambda p: (p.recibido_el, p.id), reverse=True,
        )
        cuerpo["pagos"] = [
            {
                "recibido_el": p.recibido_el,
                "factura_numero": numeros.get(p.factura_id),
                "valor_recibido_cop": p.valor_recibido_cop,
                "medio": p.medio,
                "descuento_cop": p.descuento_cop or 0,
                "retenciones_cop": (p.retefuente_cop or 0) + (p.reteica_cop or 0) + (p.reteiva_cop or 0),
                "certificado_recibido": bool(p.certificado_recibido),
                "ref_externa": p.ref_externa,
            }
            for p in pagos[: HISTORIAL_DE_LA_DUENA * 2]
        ]
        return cuerpo
    finally:
        reg.close()


# Un NIT colombiano: el número (con o sin puntos) y, si va, el dígito de
# verificación después de un guion. «900.123.456-7», «900123456», «1234567».
_NIT = re.compile(r"\d{5,12}(-\d)?")


def _obligatorios_de_la_duena(limpio: dict) -> None:
    """Lo que la dueña no puede dejar vacío ni mal escrito (2026-11-22): una
    «Razón social» vacía se guardaba con «Datos de facturación guardados…» y
    las cuentas de cobro salían sin a nombre de quién. El NIT, con forma de
    NIT. El dígito de verificación no se recalcula: RECABRA lo revisa al
    emitir."""
    if not limpio.get("razon_social"):
        raise DatoInvalido("Falta la razón social: es a nombre de quién salen las cuentas de cobro.")
    nit = limpio.get("nit")
    if not nit:
        raise DatoInvalido("Falta el NIT.")
    if not _NIT.fullmatch(re.sub(r"[.\s]", "", nit)):
        raise DatoInvalido("El NIT va con números, y si lleva dígito de verificación, después de un guion: 900.123.456-7.")


def actualizar_facturacion(slug: str, datos: dict, actor: str) -> dict:
    """La dueña corrige sus datos de facturación: razón social, NIT, correo de
    facturación y municipio. Nada más de la suscripción —el precio, el plazo y
    la escalera son lo pactado con RECABRA—, y valen para las cuentas de cobro
    que se emitan desde ahora: las ya emitidas guardan la copia de su día.

    Sin suscripción no hay datos que guardar (409)."""
    from app.clientes import sesion_registro
    from app.models.cobro import Suscripcion

    limpio = _datos_de_facturacion(datos)
    slug = (slug or "").strip().lower()
    reg = sesion_registro()
    try:
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).with_for_update().first()
        if sus is None:
            raise Conflicto(
                "Este supermercado no tiene una suscripción registrada en RECABRA: "
                "no hay datos de facturación que guardar."
            )
        _obligatorios_de_la_duena(limpio)
        for campo, valor in limpio.items():
            setattr(sus, campo, valor)
        sus.actualizado_por = actor
        sus.actualizado_en = datetime.now(timezone.utc)
        reg.commit()
        return dict(limpio)
    finally:
        reg.close()
