"""El cobro por sede (decisión del dueño, 2026-11-27). Las tablas, en
``models/sedes_del_plan.py``.

El problema que arregla: el dueño pagaba UNA sede al activar, creaba tres y
hacía contratos en las tres; la cantidad cobrada quedaba fija en la suscripción.

── La regla ───────────────────────────────────────────────────────────────────

1. Se cobra por sede y por **mes calendario**. Una sede está «en tu plan» en un
   mes si entró en la cuenta de ese mes (la cuenta PROPUESTA que arma RECABRA al
   contar) o si se agregó (se pagó) durante el mes.
2. Una sede que no está en el plan no GUARDA contratos, reservas ni
   planogramas: se arman en pantalla y se ve el total; dibujarla sigue libre.
   **La compuerta es la de siempre** (``app/plan.py``): las dependencias que ya
   declaran las rutas que escriben marcan la sesión de la base del cliente
   (``marcar``) y, al guardar (``before_flush`` de ESA sesión), se miran los
   contratos, las reservas y los planogramas que se van a escribir: si alguno es
   de una sede fuera del plan, nada se guarda (``SedeFueraDelPlan`` → 402 con
   ``X-Plan: sede``). Así no hace falta que cada una de las ~25 rutas sepa de
   dónde sacar la sede, y la planilla —todo o nada— dice qué sedes faltan.
3. Agregar una sede: hasta el día 15 inclusive se paga el mes completo; desde
   el 16, la mitad. Lo mismo al activar el plan: la activación es agregar LA
   sede desde la que se activa.
4. Lo pagado de un mes no se devuelve.
5. La cuenta de cada mes cobra sólo las sedes EN USO el día que se arma:
   contratos vivos o por venir, reservas vivas sin caducar o planogramas
   publicados. Sin ninguna, $ 0.
6. RECABRA cuenta al empezar el mes (la vuelta de mantenimiento) y deja la
   cuenta PROPUESTA para que la operadora la emita. Contar es leer la base del
   cliente: por ``sesion_de_paso``, en sólo lectura, con constancia en
   ``bitacora_plataforma`` (``sedes_contadas``) que le llega al reporte de
   transparencia del cliente.
7. El 20 % por 6 sedes o más se calcula cada mes con las sedes en uso de esa
   cuenta. La sede que se agrega a mitad de mes paga el precio normal.
8. La identidad de la sede: ver ``models/sedes_del_plan.py``.
9. Sólo los clientes con fila de plan (los que nacen en la app) y sin una
   suscripción de precio acordado; la operadora lo cambia por cliente.
10. Al encender, lo que está en uso queda en el plan hasta fin de mes y entra
    en la cuenta siguiente; nada se cobra hacia atrás.

── El interruptor ─────────────────────────────────────────────────────────────

``COBRO_POR_SEDE`` (``1``, ``true``, ``si``/``sí``, ``on``; como
``CHAT_DE_SERVICIO``). Apagado, nada de este módulo corre: la compuerta, las
pantallas, la consola, las cuentas y la activación son las de antes.
"""
from __future__ import annotations

import json
import logging
import os
import threading
import time
from calendar import monthrange
from datetime import date, datetime, timezone

from sqlalchemy import event
from sqlalchemy.exc import IntegrityError

log = logging.getLogger("recabra.cobro_por_sede")

VALORES_ENCENDIDO = frozenset({"1", "true", "si", "sí", "on"})
ACTOR_SISTEMA = "sistema:cobro_por_sede"
#: Hasta este día del mes se paga el mes completo; desde el siguiente, la mitad.
DIA_DE_LA_MITAD = 15
#: Mientras la cuenta del mes no se contó, las sedes del mes anterior SIGUEN en
#: el plan, sin fecha tope: una falla nuestra (la base no se leyó) no le corta
#: nada a un cliente que paga —el sistema nunca corta solo—. El conteo se
#: reintenta en cada vuelta de mantenimiento y, desde este día del mes sin
#: contar, la consola lo marca y sale UN correo a quienes operan.
DIA_DEL_AVISO_SIN_CONTAR = 2
#: La marca que las dependencias de la compuerta dejan en la sesión del pedido.
MARCA = "cobro_por_sede"
#: La cabecera del 402 (``X-Plan``) y la de las sedes que faltan.
PLAN_SEDE = "sede"
CABECERA_SEDES = "X-Plan-Sede"

MESES = ("enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto",
         "septiembre", "octubre", "noviembre", "diciembre")


def encendido() -> bool:
    return (os.getenv("COBRO_POR_SEDE") or "").strip().lower() in VALORES_ENCENDIDO


class ErrorDeSede(Exception):
    """El texto va tal cual al ``detail``."""

    status = 422


class NoEncontrado(ErrorDeSede):
    status = 404


class Conflicto(ErrorDeSede):
    status = 409


class SedeFueraDelPlan(Exception):
    """Lo que levanta la compuerta al guardar: nada se guarda. Sin montos: lo
    lee cualquiera que pueda escribir, también delante de un proveedor."""

    def __init__(self, sedes: list[str], ejemplo: str | None = None):
        self.sedes = sedes
        self.ejemplo = ejemplo if ejemplo in sedes else None
        super().__init__(texto_fuera_del_plan(sedes, self.ejemplo))


#: La sede de ejemplo, en una cuenta con el cobro por sede (decisión del dueño,
#: 2026-11-28): es para practicar; nunca está en el plan ni se paga.
TEXTO_EJEMPLO = (
    "La sede de ejemplo es para practicar: en ella no se guardan contratos, reservas ni planogramas nuevos. "
    "Para trabajar de verdad, usa una sede propia. La sede de ejemplo se puede borrar desde su franja «Ejemplo». "
    "Lo que armaste sigue en pantalla."
)


def texto_fuera_del_plan(sedes: list[str], ejemplo: str | None = None) -> str:
    if ejemplo and ejemplo in sedes:
        return TEXTO_EJEMPLO
    nombres = [s if s else "(sin sede)" for s in sedes]
    if any(not s for s in sedes):
        return ("Este espacio no tiene sede, y con el cobro por sede no se puede saber si está en el plan. "
                "Escríbele a RECABRA. Lo que armaste sigue en pantalla.")
    if len(nombres) == 1:
        return (f"La sede {nombres[0]} no está en el plan: para guardar, hay que agregarla. "
                "Lo que armaste sigue en pantalla.")
    lista = ", ".join(nombres[:-1]) + " y " + nombres[-1]
    return (f"Las sedes {lista} no están en el plan: para guardar, hay que agregarlas. "
            "No se guardó nada; lo que armaste sigue en pantalla.")


# ─── Fechas ──────────────────────────────────────────────────────────────────

def hoy() -> date:
    from app import fechas

    return fechas.hoy()


def periodo_de(dia: date) -> str:
    return f"{dia.year:04d}-{dia.month:02d}"


def periodo_siguiente(periodo: str) -> str:
    a, m = int(periodo[:4]), int(periodo[5:7])
    return f"{a + (m == 12):04d}-{1 if m == 12 else m + 1:02d}"


def periodo_anterior(periodo: str) -> str:
    a, m = int(periodo[:4]), int(periodo[5:7])
    return f"{a - (m == 1):04d}-{12 if m == 1 else m - 1:02d}"


def fin_del_mes(dia: date) -> date:
    return date(dia.year, dia.month, monthrange(dia.year, dia.month)[1])


def con_mitad(dia: date) -> bool:
    """Desde el 16, la mitad (hasta el 15 inclusive, el mes completo)."""
    return dia.day > DIA_DE_LA_MITAD


def fecha_larga(dia: date) -> str:
    return f"{dia.day} de {MESES[dia.month - 1]}"


def normalizar(nombre) -> str:
    return " ".join(str(nombre or "").split()).upper()


def _utc(x):
    if x is None:
        return None
    return x if x.tzinfo else x.replace(tzinfo=timezone.utc)


def _dia_de(instante) -> str | None:
    from app.fechas import ZONA_DEL_NEGOCIO

    if instante is None:
        return None
    return _utc(instante).astimezone(ZONA_DEL_NEGOCIO).date().isoformat()


# ─── La regla de cada cliente ────────────────────────────────────────────────

_TTL = 60.0
_cache: dict[str, tuple[bool, float]] = {}
_candado = threading.Lock()


def invalidar(slug: str | None = None) -> None:
    with _candado:
        if slug is None:
            _cache.clear()
        else:
            _cache.pop(slug, None)


def _precios_de_lista() -> set[int]:
    """Los valores por sede que salen de las variables (transferencia, en línea
    y sus versiones con el descuento por cantidad): una suscripción con otro
    valor es de un precio acordado."""
    from app.services.plan import precio

    p = precio()
    if p is None or p["unidad"] != "sede_mes":
        return set()
    valores = {p["valor_cop"]}
    from app.services.pago_en_linea import _entero

    en_linea = _entero(os.getenv("PLAN_PRECIO_EN_LINEA_COP"))
    if en_linea:
        valores.add(en_linea)
    d = p.get("descuento")
    if d:
        valores |= {round(v * (100 - d["pct"]) / 100) for v in list(valores)}
    return valores


def decision_por_defecto(reg, slug: str) -> tuple[bool, str]:
    """``(por_sede, motivo)`` para un cliente que todavía no tiene fila: entra
    quien nació en la app (tiene fila de plan) y no tiene una suscripción de
    precio acordado; quien no tiene fila de plan (completo, como los de antes)
    no entra."""
    from app.models.cobro import Suscripcion
    from app.models.plan import PlanDeCliente

    plan = reg.query(PlanDeCliente).filter(PlanDeCliente.slug == slug).first()
    if plan is None:
        return False, "Sin fila de plan: completo, como los clientes de antes."
    sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
    if sus is not None:
        de_lista = (sus.unidad == "sede_mes" and (sus.periodicidad_meses or 1) == 1
                    and int(sus.valor_cop or 0) in _precios_de_lista())
        if not de_lista:
            return False, "Suscripción con precio acordado: sigue con la cantidad que escribe la operadora."
    return True, "Activado desde la app: se cobra por sede."


def regla_de(slug: str) -> bool:
    """Si a este cliente se le cobra por sede. La primera vez se decide y se
    escribe (``decision_por_defecto``)."""
    ahora = time.monotonic()
    with _candado:
        g = _cache.get(slug)
        if g is not None and g[1] > ahora:
            return g[0]
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import ReglaDeCobroPorSede
    from app.plan import PLAN_PAGO, plan_de

    reg = sesion_registro()
    try:
        fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        if fila is None:
            por_sede, motivo = decision_por_defecto(reg, slug)
            pago = plan_de(slug) == PLAN_PAGO
            fila = ReglaDeCobroPorSede(
                slug=slug, por_sede=por_sede, origen="automatico", motivo=motivo, cambiado_por=ACTOR_SISTEMA,
                cambiado_en=datetime.now(timezone.utc), sembrar_pendiente=bool(por_sede and pago),
                primer_periodo=periodo_de(hoy()) if por_sede and pago else None,
            )
            reg.add(fila)
            try:
                reg.commit()
            except IntegrityError:
                reg.rollback()
                fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).one()
        valor = bool(fila.por_sede)
    finally:
        reg.close()
    with _candado:
        _cache[slug] = (valor, ahora + _TTL)
    return valor


def redecidir(slug: str) -> None:
    """La operadora guardó la suscripción: si la regla de este cliente la había
    puesto el sistema (no ella), se vuelve a decidir con la suscripción nueva
    (un precio acordado lo saca; el de lista lo deja). Lo que puso ella, no."""
    if not encendido():
        return
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import ReglaDeCobroPorSede
    from app.plan import PLAN_PAGO, plan_de

    reg = sesion_registro()
    try:
        fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        if fila is None or fila.origen != "automatico":
            return
        por_sede, motivo = decision_por_defecto(reg, slug)
        if por_sede == bool(fila.por_sede):
            return
        fila.por_sede, fila.motivo, fila.cambiado_en = por_sede, motivo, datetime.now(timezone.utc)
        if por_sede and plan_de(slug) == PLAN_PAGO and fila.primer_periodo is None:
            fila.sembrar_pendiente, fila.primer_periodo = True, periodo_de(hoy())
        reg.commit()
    finally:
        reg.close()
    invalidar(slug)


def aplica_a(slug: str) -> bool:
    if not encendido() or not slug:
        return False
    from app.clientes import buscar, es_el_de_siempre

    cliente = buscar(slug)
    if cliente is None or es_el_de_siempre(cliente):
        return False
    return regla_de(slug)


def cambiar_regla(slug: str, por_sede: bool, motivo: str, actor: str) -> dict:
    """La operadora pone o saca a un cliente de la regla, con motivo."""
    from app.clientes import sesion_registro
    from app.models.models import ClienteRow
    from app.models.sedes_del_plan import ReglaDeCobroPorSede
    from app.plan import PLAN_PAGO, plan_de

    motivo = " ".join(str(motivo or "").split())
    if not motivo:
        raise ErrorDeSede("El motivo es obligatorio.")
    if len(motivo) > 300:
        raise ErrorDeSede("El motivo no puede pasar de 300 caracteres.")
    reg = sesion_registro()
    try:
        if reg.query(ClienteRow.slug).filter(ClienteRow.slug == slug).first() is None:
            raise NoEncontrado("No hay un cliente con ese código.")
        fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        pago = plan_de(slug) == PLAN_PAGO
        ahora = datetime.now(timezone.utc)
        era = bool(fila.por_sede) if fila is not None else False
        if fila is None:
            fila = ReglaDeCobroPorSede(slug=slug, por_sede=bool(por_sede), origen="operadora", cambiado_por=actor,
                                       cambiado_en=ahora, sembrar_pendiente=False)
            reg.add(fila)
        entra = bool(por_sede) and not era
        fila.por_sede, fila.origen, fila.motivo = bool(por_sede), "operadora", motivo
        fila.cambiado_por, fila.cambiado_en = actor, ahora
        if por_sede and (entra or fila.primer_periodo is None) and pago:
            # Entra con el plan pago: lo que está en uso queda en el plan este
            # mes y entra en la cuenta siguiente (regla 10).
            fila.sembrar_pendiente = True
            fila.primer_periodo = periodo_de(hoy())
        reg.commit()
        cuerpo = _regla_dict(fila)
    finally:
        reg.close()
    invalidar(slug)
    return cuerpo


def _regla_dict(fila) -> dict:
    return {
        "por_sede": bool(fila.por_sede), "origen": fila.origen, "motivo": fila.motivo,
        "cambiado_por": fila.cambiado_por, "cambiado_en": _utc(fila.cambiado_en).isoformat() if fila.cambiado_en else None,
        "primer_periodo": fila.primer_periodo,
    }


# ─── Lo que hay en la base del cliente ───────────────────────────────────────

def _ejemplo(db) -> str | None:
    from app.services import sede_de_ejemplo

    return sede_de_ejemplo.nombre(db)


def sedes_dibujadas(db) -> list[str]:
    """Las sedes con plano, sin la de ejemplo."""
    from app.models.models import LayoutSnapshot

    ejemplo = _ejemplo(db)
    nombres = {normalizar(s) for (s,) in db.query(LayoutSnapshot.sede).all()}
    nombres.discard("")
    if ejemplo:
        nombres.discard(ejemplo)
    return sorted(nombres)


def _sede_del_espacio(sede, codigo) -> str:
    """La sede de un espacio; los viejos sin ``sede`` la llevan en el código
    («SEDE-CODE»). Vacío si no hay forma de saberla."""
    nombre = normalizar(sede)
    if nombre:
        return nombre
    codigo = normalizar(codigo)
    return codigo.split("-", 1)[0] if "-" in codigo else ""


def en_uso(db, dia: date | None = None) -> dict[str, dict]:
    """``{SEDE: {"contratos", "reservas", "planogramas"}}`` de las sedes en uso
    hoy (sin la de ejemplo ni lo que no tiene sede):

    · contratos que no se cancelaron ni se reemplazaron y no terminaron (los
      vigentes y los que empiezan después: un contrato firmado ocupa la sede);
    · reservas vivas sin caducar (también las provisionales de participación);
    · planogramas con una versión publicada sin retirar (sigue vigente la
      última aunque venza su «hasta»; se deja de contar al retirarla con
      «Retirar el planograma publicado», 2026-11-28).
    Sólo lee."""
    from app.models.models import Space, SpaceLease
    from app.models.planogramas import Planograma, VersionDePlanograma
    from app.models.vender import ReservaDeEspacio
    from app.services.historial import bajas_efectivas, cerrados_a_mano, tramo_devengado

    dia = dia or hoy()
    ejemplo = _ejemplo(db)
    uso: dict[str, dict] = {}

    def sumar(sede: str, clave: str) -> None:
        if not sede or sede == ejemplo:
            return
        uso.setdefault(sede, {"contratos": 0, "reservas": 0, "planogramas": 0})[clave] += 1

    filas = (db.query(SpaceLease, Space.sede, Space.code)
             .join(Space, Space.id == SpaceLease.space_id)
             .filter(SpaceLease.end_date >= dia).all())
    ids = [lease.id for lease, _s, _c in filas]
    cerrados = cerrados_a_mano(db, ids)
    bajas = bajas_efectivas(db, [i for i in ids if cerrados.get(i) == "cancelado"])
    for lease, sede, codigo in filas:
        tramo = tramo_devengado(lease, cerrados, bajas, dia)
        if tramo is not None and tramo[1] >= dia:
            sumar(_sede_del_espacio(sede, codigo), "contratos")
    for sede, codigo in (db.query(Space.sede, Space.code)
                         .join(ReservaDeEspacio, ReservaDeEspacio.space_id == Space.id)
                         .filter(ReservaDeEspacio.estado == "viva", ReservaDeEspacio.caduca >= dia).all()):
        sumar(_sede_del_espacio(sede, codigo), "reservas")
    from app.models.participaciones import Participacion

    for sede, codigo in (db.query(Space.sede, Space.code)
                         .join(Participacion, Participacion.space_id == Space.id)
                         .filter(Participacion.estado == "reserva", Participacion.caduca >= dia).all()):
        sumar(_sede_del_espacio(sede, codigo), "reservas")
    for (sede,) in (db.query(Planograma.sede)
                    .filter(Planograma.id.in_(db.query(VersionDePlanograma.planograma_id)
                                              .filter(VersionDePlanograma.retirada_en.is_(None)))).all()):
        sumar(normalizar(sede), "planogramas")
    return uso


# ─── Lo que está en el plan (el registro) ────────────────────────────────────

def _fundacion(reg, slug: str):
    from app.models.models import ClienteRow

    return _utc(reg.query(ClienteRow.creado).filter(ClienteRow.slug == slug).scalar())


def _filas(reg, slug: str, periodos):
    from app.models.sedes_del_plan import SedeDelPlan

    creado = _fundacion(reg, slug)
    q = reg.query(SedeDelPlan).filter(SedeDelPlan.cliente_slug == slug, SedeDelPlan.periodo.in_(list(periodos)))
    filas = q.order_by(SedeDelPlan.id).all()
    return [f for f in filas if creado is None or _utc(f.creado_en) >= creado]


def _propuesta_viva(reg, slug: str, periodo: str):
    from app.models.sedes_del_plan import CuentaPropuesta

    return (reg.query(CuentaPropuesta)
            .filter(CuentaPropuesta.cliente_slug == slug, CuentaPropuesta.periodo == periodo,
                    CuentaPropuesta.estado != "descartada").first())


def filas_en_el_plan(reg, slug: str, dia: date) -> dict:
    """``{SEDE: fila}`` de las sedes en el plan ese día (la fila más vieja del
    mes; y las del mes anterior mientras la cuenta del mes no se contó, sin
    fecha tope: ver ``DIA_DEL_AVISO_SIN_CONTAR``)."""
    p = periodo_de(dia)
    anterior = periodo_anterior(p)
    filas = [f for f in _filas(reg, slug, (p, anterior)) if not f.en_papelera]
    actuales: dict = {}
    for f in filas:
        if f.periodo == p:
            actuales.setdefault(f.nombre_sede, f)
    if _propuesta_viva(reg, slug, p) is None:
        for f in filas:
            if f.periodo == anterior:
                actuales.setdefault(f.nombre_sede, f)
    return actuales


def _sembrar_si_hace_falta(reg, slug: str, db) -> None:
    """La regla 10: al encender (con el plan pago), lo que está en uso queda en
    el plan este mes. Lo hace el primer pedido del cliente con su propia base."""
    from app.models.sedes_del_plan import ReglaDeCobroPorSede, SedeDelPlan

    fila = (reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug)
            .with_for_update().first())
    if fila is None or not fila.sembrar_pendiente or not fila.por_sede:
        return
    dia = hoy()
    p = periodo_de(dia)
    with db.no_autoflush:
        uso = en_uso(db, dia)
    ya = set(filas_en_el_plan(reg, slug, dia))
    ahora = datetime.now(timezone.utc)
    for sede in sorted(uso):
        if sede not in ya:
            reg.add(SedeDelPlan(cliente_slug=slug, nombre_sede=sede, periodo=p, origen="al_encender",
                                creado_por=ACTOR_SISTEMA, creado_en=ahora))
    fila.sembrar_pendiente = False
    fila.sembrada_en = ahora
    fila.primer_periodo = fila.primer_periodo or p
    reg.commit()
    if uso:
        log.warning("Cobro por sede: %s entra con %d sede(s) en uso, en el plan hasta fin de mes", slug, len(uso))


def nombres_en_el_plan(slug: str, db=None, dia: date | None = None) -> set[str]:
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        if db is not None:
            _sembrar_si_hace_falta(reg, slug, db)
        return set(filas_en_el_plan(reg, slug, dia or hoy()))
    finally:
        reg.close()


# ─── La compuerta ────────────────────────────────────────────────────────────

def marcar(db, cliente) -> None:
    """Lo llaman las dependencias de la compuerta (``app/plan.py``) en las
    rutas que guardan contratos, reservas o planogramas: si a este cliente se
    le cobra por sede, la sesión del pedido mira qué se va a guardar."""
    if not aplica_a(cliente.slug):
        return
    if MARCA in db.info:
        return
    db.info[MARCA] = cliente.slug
    event.listen(db, "before_flush", _al_guardar)


#: Lo que cambia solo y no es «guardar»: un contrato que vence (lo apaga la
#: lectura) o una reserva que se cierra.
_SOLO_ESTADO_DE_CONTRATO = {"is_active", "status", "updated_at"}
_SOLO_ESTADO_DE_RESERVA = {"estado", "baja_en", "baja_por", "lease_id"}
_SOLO_ESTADO_DE_PARTICIPACION = {"estado", "baja_en", "baja_por", "lease_id", "actualizada_en",
                                 "actualizada_por", "version"}


def _cambio_de_fondo(obj, ignorar: set) -> bool:
    from sqlalchemy import inspect

    estado = inspect(obj)
    for attr in estado.mapper.column_attrs:
        if attr.key in ignorar:
            continue
        if estado.attrs[attr.key].history.has_changes():
            return True
    return False


def sedes_que_se_guardan(session) -> set[str]:
    """Las sedes de lo que esta sesión va a escribir: contratos y reservas
    (por su espacio) y planogramas (por su sede). ``""``: un espacio sin sede."""
    from app.models.models import Space, SpaceLease
    from app.models.participaciones import Participacion
    from app.models.planogramas import Destino, PiezaDePlanograma, Planograma, VersionDePlanograma
    from app.models.vender import ReservaDeEspacio

    sedes: set[str] = set()
    nuevos = set(session.new)

    def del_espacio(obj) -> str:
        espacio = getattr(obj, "space", None) if isinstance(obj, SpaceLease) else None
        if espacio is None and getattr(obj, "space_id", None) is not None:
            espacio = session.get(Space, obj.space_id)
        if espacio is None:
            return ""
        return _sede_del_espacio(espacio.sede, espacio.code)

    with session.no_autoflush:
        for obj in list(session.new) + list(session.dirty):
            if isinstance(obj, SpaceLease):
                if obj not in nuevos and not _cambio_de_fondo(obj, _SOLO_ESTADO_DE_CONTRATO):
                    continue
                sedes.add(del_espacio(obj))
            elif isinstance(obj, ReservaDeEspacio):
                if obj not in nuevos and not _cambio_de_fondo(obj, _SOLO_ESTADO_DE_RESERVA):
                    continue
                sedes.add(del_espacio(obj))
            elif isinstance(obj, Participacion):
                if obj not in nuevos and not _cambio_de_fondo(obj, _SOLO_ESTADO_DE_PARTICIPACION):
                    continue
                sedes.add(del_espacio(obj))
            elif isinstance(obj, (Planograma, Destino)):
                sedes.add(normalizar(obj.sede))
            elif isinstance(obj, (VersionDePlanograma, PiezaDePlanograma)):
                pl = session.get(Planograma, obj.planograma_id) if obj.planograma_id else None
                sedes.add(normalizar(pl.sede) if pl is not None else "")
    return sedes


def _al_guardar(session, _contexto, _instancias) -> None:
    slug = session.info.get(MARCA)
    if not slug:
        return
    sedes = sedes_que_se_guardan(session)
    if not sedes:
        return
    with session.no_autoflush:
        ejemplo = _ejemplo(session)
    # La sede de ejemplo (2026-11-28): con la regla, nunca está en el plan ni
    # se paga; no guarda nada nuevo (es para practicar).
    en_plan = nombres_en_el_plan(slug, session) - ({ejemplo} if ejemplo else set())
    faltan = sorted(s for s in sedes if s not in en_plan)
    if faltan:
        raise SedeFueraDelPlan(faltan, ejemplo)


# ─── Precios ─────────────────────────────────────────────────────────────────

def _mitad_de(valor: int | None) -> int | None:
    # Nunca de más: si el precio fuera impar, se redondea hacia abajo.
    return None if valor is None else valor // 2


def precio_de_agregar(slug: str, dia: date, ya_en_el_plan: int) -> dict | None:
    """Cuánto cuesta agregar una sede HOY: el precio normal (sin el descuento
    por cantidad: se ve en la cuenta siguiente), entero hasta el 15, la mitad
    desde el 16. ``cotizar``: pasaría de las sedes que se cotizan. ``None`` sin
    precio configurado (la pantalla no inventa un número)."""
    from app.services.pago_en_linea import configuracion_para
    from app.services.plan import precio

    p = precio()
    if p is None:
        return None
    conf = configuracion_para(slug)
    mitad = con_mitad(dia)
    t = p["valor_cop"]
    e = conf["en_linea_cop"] if conf else None
    tope = p.get("cotizar_mas_de_sedes") if p["unidad"] == "sede_mes" else None
    return {
        "mitad": mitad,
        "transferencia_mes_cop": t,
        "en_linea_mes_cop": e,
        "transferencia_cop": _mitad_de(t) if mitad else t,
        "en_linea_cop": (_mitad_de(e) if mitad else e) if e else None,
        "cotizar": bool(tope and ya_en_el_plan + 1 > tope),
        "cotizar_mas_de_sedes": tope,
    }


def cuenta_para(slug: str, sedes: int) -> dict | None:
    """La cuenta de un mes con ``sedes`` en uso: por sede, con el 20 % si
    corresponde; total al precio de lista en línea y el descuento por
    transferencia (como las cuentas de hoy). Sin pago en línea, el total es el
    de transferencia y sin descuento."""
    from app.services.pago_en_linea import configuracion_para
    from app.services.plan import precio

    p = precio()
    if p is None:
        return None
    conf = configuracion_para(slug)
    d = p.get("descuento")
    pct = d["pct"] if d and sedes >= d["desde_sede"] else 0
    ut = round(p["valor_cop"] * (100 - pct) / 100)
    ue = round(conf["en_linea_cop"] * (100 - pct) / 100) if conf else None
    tope = p.get("cotizar_mas_de_sedes")
    total = sedes * (ue if ue is not None else ut)
    return {
        "sedes": sedes, "descuento_pct": pct,
        "valor_sede_transferencia_cop": ut, "valor_sede_en_linea_cop": ue,
        "total_cop": total,
        "descuento_transferencia_cop": sedes * (ue - ut) if ue is not None else 0,
        "total_transferencia_cop": sedes * ut,
        "cotizar": bool(tope and sedes > tope),
    }


# ─── Lo que ve el supermercado ───────────────────────────────────────────────

def _solicitudes_pendientes(reg, slug: str) -> list:
    from app.models.sedes_del_plan import SolicitudDeSede

    creado = _fundacion(reg, slug)
    filas = (reg.query(SolicitudDeSede)
             .filter(SolicitudDeSede.cliente_slug == slug, SolicitudDeSede.estado == "pendiente")
             .order_by(SolicitudDeSede.id).all())
    return [f for f in filas if creado is None or _utc(f.creada_en) >= creado]


def para_la_pantalla(db, slug: str, *, es_admin: bool, es_duena: bool) -> dict:
    """``GET /clientes/mi-plan/sedes``, SEGÚN QUIÉN PREGUNTA: el trabajador,
    qué sedes están en el plan y nada más; un administrador, además qué tiene
    en uso cada una y a quién pedírselo; el dueño, además lo pagado, cuánto
    cuesta agregar hoy y la próxima cuenta."""
    from app.clientes import sesion_registro
    from app.plan import plan_de
    from app.services.plan import duenos_de

    if not aplica_a(slug):
        return {"aplica": False}
    dia = hoy()
    reg = sesion_registro()
    try:
        _sembrar_si_hace_falta(reg, slug, db)
        en_plan = filas_en_el_plan(reg, slug, dia)
        pendientes = _solicitudes_pendientes(reg, slug)
        duenos = [d["nombre"] or d["email"] for d in duenos_de(reg, slug)] if es_admin and not es_duena else None
    finally:
        reg.close()
    dibujadas = sedes_dibujadas(db)
    uso = en_uso(db, dia) if es_admin else {}
    pedidas = {f.nombre_sede: f.medio for f in pendientes}
    sedes = []
    for s in sorted(set(dibujadas) | set(en_plan)):
        item: dict = {"sede": s, "en_plan": s in en_plan, "dibujada": s in dibujadas}
        if es_admin:
            item["en_uso"] = uso.get(s)
            item["pedida"] = pedidas.get(s)
        if es_duena and s in en_plan:
            f = en_plan[s]
            item.update({
                "origen": f.origen, "periodo": f.periodo, "mitad": bool(f.mitad), "monto_cop": f.monto_cop,
                "medio": f.medio, "desde": _dia_de(f.creado_en),
            })
        sedes.append(item)
    cuerpo = {
        "aplica": True, "plan": plan_de(slug), "hoy": dia.isoformat(), "periodo": periodo_de(dia),
        "fin_de_mes": fin_del_mes(dia).isoformat(), "dia_de_la_mitad": DIA_DE_LA_MITAD,
        "sede_de_ejemplo": _ejemplo(db), "sedes": sedes,
    }
    if duenos is not None:
        cuerpo["duenos"] = duenos
    if es_duena:
        from app.services.pago_en_linea import configuracion_para
        from app.services.plan import _instrucciones_para

        en_uso_ahora = sorted(s for s in uso if s in en_plan or s in dibujadas)
        cuerpo["agregar"] = precio_de_agregar(slug, dia, len(en_plan))
        cuerpo["proxima"] = {
            "periodo": periodo_siguiente(periodo_de(dia)),
            "sedes_en_uso": en_uso_ahora,
            "cuenta": cuenta_para(slug, len(en_uso_ahora)),
        }
        cuerpo["en_linea"] = configuracion_para(slug) is not None
        texto, _al_pedir = _instrucciones_para(bool(pendientes))
        cuerpo["instrucciones"] = texto
        cuerpo["pendientes"] = [{"sede": f.nombre_sede, "medio": f.medio, "monto_cop": f.monto_cop,
                                 "pedida_el": _dia_de(f.creada_en)} for f in pendientes]
    return cuerpo


def sede_valida(db, sede: str) -> str:
    nombre = normalizar(sede)
    ejemplo = _ejemplo(db)
    if ejemplo and nombre == ejemplo:
        raise Conflicto("La sede de ejemplo es para practicar: no se agrega al plan ni se paga. Usa una sede propia.")
    if not nombre or nombre not in sedes_dibujadas(db):
        raise NoEncontrado("No hay una sede con ese nombre.")
    return nombre


def pedir(db, slug: str, sede: str, usuario_id, email: str, *, cotizacion: bool = False) -> tuple[dict, bool]:
    """«Pedir que se agregue» (por transferencia) o «Pedir cotización». En plan
    gratis, la primera sede ES la activación: se pide también la activación.
    Devuelve ``(solicitud, creada)``; pedirla dos veces no duplica nada."""
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SolicitudDeSede
    from app.plan import PLAN_GRATIS, plan_de
    from app.services import plan as plan_srv

    nombre = sede_valida(db, sede)
    dia = hoy()
    gratis = plan_de(slug) == PLAN_GRATIS
    reg = sesion_registro()
    try:
        en_plan = filas_en_el_plan(reg, slug, dia)
        if nombre in en_plan:
            raise Conflicto(f"{nombre} ya está en tu plan.")
        precio = precio_de_agregar(slug, dia, len(en_plan))
        medio = "cotizacion" if cotizacion else "transferencia"
        if not cotizacion and precio is not None and precio["cotizar"]:
            raise Conflicto("Con esa sede pasas de las que se cotizan: pide una cotización.")
        for f in _solicitudes_pendientes(reg, slug):
            if f.nombre_sede == nombre and f.medio in ("transferencia", "cotizacion"):
                return _solicitud_dict(f), False
        fila = SolicitudDeSede(
            cliente_slug=slug, nombre_sede=nombre, periodo=periodo_de(dia), medio=medio,
            mitad=con_mitad(dia), monto_cop=(precio["transferencia_cop"] if precio and not cotizacion else None),
            es_activacion=gratis, usuario_id=usuario_id, email=(email or "").strip().lower() or None,
            creada_en=datetime.now(timezone.utc),
        )
        reg.add(fila)
        reg.commit()
        cuerpo = _solicitud_dict(fila)
    finally:
        reg.close()
    if gratis:
        try:
            plan_srv.pedir_activacion(slug, usuario_id, email)
        except plan_srv.ErrorDePlan:
            pass
    return cuerpo, True


def _solicitud_dict(f, nombre_cliente: str | None = None) -> dict:
    return {
        "id": f.id, "cliente_slug": f.cliente_slug, "cliente_nombre": nombre_cliente, "sede": f.nombre_sede,
        "periodo": f.periodo, "medio": f.medio, "mitad": bool(f.mitad), "monto_cop": f.monto_cop,
        "es_activacion": bool(f.es_activacion), "email": f.email, "estado": f.estado,
        "pedida_el": _dia_de(f.creada_en),
    }


def correo_de_solicitud(nombre: str, slug: str, email: str, sol: dict) -> tuple[str, str]:
    from html import escape

    from app.services.mailer import html_shell

    if sol["medio"] == "cotizacion":
        asunto = "RECABRA · piden cotizar una sede más"
        pie = "Con esa sede pasa de las que se cotizan. Escríbele con el valor."
    else:
        asunto = "RECABRA · piden agregar una sede al plan"
        pie = ("Cuando llegue la transferencia, agrégala desde la consola: Lo operativo › Cobros › "
               "«Sedes del plan» del supermercado.")
    filas = [("Supermercado", escape(nombre)), ("Código", escape(slug)), ("Sede", escape(sol["sede"])),
             ("Lo pidió", escape(email or ""))]
    if sol.get("monto_cop"):
        filas.append(("Monto por transferencia", f"$ {sol['monto_cop']:,}".replace(",", ".")))
    return asunto, html_shell(asunto, filas, pie)


# ─── Agregar (lo que escribe un pago) ────────────────────────────────────────

def _bitacora(reg, actor: str, accion: str, slug: str, periodo: str) -> None:
    from app.models.plataforma import BitacoraPlataforma

    reg.add(BitacoraPlataforma(email=actor, accion=accion, periodo=f"{slug}:{periodo}", en=datetime.now(timezone.utc)))


def agregar(slug: str, sede: str, *, origen: str, medio: str | None, mitad: bool, monto_cop: int | None,
            referencia: str | None, actor: str, periodo: str | None = None, pago_en_linea_id: int | None = None,
            numero_cuenta: str | None = None) -> dict:
    """Deja la sede en el plan del mes (``periodo``; hoy si no se dice) y
    cierra la solicitud pendiente de esa sede. Idempotente por pago en línea."""
    from app.models.sedes_del_plan import SedeDelPlan, SolicitudDeSede
    from app.clientes import sesion_registro

    nombre = normalizar(sede)
    if not nombre:
        raise ErrorDeSede("Falta la sede.")
    periodo = periodo or periodo_de(hoy())
    reg = sesion_registro()
    try:
        if pago_en_linea_id is not None:
            ya = reg.query(SedeDelPlan).filter(SedeDelPlan.pago_en_linea_id == pago_en_linea_id).first()
            if ya is not None:
                return _sede_dict(ya)
        ahora = datetime.now(timezone.utc)
        fila = SedeDelPlan(
            cliente_slug=slug, nombre_sede=nombre, periodo=periodo, origen=origen, medio=medio, mitad=bool(mitad),
            monto_cop=monto_cop, referencia=referencia, pago_en_linea_id=pago_en_linea_id,
            numero_cuenta=numero_cuenta, creado_por=actor, creado_en=ahora,
        )
        reg.add(fila)
        for s in _solicitudes_pendientes(reg, slug):
            if s.nombre_sede == nombre:
                s.estado, s.atendida_en, s.atendida_por = "atendida", ahora, actor
        _bitacora(reg, actor, "sede_agregada", slug, periodo)
        reg.commit()
        return _sede_dict(fila)
    finally:
        reg.close()


def _sede_dict(f) -> dict:
    return {
        "id": f.id, "sede": f.nombre_sede, "periodo": f.periodo, "origen": f.origen, "medio": f.medio,
        "mitad": bool(f.mitad), "monto_cop": f.monto_cop, "referencia": f.referencia,
        "numero_cuenta": f.numero_cuenta, "cuenta_id": f.cuenta_id, "en_papelera": bool(f.en_papelera),
        "desde": _dia_de(f.creado_en), "creado_por": f.creado_por,
    }


def iniciar_pago_en_linea(db, slug: str, sede: str, usuario_id) -> dict:
    """«Pagar en línea» desde «Agregar la sede X a tu plan». En plan gratis es
    la activación (por UNA sede, con la regla del día 15)."""
    from app.clientes import sesion_registro
    from app.models.models import ClienteRow
    from app.models.sedes_del_plan import SolicitudDeSede
    from app.plan import PLAN_GRATIS, plan_de
    from app.services import pago_en_linea as pel

    nombre = sede_valida(db, sede)
    conf = pel.configuracion_para(slug)
    if conf is None:
        raise NoEncontrado(pel.NO_DISPONIBLE)
    dia = hoy()
    gratis = plan_de(slug) == PLAN_GRATIS
    reg = sesion_registro()
    try:
        en_plan = filas_en_el_plan(reg, slug, dia)
        if nombre in en_plan:
            raise Conflicto(f"{nombre} ya está en tu plan.")
        precio = precio_de_agregar(slug, dia, len(en_plan))
        if precio is None or precio["en_linea_cop"] is None:
            raise NoEncontrado(pel.NO_DISPONIBLE)
        if precio["cotizar"]:
            raise Conflicto("Con esa sede pasas de las que se cotizan: pide una cotización.")
        cliente = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        if cliente is None:
            raise NoEncontrado(pel.NO_DISPONIBLE)
        pel._frenar(reg, slug)
        hecho = pel._crear(
            reg, conf, cliente_slug=slug, cliente_creado=cliente.creado,
            concepto="activacion" if gratis else "sede", sedes=1,
            valor_por_sede_cop=precio["en_linea_mes_cop"], monto_cop=precio["en_linea_cop"], usuario_id=usuario_id,
        )
        reg.add(SolicitudDeSede(
            cliente_slug=slug, nombre_sede=nombre, periodo=periodo_de(dia), medio="en_linea",
            mitad=precio["mitad"], monto_cop=precio["en_linea_cop"], referencia=hecho["referencia"],
            es_activacion=gratis, usuario_id=usuario_id, creada_en=datetime.now(timezone.utc),
        ))
        reg.commit()
        return {**hecho, "sede": nombre}
    finally:
        reg.close()


def solicitud_del_pago(referencia: str):
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SolicitudDeSede

    reg = sesion_registro()
    try:
        f = (reg.query(SolicitudDeSede).filter(SolicitudDeSede.referencia == referencia,
                                               SolicitudDeSede.medio == "en_linea").first())
        if f is not None:
            reg.expunge(f)
        return f
    finally:
        reg.close()


def aplicar_pago_en_linea(fila) -> tuple[str, bool, str]:
    """Un pago en línea APROBADO de una sede (``concepto="sede"``): la sede
    queda en el plan del mes en que se pidió. Lo llama ``pago_en_linea._aplicar``
    una sola vez por intento (el UPDATE condicionado); además es idempotente por
    el id del intento."""
    sol = solicitud_del_pago(fila.referencia)
    if sol is None:
        return "sin_sede", True, "Se aprobó el pago de una sede que no se encuentra. Revísalo en la consola."
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        ya = filas_en_el_plan(reg, fila.cliente_slug, hoy())
    finally:
        reg.close()
    if sol.periodo == periodo_de(hoy()) and sol.nombre_sede in ya and ya[sol.nombre_sede].pago_en_linea_id != fila.id:
        return "sede_ya_estaba", True, (f"Se aprobó el pago de la sede {sol.nombre_sede}, que ya estaba en el plan. "
                                        "Revisa si hay que devolverlo.")
    agregar(fila.cliente_slug, sol.nombre_sede, origen="activacion" if sol.es_activacion else "agregada",
            medio="en_linea", mitad=sol.mitad, monto_cop=fila.monto_cop, referencia=fila.transaccion_id,
            actor="sistema:pasarela", periodo=sol.periodo, pago_en_linea_id=fila.id)
    if sol.es_activacion:
        return "plan_activado", True, ""
    return "sede_agregada", True, (f"La sede {sol.nombre_sede} quedó en el plan con un pago en línea. Falta emitir "
                                   "la cuenta de cobro de ese pago y anotar su número (Cobros › Pagos en línea).")


def activar_con_sede(slug: str, fila_pago) -> None:
    """Tras activar el plan con un pago en línea, bajo la regla: la sede pagada
    queda en el plan y la regla empieza este mes (no se cuenta hacia atrás)."""
    sol = solicitud_del_pago(fila_pago.referencia)
    if sol is None:
        return
    agregar(slug, sol.nombre_sede, origen="activacion", medio="en_linea", mitad=sol.mitad,
            monto_cop=fila_pago.monto_cop, referencia=fila_pago.transaccion_id, actor="sistema:pasarela",
            periodo=sol.periodo, pago_en_linea_id=fila_pago.id)
    empezar_regla(slug, sol.periodo)


def empezar_regla(slug: str, periodo: str) -> None:
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import ReglaDeCobroPorSede

    reg = sesion_registro()
    try:
        fila = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        if fila is not None and fila.por_sede:
            fila.primer_periodo = fila.primer_periodo or periodo
            fila.sembrar_pendiente = False
            reg.commit()
    finally:
        reg.close()


def sede_pedida_al_activar(slug: str) -> str | None:
    """La sede de la solicitud de activación pendiente (por transferencia)."""
    from app.clientes import sesion_registro

    reg = sesion_registro()
    try:
        for f in _solicitudes_pendientes(reg, slug):
            if f.es_activacion and f.medio == "transferencia":
                return f.nombre_sede
        return None
    finally:
        reg.close()


# ─── Renombrar y papelera (la identidad, ver models/sedes_del_plan.py) ───────

def renombrar(slug: str, viejo: str, nuevo: str) -> None:
    """Renombrar no cambia nada: lo pagado sigue con el nombre nuevo."""
    if not encendido():
        return
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SedeDelPlan, SolicitudDeSede

    v, n = normalizar(viejo), normalizar(nuevo)
    if not v or not n or v == n:
        return
    reg = sesion_registro()
    try:
        for modelo in (SedeDelPlan, SolicitudDeSede):
            reg.query(modelo).filter(modelo.cliente_slug == slug, modelo.nombre_sede == v).update(
                {modelo.nombre_sede: n}, synchronize_session=False)
        reg.commit()
    except Exception:  # noqa: BLE001 — la sede ya se renombró: queda en el log
        reg.rollback()
        log.exception("No se pudo mudar lo pagado de %s a %s en %s", v, n, slug)
    finally:
        reg.close()


def a_la_papelera(slug: str, sede: str, *, vuelve: bool = False) -> None:
    """A la papelera: lo pagado deja de contar (una sede nueva con el mismo
    nombre paga). Restaurada (``vuelve``): lo pagado del mes vuelve."""
    if not encendido():
        return
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SedeDelPlan

    nombre = normalizar(sede)
    p = periodo_de(hoy())
    reg = sesion_registro()
    try:
        q = reg.query(SedeDelPlan).filter(SedeDelPlan.cliente_slug == slug, SedeDelPlan.nombre_sede == nombre,
                                          SedeDelPlan.periodo.in_([p, periodo_anterior(p)]))
        q.update({SedeDelPlan.en_papelera: not vuelve}, synchronize_session=False)
        reg.commit()
    except Exception:  # noqa: BLE001
        reg.rollback()
        log.exception("No se pudo marcar la sede %s de %s (papelera)", nombre, slug)
    finally:
        reg.close()


# ─── Contar: la cuenta propuesta del mes ─────────────────────────────────────

def contar(slug: str, periodo: str | None = None, actor: str = ACTOR_SISTEMA) -> dict | None:
    """Cuenta las sedes en uso del cliente y deja la cuenta PROPUESTA del mes.
    Abre la base del cliente por ``sesion_de_paso``, sólo lee, y deja la
    constancia (``sedes_contadas``). ``None`` si al cliente no le corresponde
    (fuera de la regla, en gratis, el primer mes de la regla) o ya se contó."""
    from app.clientes import buscar, sesion_de_paso, sesion_registro
    from app.models.cobro import Suscripcion
    from app.models.sedes_del_plan import CuentaPropuesta, ReglaDeCobroPorSede, SedeDelPlan
    from app.plan import PLAN_PAGO, plan_de

    if not aplica_a(slug) or plan_de(slug) != PLAN_PAGO:
        return None
    dia = hoy()
    periodo = periodo or periodo_de(dia)
    reg = sesion_registro()
    try:
        regla = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        if regla is None or not regla.primer_periodo or periodo <= regla.primer_periodo:
            return None
        if _propuesta_viva(reg, slug, periodo) is not None:
            return None
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == slug).first()
    finally:
        reg.close()
    cliente = buscar(slug)
    if cliente is None or not cliente.activo:
        return None
    with sesion_de_paso(cliente) as db:
        dibujadas = sedes_dibujadas(db)
        uso = en_uso(db, dia)
    sedes = sorted(uso)
    cuenta = cuenta_para(slug, len(sedes)) or {
        "descuento_pct": 0, "valor_sede_transferencia_cop": 0, "valor_sede_en_linea_cop": None,
        "total_cop": 0, "descuento_transferencia_cop": 0, "cotizar": False,
    }
    detalle = [{"sede": s, **uso[s]} for s in sedes]
    reg = sesion_registro()
    try:
        ahora = datetime.now(timezone.utc)
        prop = CuentaPropuesta(
            cliente_slug=slug, suscripcion_id=sus.id if sus else None, periodo=periodo, contada_en=ahora,
            contada_por=actor, sedes_dibujadas=len(dibujadas), sedes_en_uso=len(sedes),
            detalle=json.dumps(detalle, ensure_ascii=False),
            valor_sede_en_linea_cop=cuenta["valor_sede_en_linea_cop"],
            valor_sede_transferencia_cop=cuenta["valor_sede_transferencia_cop"],
            descuento_pct=cuenta["descuento_pct"], total_cop=cuenta["total_cop"],
            descuento_transferencia_cop=cuenta["descuento_transferencia_cop"], cotizar=cuenta["cotizar"],
            estado="propuesta" if sedes else "sin_cobro",
        )
        reg.add(prop)
        reg.flush()
        for s in sedes:
            reg.add(SedeDelPlan(cliente_slug=slug, nombre_sede=s, periodo=periodo, origen="cuenta",
                                cuenta_id=prop.id, creado_por=actor, creado_en=ahora))
        _bitacora(reg, actor, "sedes_contadas", slug, periodo)
        from app.models.sedes_del_plan import ConteoPendiente

        reg.query(ConteoPendiente).filter(ConteoPendiente.cliente_slug == slug,
                                          ConteoPendiente.periodo == periodo).delete(synchronize_session=False)
        try:
            reg.commit()
        except IntegrityError:
            reg.rollback()  # otra vuelta la contó a la vez
            return None
        log.warning("Cobro por sede: %s, cuenta propuesta de %s con %d sede(s) en uso", slug, periodo, len(sedes))
        return propuesta_dict(prop)
    finally:
        reg.close()


def contar_los_que_falten(parar=lambda: False) -> int:
    """La vuelta de mantenimiento: la cuenta del mes de cada cliente con la
    regla que todavía no la tiene. Uno por uno; un cliente que falla no frena a
    los demás. Apagado, nada."""
    if not encendido():
        return 0
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import ReglaDeCobroPorSede

    reg = sesion_registro()
    try:
        slugs = [s for (s,) in reg.query(ReglaDeCobroPorSede.slug).filter(ReglaDeCobroPorSede.por_sede.is_(True)).all()]
    finally:
        reg.close()
    hechas = 0
    for slug in slugs:
        if parar():
            break
        try:
            if contar(slug) is not None:
                hechas += 1
        except Exception as e:  # noqa: BLE001
            log.exception("No se pudo contar las sedes en uso de %s", slug)
            anotar_falla(slug, e)
        try:
            avisar_si_sigue_sin_contar(slug)
        except Exception:  # noqa: BLE001
            log.exception("No se pudo avisar que %s sigue sin contar", slug)
    return hechas


def _resumen_del_error(e: Exception) -> str:
    """El tipo y la primera línea, cortos: nada del cliente (ni su base)."""
    texto = " ".join(str(e).split())[:160]
    return f"{type(e).__name__}: {texto}" if texto else type(e).__name__


def anotar_falla(slug: str, e: Exception, periodo: str | None = None) -> None:
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import ConteoPendiente

    periodo = periodo or periodo_de(hoy())
    ahora = datetime.now(timezone.utc)
    reg = sesion_registro()
    try:
        fila = (reg.query(ConteoPendiente)
                .filter(ConteoPendiente.cliente_slug == slug, ConteoPendiente.periodo == periodo).first())
        if fila is None:
            fila = ConteoPendiente(cliente_slug=slug, periodo=periodo, intentos=0, primer_fallo_en=ahora)
            reg.add(fila)
        fila.error = _resumen_del_error(e)
        fila.intentos = (fila.intentos or 0) + 1
        fila.ultimo_fallo_en = ahora
        reg.commit()
    except Exception:  # noqa: BLE001 — la constancia no tumba la vuelta
        reg.rollback()
        log.exception("No se pudo anotar la falla del conteo de %s", slug)
    finally:
        reg.close()


def debe_contarse(reg, slug: str, periodo: str) -> bool:
    """Si a este cliente le toca la cuenta de ``periodo`` (sin abrir su base):
    con la regla, en plan pago, activo y pasado su primer mes."""
    from app.clientes import buscar
    from app.models.sedes_del_plan import ReglaDeCobroPorSede
    from app.plan import PLAN_PAGO, plan_de

    if not encendido():
        return False
    regla = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
    if regla is None or not regla.por_sede or not regla.primer_periodo or periodo <= regla.primer_periodo:
        return False
    cliente = buscar(slug)
    return cliente is not None and cliente.activo and plan_de(slug) == PLAN_PAGO


def sin_contar(reg, slug: str, dia: date | None = None) -> dict | None:
    """La marca de la consola: desde el día 2 sin la cuenta del mes, qué mes
    falta, cuál sigue valiendo y el error resumido (si lo hubo)."""
    from app.models.sedes_del_plan import ConteoPendiente

    dia = dia or hoy()
    p = periodo_de(dia)
    if dia.day < DIA_DEL_AVISO_SIN_CONTAR or _propuesta_viva(reg, slug, p) is not None:
        return None
    if not debe_contarse(reg, slug, p):
        return None
    fila = (reg.query(ConteoPendiente)
            .filter(ConteoPendiente.cliente_slug == slug, ConteoPendiente.periodo == p).first())
    anterior = periodo_anterior(p)
    return {
        "periodo": p, "anterior": anterior,
        "texto": (f"No se pudo contar las sedes de {MESES[int(p[5:7]) - 1]}: siguen valiendo las de "
                  f"{MESES[int(anterior[5:7]) - 1]}."),
        "error": fila.error if fila is not None else None,
        "intentos": fila.intentos if fila is not None else 0,
        "avisado": bool(fila is not None and fila.avisado_en),
    }


class _YaMismo:
    """Las «tareas» de la cola de correos, fuera de un pedido: corre ya."""

    def add_task(self, fn, *args, **kwargs):
        fn(*args, **kwargs)


def avisar_si_sigue_sin_contar(slug: str) -> bool:
    """UN correo por cliente y por mes a ``OPERADOR_EMAILS`` si desde el día 2
    sigue sin la cuenta del mes. Por la cola de correos del supermercado (si
    su base no se puede abrir, sale directo). Sólo nombre y código."""
    from html import escape

    from app.clientes import buscar, motor_de, sesion_registro
    from app.models.sedes_del_plan import ConteoPendiente
    from app.plataforma_estado import correos_de_operador
    from app.services.cola_de_correos import encolar_en_motor
    from app.services.mailer import html_shell, send_mail_to_bg

    dia = hoy()
    p = periodo_de(dia)
    reg = sesion_registro()
    try:
        marca = sin_contar(reg, slug, dia)
        if marca is None:
            return False
        fila = (reg.query(ConteoPendiente)
                .filter(ConteoPendiente.cliente_slug == slug, ConteoPendiente.periodo == p).first())
        if fila is None:
            fila = ConteoPendiente(cliente_slug=slug, periodo=p, intentos=0)
            reg.add(fila)
        if fila.avisado_en is not None:
            return False
        fila.avisado_en = datetime.now(timezone.utc)
        try:
            reg.commit()
        except IntegrityError:
            reg.rollback()  # otra vuelta lo anotó a la vez: ésa avisa
            return False
    finally:
        reg.close()
    destino = correos_de_operador()
    if not destino:
        return True
    cliente = buscar(slug)
    asunto = "RECABRA · no se pudo contar las sedes de un supermercado"
    html = html_shell(asunto, [("Supermercado", escape(cliente.nombre if cliente else slug)), ("Código", escape(slug))],
                      escape(marca["texto"]) + " El conteo se reintenta en cada vuelta de mantenimiento; mientras "
                      "tanto el supermercado sigue guardando en esas sedes. Está en la consola: Lo operativo › "
                      "Cobros › «Sedes del plan».")
    try:
        if cliente is not None:
            encolar_en_motor(_YaMismo(), motor_de(cliente), None, destino, asunto, html)
            return True
    except Exception:  # noqa: BLE001 — si su base no abre, sale directo
        log.warning("Sin cola de correos de %s: el aviso del conteo sale directo", slug, exc_info=True)
    send_mail_to_bg(destino, asunto, html)
    return True


def propuesta_dict(p) -> dict:
    try:
        detalle = json.loads(p.detalle or "[]")
    except ValueError:
        detalle = []
    return {
        "id": p.id, "cliente_slug": p.cliente_slug, "periodo": p.periodo, "contada_el": _dia_de(p.contada_en),
        "contada_por": p.contada_por, "sedes_dibujadas": p.sedes_dibujadas, "sedes_en_uso": p.sedes_en_uso,
        "detalle": detalle, "valor_sede_en_linea_cop": p.valor_sede_en_linea_cop,
        "valor_sede_transferencia_cop": p.valor_sede_transferencia_cop, "descuento_pct": p.descuento_pct,
        "total_cop": p.total_cop, "descuento_transferencia_cop": p.descuento_transferencia_cop,
        "cotizar": bool(p.cotizar), "estado": p.estado, "factura_id": p.factura_id,
    }


def emitir_propuesta(propuesta_id: int, datos: dict, actor: str) -> dict:
    """La operadora emitió afuera la cuenta propuesta: se registra en Cobros
    (la cuenta de cobro de siempre) con el total y el descuento por
    transferencia de la propuesta."""
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import CuentaPropuesta
    from app.services import cobranza

    reg = sesion_registro()
    try:
        p = reg.query(CuentaPropuesta).filter(CuentaPropuesta.id == propuesta_id).first()
        if p is None:
            raise NoEncontrado("No hay una cuenta propuesta con ese número.")
        if p.estado != "propuesta":
            raise Conflicto("Esa cuenta propuesta no está para emitir.")
        reg.expunge(p)
    finally:
        reg.close()
    factura = cobranza.emitir_factura(p.cliente_slug, {
        "periodo": p.periodo, "numero": datos.get("numero"), "cufe": datos.get("cufe"),
        "emitida_el": datos.get("emitida_el"), "vence_el": datos.get("vence_el"),
        "subtotal_cop": datos.get("subtotal_cop", p.total_cop), "iva_cop": datos.get("iva_cop") or 0,
        "descuento_transferencia_cop": datos.get("descuento_transferencia_cop", p.descuento_transferencia_cop),
    }, actor)
    reg = sesion_registro()
    try:
        fila = reg.query(CuentaPropuesta).filter(CuentaPropuesta.id == propuesta_id).one()
        fila.estado, fila.factura_id = "emitida", factura["id"]
        fila.atendida_por, fila.atendida_en = actor, datetime.now(timezone.utc)
        reg.commit()
        return {"propuesta": propuesta_dict(fila), "factura": factura}
    finally:
        reg.close()


def descartar_propuesta(propuesta_id: int, actor: str) -> dict:
    """Descartar una propuesta: sus sedes salen del plan del mes (no se
    cobraron) y se puede volver a contar."""
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import CuentaPropuesta, SedeDelPlan

    reg = sesion_registro()
    try:
        p = reg.query(CuentaPropuesta).filter(CuentaPropuesta.id == propuesta_id).first()
        if p is None:
            raise NoEncontrado("No hay una cuenta propuesta con ese número.")
        if p.estado not in ("propuesta", "sin_cobro"):
            raise Conflicto("Esa cuenta ya se emitió: anúlala en Cobros.")
        p.estado, p.atendida_por, p.atendida_en = "descartada", actor, datetime.now(timezone.utc)
        reg.query(SedeDelPlan).filter(SedeDelPlan.cuenta_id == p.id).delete(synchronize_session=False)
        reg.commit()
        return propuesta_dict(p)
    finally:
        reg.close()


def anotar_numero(fila_id: int, numero: str, actor: str) -> dict:
    """El número de la cuenta de cobro emitida afuera por lo pagado al agregar
    una sede (no entra en Cobros: un mes se cobra una sola vez allá)."""
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SedeDelPlan

    numero = " ".join(str(numero or "").split())
    if not numero or len(numero) > 40:
        raise ErrorDeSede("El número es obligatorio (hasta 40 caracteres).")
    reg = sesion_registro()
    try:
        f = reg.query(SedeDelPlan).filter(SedeDelPlan.id == fila_id).first()
        if f is None:
            raise NoEncontrado("No hay una sede del plan con ese número.")
        f.numero_cuenta = numero
        reg.commit()
        return _sede_dict(f)
    finally:
        reg.close()


def descartar_solicitud(solicitud_id: int, actor: str) -> dict:
    from app.clientes import sesion_registro
    from app.models.sedes_del_plan import SolicitudDeSede

    reg = sesion_registro()
    try:
        s = reg.query(SolicitudDeSede).filter(SolicitudDeSede.id == solicitud_id).first()
        if s is None:
            raise NoEncontrado("No hay una solicitud con ese número.")
        if s.estado != "pendiente":
            raise Conflicto("Esa solicitud ya estaba cerrada.")
        s.estado, s.atendida_en, s.atendida_por = "descartada", datetime.now(timezone.utc), actor
        reg.commit()
        return _solicitud_dict(s)
    finally:
        reg.close()


# ─── La consola ──────────────────────────────────────────────────────────────

def resumen_del_registro(reg, slug: str) -> dict | None:
    """Para la cartera de Cobros, SIN abrir la base del cliente: la regla, las
    sedes en el plan este mes, la propuesta del mes y lo que espera."""
    from app.models.sedes_del_plan import ReglaDeCobroPorSede

    if not encendido():
        return None
    regla = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
    dia = hoy()
    p = periodo_de(dia)
    prop = _propuesta_viva(reg, slug, p)
    return {
        "por_sede": bool(regla.por_sede) if regla is not None else None,
        "regla": _regla_dict(regla) if regla is not None else None,
        "en_el_plan": len(filas_en_el_plan(reg, slug, dia)),
        "propuesta": propuesta_dict(prop) if prop is not None else None,
        "solicitudes": len(_solicitudes_pendientes(reg, slug)),
        "sin_contar": sin_contar(reg, slug, dia),
    }


def para_la_consola(slug: str, actor: str) -> dict:
    """«Sedes del plan» de UN cliente en la consola: lee su base (dibujadas y en
    uso), con constancia (``sedes_del_plan``), y el registro: la regla, las
    sedes en el plan del mes, las solicitudes y las cuentas propuestas."""
    from app.clientes import buscar, es_el_de_siempre, sesion_de_paso, sesion_registro
    from app.models.models import ClienteRow
    from app.models.sedes_del_plan import CuentaPropuesta, ReglaDeCobroPorSede

    if not encendido():
        raise NoEncontrado("El cobro por sede está apagado.")
    cliente = buscar(slug)
    if cliente is None:
        raise NoEncontrado("No hay un cliente con ese código.")
    dia = hoy()
    p = periodo_de(dia)
    reg = sesion_registro()
    try:
        regla_viva = regla_de(slug) if not es_el_de_siempre(cliente) else False
        regla = reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).first()
        regla = _regla_dict(regla) if regla is not None else None
        # Este mes y el anterior: cómo entró cada sede (la que se agregó con
        # el 50 % sigue a la vista cuando la cuenta del mes siguiente la trae).
        filas = sorted((_sede_dict(f) for f in _filas(reg, slug, (p, periodo_anterior(p)))),
                       key=lambda x: (x["periodo"], x["id"]), reverse=True)
        en_plan = filas_en_el_plan(reg, slug, dia)
        en_plan = {k: _sede_dict(v) for k, v in en_plan.items()}
        solicitudes = [_solicitud_dict(x) for x in _solicitudes_pendientes(reg, slug)]
        creado = _fundacion(reg, slug)
        props = (reg.query(CuentaPropuesta).filter(CuentaPropuesta.cliente_slug == slug)
                 .order_by(CuentaPropuesta.id.desc()).limit(6).all())
        props = [propuesta_dict(x) for x in props if creado is None or _utc(x.contada_en) >= creado]
        nombre = reg.query(ClienteRow.nombre).filter(ClienteRow.slug == slug).scalar()
        marca_sin_contar = sin_contar(reg, slug, dia)
        _bitacora(reg, actor, "sedes_del_plan", slug, p)
        reg.commit()
    finally:
        reg.close()
    with sesion_de_paso(cliente) as db:
        dibujadas = sedes_dibujadas(db)
        uso = en_uso(db, dia)
    proxima = cuenta_para(slug, len(uso))
    sedes = []
    for s in sorted(set(dibujadas) | set(uso) | set(en_plan)):
        mias = [f for f in filas if f["sede"] == s] or ([en_plan[s]] if s in en_plan else [])
        sedes.append({
            "sede": s, "dibujada": s in dibujadas, "en_plan": s in en_plan, "en_uso": uso.get(s),
            "filas": mias,
        })
    return {
        "slug": slug, "nombre": nombre, "aplica": bool(regla_viva), "regla": regla,
        "hoy": dia.isoformat(), "periodo": p, "dia_de_la_mitad": DIA_DE_LA_MITAD,
        "sedes": sedes, "dibujadas": len(dibujadas), "en_uso": len(uso), "en_el_plan": len(en_plan),
        "proxima": {"periodo": periodo_siguiente(p), "cuenta": proxima},
        "solicitudes": [{**x, "cliente_nombre": nombre} for x in solicitudes],
        "propuestas": props,
        "sin_contar": marca_sin_contar,
    }


def detalle_de_la_factura(reg, factura_id: int) -> dict | None:
    """Para la cuenta de cobro que ve el dueño: el renglón por sede de la
    propuesta que la armó, y lo que ya pagó ese mes al agregar sedes."""
    from app.models.sedes_del_plan import CuentaPropuesta

    p = reg.query(CuentaPropuesta).filter(CuentaPropuesta.factura_id == factura_id).first()
    if p is None:
        return None
    ya = [f for f in _filas(reg, p.cliente_slug, (p.periodo, periodo_anterior(p.periodo)))
          if f.origen in ("agregada", "activacion") and f.monto_cop]
    return {
        **propuesta_dict(p),
        "ya_pagado": [{"sede": f.nombre_sede, "periodo": f.periodo, "mitad": bool(f.mitad), "monto_cop": f.monto_cop,
                       "medio": f.medio, "numero_cuenta": f.numero_cuenta, "desde": _dia_de(f.creado_en)}
                      for f in ya],
    }


def olvidar_cliente(reg, slug: str) -> None:
    """Con el cliente borrado se van la regla y las solicitudes (llevan el
    correo de quien pidió); lo pagado y las cuentas propuestas quedan como
    constancia y no le llegan a quien funde el mismo código."""
    from app.models.sedes_del_plan import ConteoPendiente, ReglaDeCobroPorSede, SolicitudDeSede

    reg.query(ConteoPendiente).filter(ConteoPendiente.cliente_slug == slug).delete(synchronize_session=False)
    reg.query(ReglaDeCobroPorSede).filter(ReglaDeCobroPorSede.slug == slug).delete(synchronize_session=False)
    reg.query(SolicitudDeSede).filter(SolicitudDeSede.cliente_slug == slug).delete(synchronize_session=False)
    invalidar(slug)
