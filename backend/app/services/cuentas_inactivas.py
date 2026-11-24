"""Cuentas sin uso: verlas siempre y —**apagado por defecto**— eliminarlas
con aviso previo por correo.

Con el alta abierta y un plan gratis van a entrar cuentas que alguien crea,
mira diez minutos y no vuelve a abrir. No molestan a nadie —su motor se suelta
solo (`clientes.soltar_motores_ociosos`) y en reposo no gastan conexiones—,
pero cada una ocupa unos 11 MB de disco y una vuelta de mantenimiento cada
tres horas, para siempre.

**Decisión del dueño (2026-11-23): una cuenta gratis sin uso se ELIMINA a los
30 días**, con un aviso por correo el día 15. Hasta ese día este módulo sólo
archivaba («acá no se borra nada, nunca»). Ahora, con el interruptor prendido,
BORRA: la base del supermercado y sus filas del registro, por el mismo camino
que «Borrar» de la consola (`services/baja.py`). No hay vuelta atrás, y por
eso las condiciones son más estrictas que las que tenía el archivado.

── Dos cosas distintas ─────────────────────────────────────────────────────

1. **Verlas** (siempre, sin interruptor): `uso_por_cliente` saca del registro
   el último ingreso de cada supermercado y cuántos días lleva sin que nadie
   entre. La consola lo muestra en «Estados de cuenta» («Sin uso · último
   ingreso 3 ago 2026»). No abre la base de nadie.

2. **Eliminarlas** (`correr`, desde el mantenimiento; `ELIMINAR_INACTIVAS=1`).
   Con el interruptor apagado sólo ENSAYA y deja en el log qué haría. La
   variable de antes, `ARCHIVAR_INACTIVAS`, ya no prende nada: quien la haya
   dejado puesta esperaba archivar, no borrar.

── A quién alcanza (todas a la vez) ────────────────────────────────────────

· cliente activo, con estado de cuenta «activo», que no es el de la base
  principal;
· **en plan gratis, dicho por su fila de plan** (`planes_cliente`): un cliente
  sin fila es «completo» —Galerías, los de antes, los que se fundan a mano— y
  no se toca nunca; tampoco el que tiene suscripción o el plan pago puesto a
  mano;
· nadie con acceso entró en `INACTIVIDAD_DIAS` (15) días —o nunca, y la cuenta
  tiene esa edad—;
· **y su base lo confirma**: NINGÚN contrato propio, ni vivo ni pasado (los de
  la sede de ejemplo no cuentan: los sembró el alta), y ninguna línea en su
  bitácora en ese plazo. Un supermercado que alguna vez tuvo un contrato fue
  cliente de pago: su historia no se borra sola. Eso lo mira la vuelta de
  mantenimiento, que ya abre cada base; de un cliente que no se pudo leer no
  se sabe, y lo que no se sabe no se borra.

── Los pasos ───────────────────────────────────────────────────────────────

1. **Aviso** (día 15 sin uso): un correo a las dueñas (membresía `owner`
   activa) que dice desde cuándo no entra nadie, qué día se elimina, que eso
   no se puede deshacer y que con entrar una vez alcanza. Sólo si el correo
   SALIÓ queda la fila en `avisos_de_inactividad`, con la fecha prometida (hoy
   + `INACTIVIDAD_AVISO_DIAS`, 15: el día 30). Sin a quién escribir, o con el
   correo caído, no hay aviso y por lo tanto no hay borrado.
2. **Si alguien vuelve** —un ingreso, una línea en la bitácora, un contrato,
   una suscripción, el plan pago— el aviso se anula.
3. **Si no**, llegada la fecha prometida: se archiva (nadie entra mientras se
   borra), queda la línea en la bitácora de la plataforma
   (`borrado_por_inactividad`, firmada `sistema:inactividad`), se borra, y se
   les escribe a las dueñas y a la operadora. Si el borrado falla, la cuenta
   queda archivada con su base intacta y se reintenta en la vuelta siguiente.
4. Si la operadora reactiva una que quedó archivada, no se le vuelve a avisar
   hasta pasados otros `INACTIVIDAD_DIAS`.

Los nombres de la tabla (`archivar_desde`, `archivado_en`) son los de cuando
esto archivaba: el esquema sólo se agrega, no se renombra.
"""
from __future__ import annotations

import logging
import os
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta, timezone
from html import escape
from typing import Callable, Optional

from app.fechas import ZONA_DEL_NEGOCIO, fecha_corta, hoy as hoy_en_colombia

log = logging.getLogger("recabra.inactividad")

INTERRUPTOR = "ELIMINAR_INACTIVAS"
ACCION_BITACORA = "borrado_por_inactividad"
ACTOR = "sistema:inactividad"

#: Menos que esto no se acepta: un «1» tecleado por error no puede borrarle la
#: cuenta a medio mundo en la próxima vuelta.
MINIMO_DIAS_SIN_USO = 15
MINIMO_DIAS_DE_AVISO = 15


def prendido() -> bool:
    return (os.getenv(INTERRUPTOR) or "").strip().lower() in ("1", "true", "si", "sí", "on")


def _dias(variable: str, defecto: int, minimo: int) -> int:
    try:
        valor = int((os.getenv(variable) or "").strip() or defecto)
    except ValueError:
        return defecto
    return valor if valor >= minimo else defecto


def dias_sin_uso() -> int:
    """`INACTIVIDAD_DIAS` (15): desde cuántos días sin ingresos una cuenta está «sin uso»."""
    return _dias("INACTIVIDAD_DIAS", 15, MINIMO_DIAS_SIN_USO)


def dias_de_aviso() -> int:
    """`INACTIVIDAD_AVISO_DIAS` (15): cuánto pasa entre el correo de aviso y el borrado."""
    return _dias("INACTIVIDAD_AVISO_DIAS", 15, MINIMO_DIAS_DE_AVISO)


def _dia(momento) -> Optional[date]:
    """El día de un instante, **en Colombia**: el mismo calendario de «hoy»
    (`fechas.hoy`). Con el día en UTC, entre las 7 p. m. y la medianoche de
    Colombia un ingreso de «hace 20 días» contaba 19, y el correo de aviso
    decía un día menos del que la cuenta llevaba sin uso."""
    if momento is None:
        return None
    if isinstance(momento, datetime):
        if momento.tzinfo is None:
            momento = momento.replace(tzinfo=timezone.utc)
        return momento.astimezone(ZONA_DEL_NEGOCIO).date()
    return momento


# ════════════════════════════════════════════════════════════════════════════
# Verlas (del registro, sin abrir ninguna base)
# ════════════════════════════════════════════════════════════════════════════

def uso_por_cliente(reg, hoy: Optional[date] = None) -> dict[str, dict]:
    """``{slug: {"alta", "ultimo_ingreso", "dias_sin_ingreso", "sin_uso"}}`` de
    todos los clientes del registro, en tres consultas (no una por cliente).

    ``ultimo_ingreso`` es el del miembro ACTIVO que entró más tarde (día, sin
    hora, sin decir quién). ``dias_sin_ingreso`` cuenta desde ahí o, si nadie
    entró nunca, desde el alta. ``sin_uso``: pasó de `INACTIVIDAD_DIAS`.
    """
    from sqlalchemy import func

    from app.models.identidad import Membresia, Usuario
    from app.models.models import ClienteRow
    from app.models.plataforma import Fundacion

    hoy = hoy or hoy_en_colombia()
    ultimos = dict(
        reg.query(Membresia.cliente_slug, func.max(Usuario.ultimo_login))
        .join(Usuario, Usuario.id == Membresia.usuario_id)
        .filter(Membresia.activo == True)  # noqa: E712
        .group_by(Membresia.cliente_slug)
        .all()
    )
    fundados = dict(
        reg.query(Fundacion.cliente_slug, func.min(Fundacion.creado_en)).group_by(Fundacion.cliente_slug).all()
    )
    limite = dias_sin_uso()
    salida: dict[str, dict] = {}
    for slug, creado in reg.query(ClienteRow.slug, ClienteRow.creado).all():
        alta = _dia(fundados.get(slug)) or _dia(creado)
        ultimo = _dia(ultimos.get(slug))
        desde = ultimo or alta
        dias = (hoy - desde).days if desde is not None else None
        salida[slug] = {
            "alta": alta,
            "ultimo_ingreso": ultimo,
            "dias_sin_ingreso": dias,
            "sin_uso": dias is not None and dias >= limite,
        }
    return salida


def senales_de_la_base(db, hoy: Optional[date] = None) -> dict:
    """Lo que sólo la base del supermercado sabe: cuántos contratos PROPIOS
    tiene —de cualquier fecha y estado: vivos, vencidos o cancelados; los de la
    sede de ejemplo no cuentan, los sembró el alta— y cuándo fue la última
    línea de su bitácora. Sólo lee."""
    from sqlalchemy import func

    from app.models.models import AuditEntry, Space, SpaceLease
    from app.services import sede_de_ejemplo

    propios = sede_de_ejemplo.fuera_el_ejemplo(
        db, db.query(SpaceLease).join(Space, Space.id == SpaceLease.space_id)
    ).count()
    return {"contratos": propios, "ultima_actividad": _dia(db.query(func.max(AuditEntry.at)).scalar())}


# ════════════════════════════════════════════════════════════════════════════
# Eliminarlas (apagado por defecto)
# ════════════════════════════════════════════════════════════════════════════

@dataclass
class Plan:
    hoy: date
    ensayo: bool
    sin_uso: list[str] = field(default_factory=list)       # candidatas hoy
    avisadas: list[str] = field(default_factory=list)      # salió (o saldría) el aviso
    sin_destino: list[str] = field(default_factory=list)   # no hay dueña a quien escribirle
    sin_mandar: list[str] = field(default_factory=list)    # el correo no salió: se reintenta
    en_espera: list[str] = field(default_factory=list)     # avisadas, todavía en plazo
    volvieron: list[str] = field(default_factory=list)     # aviso anulado: hubo uso
    eliminadas: list[str] = field(default_factory=list)    # se borraron (o se borrarían)
    errores: list[str] = field(default_factory=list)

    def resumen(self) -> str:
        """La línea del log. Sin correos ni nombres: códigos y cuentas."""
        def lista(slugs: list[str]) -> str:
            return f": {', '.join(sorted(slugs)[:20])}{'…' if len(slugs) > 20 else ''}" if slugs else ""

        modo = f"ENSAYO ({INTERRUPTOR} apagado), lo que haría" if self.ensayo else "hecho"
        partes = [
            f"{len(self.sin_uso)} sin uso hace {dias_sin_uso()} días o más",
            f"{len(self.avisadas)} {'recibirían' if self.ensayo else 'recibieron'} el aviso{lista(self.avisadas)}",
            f"{len(self.eliminadas)} {'se eliminarían' if self.ensayo else 'eliminadas'}{lista(self.eliminadas)}",
        ]
        if self.en_espera:
            partes.append(f"{len(self.en_espera)} avisadas, en plazo")
        if self.volvieron:
            partes.append(f"{len(self.volvieron)} volvieron a usarse{lista(self.volvieron)}")
        if self.sin_destino:
            partes.append(f"sin a quién escribir{lista(self.sin_destino)}")
        if self.sin_mandar:
            partes.append(f"{len(self.sin_mandar)} sin poder mandar (se reintentan)")
        if self.errores:
            partes.append(f"con error{lista(self.errores)}")
        return f"Cuentas sin uso, {modo} el {self.hoy.isoformat()}: " + " · ".join(partes)

    def como_dict(self) -> dict:
        return {
            "hoy": self.hoy.isoformat(), "ensayo": self.ensayo, "interruptor": prendido(),
            "sin_uso": len(self.sin_uso), "avisadas": sorted(self.avisadas),
            "eliminadas": sorted(self.eliminadas), "volvieron": sorted(self.volvieron),
            "en_espera": len(self.en_espera), "resumen": self.resumen(),
        }


def _duenias(reg, slug: str) -> list[str]:
    """Los correos de las dueñas con membresía activa. A nadie más."""
    from app.models.identidad import Membresia, Usuario

    filas = (
        reg.query(Usuario.email)
        .join(Membresia, Membresia.usuario_id == Usuario.id)
        .filter(Membresia.cliente_slug == slug, Membresia.activo == True, Membresia.rol == "owner")  # noqa: E712
        .all()
    )
    return sorted({(e or "").strip().lower() for (e,) in filas if (e or "").strip()})


def mensaje(nombre: str, ultimo_ingreso: Optional[date], dias: int, eliminar_el: date) -> tuple[str, str]:
    """El asunto y el cuerpo del aviso. En «usted», como los correos de la
    cuenta que RECABRA le manda a la dueña (los de cobro)."""
    from app.services.mailer import html_shell

    asunto = f"RECABRA · Su cuenta de {nombre} lleva {dias} días sin uso y se va a eliminar"
    filas = [
        ("Supermercado", escape(nombre)),
        ("Último ingreso", fecha_corta(ultimo_ingreso) if ultimo_ingreso else "Nadie ha entrado todavía"),
        ("Se elimina el", fecha_corta(eliminar_el)),
    ]
    pie = (
        "Nadie ha entrado a esta cuenta en ese tiempo. Si quiere conservarla, basta con entrar a "
        f"RECABRA antes del {fecha_corta(eliminar_el)}. Si no la va a usar, no tiene que hacer nada: ese día "
        "la eliminamos, con el plano, los muebles, las tarifas y el equipo que haya cargado. Una cuenta "
        "eliminada no se puede recuperar; si más adelante quiere volver, puede crear una nueva."
    )
    return asunto, html_shell(asunto, filas, pie)


def mensaje_de_eliminada(nombre: str) -> tuple[str, str]:
    """Lo que se le escribe a la dueña el día que su cuenta se eliminó."""
    from app.services.mailer import html_shell

    asunto = f"RECABRA · Su cuenta de {nombre} fue eliminada por falta de uso"
    pie = (
        "Se lo avisamos por correo y nadie entró en el plazo. La cuenta y lo que tenía cargado ya no "
        "existen y no se pueden recuperar. Si quiere volver a usar RECABRA, puede crear una cuenta nueva "
        "cuando quiera."
    )
    return asunto, html_shell(asunto, [("Supermercado", escape(nombre))], pie)


def _candidata(slug: str, uso: dict, senales: Optional[dict], hoy: date) -> bool:
    """¿El registro Y la base dicen que nadie la usa? (Las condiciones de
    cuenta —activa, sin suscripción, estado activo— las filtra `correr`.)"""
    if not uso.get("sin_uso") or senales is None:
        return False
    # Sin el dato no se decide (una señal vieja, sin `contratos`, no autoriza
    # un borrado): tiene que decir, explícito, que no hay ninguno.
    if senales.get("contratos") != 0:
        return False
    actividad = senales.get("ultima_actividad")
    return actividad is None or (hoy - actividad).days >= dias_sin_uso()


def correr(
    senales: dict[str, dict],
    hoy: Optional[date] = None,
    *,
    ensayo: Optional[bool] = None,
    parar: Optional[Callable[[], bool]] = None,
) -> Plan:
    """Una pasada. ``senales`` es ``{slug: senales_de_la_base(...)}`` de los
    clientes que el mantenimiento pudo leer en ESTA vuelta. ``ensayo=None`` hace
    lo que diga el interruptor; ``True`` nunca escribe ni manda."""
    from app.clientes import es_el_de_siempre, sesion_registro
    from app.models.cobro import Suscripcion
    from app.models.inactividad import AvisoDeInactividad
    from app.models.models import ClienteRow
    from app.models.plataforma import BitacoraPlataforma, EstadoCliente
    from app.plataforma_estado import correos_de_operador
    from app.services import mailer

    dia = hoy or hoy_en_colombia()
    if ensayo is None:
        ensayo = not prendido()
    plan = Plan(hoy=dia, ensayo=ensayo)

    reg = sesion_registro()
    try:
        uso = uso_por_cliente(reg, dia)
        con_suscripcion = {s for (s,) in reg.query(Suscripcion.cliente_slug).all()}
        # Sólo el plan gratis DICHO por su fila (`models/plan.py`). Sin fila es
        # «completo» (Galerías, los de antes, los fundados a mano) y con «pago»
        # puesto a mano por la operadora paga o es invitado: ninguno se borra.
        from app.models.plan import PlanDeCliente
        en_plan_gratis = {s for (s,) in reg.query(PlanDeCliente.slug).filter(PlanDeCliente.plan == "gratis").all()}
        estados = {e.slug: e.estado for e in reg.query(EstadoCliente).all()}
        avisos = {a.cliente_slug: a for a in reg.query(AvisoDeInactividad).all()}
        filas = reg.query(ClienteRow).order_by(ClienteRow.slug).all()
        #: (slug, nombre, correos de las dueñas): archivadas en esta vuelta —o
        #: en una anterior, si el borrado falló— y listas para borrar.
        por_borrar: list[tuple[str, str, list[str]]] = []

        for fila in filas:
            if parar is not None and parar():
                break
            slug = fila.slug
            aviso = avisos.get(slug)
            try:
                if es_el_de_siempre(fila):
                    continue
                if not fila.activo:
                    # Archivada. Si la archivó ESTO (llegó su fecha y el borrado
                    # falló), se reintenta; si fue a mano, no es de acá.
                    if (not ensayo and aviso is not None and aviso.avisado_en is not None
                            and aviso.archivado_en is not None):
                        por_borrar.append((slug, fila.nombre, _duenias(reg, slug)))
                    continue
                if aviso is not None and aviso.archivado_en is not None:
                    # La operadora la reactivó: el reloj arranca de nuevo.
                    if not ensayo:
                        aviso.archivado_en = None
                        aviso.avisado_en = None
                        aviso.archivar_desde = None
                        aviso.no_antes_de = dia + timedelta(days=dias_sin_uso())
                        reg.commit()
                    continue
                elegible = (
                    slug in en_plan_gratis
                    and slug not in con_suscripcion
                    and (estados.get(slug) or "activo") == "activo"
                    and _candidata(slug, uso.get(slug) or {}, senales.get(slug), dia)
                )
                if elegible:
                    plan.sin_uso.append(slug)

                if aviso is not None and aviso.avisado_en is not None:
                    # Ya se le avisó: ¿volvió, sigue en plazo o le llegó el día?
                    if not elegible and slug in senales:
                        plan.volvieron.append(slug)
                        if not ensayo:
                            reg.delete(aviso)
                            reg.commit()
                    elif not elegible:
                        plan.en_espera.append(slug)  # no se pudo leer su base: no se decide hoy
                    elif aviso.archivar_desde is not None and dia >= aviso.archivar_desde:
                        plan.eliminadas.append(slug)
                        if not ensayo:
                            # Primero se archiva (nadie entra mientras se borra)
                            # y queda la constancia; el borrado va al final,
                            # con el registro ya cerrado.
                            correos = _duenias(reg, slug)
                            fila.activo = False
                            aviso.archivado_en = datetime.now(timezone.utc)
                            reg.add(BitacoraPlataforma(
                                email=ACTOR, accion=ACCION_BITACORA,
                                periodo=f"{slug}:{dia.year:04d}-{dia.month:02d}",
                                en=datetime.now(timezone.utc),
                            ))
                            reg.commit()
                            por_borrar.append((slug, fila.nombre, correos))
                    else:
                        plan.en_espera.append(slug)
                    continue

                if not elegible:
                    continue
                if aviso is not None and aviso.no_antes_de is not None and dia < aviso.no_antes_de:
                    continue
                para = _duenias(reg, slug)
                if not para:
                    plan.sin_destino.append(slug)
                    continue
                if ensayo:
                    plan.avisadas.append(slug)
                    continue
                datos = uso[slug]
                archivar_el = dia + timedelta(days=dias_de_aviso())
                asunto, cuerpo = mensaje(fila.nombre, datos["ultimo_ingreso"], datos["dias_sin_ingreso"], archivar_el)
                # Uno por destinataria: nadie ve el correo de otra. Con que a
                # una le haya llegado, el aviso cuenta como dado.
                if not any([mailer.send_mail_to([d], asunto, cuerpo) for d in para]):
                    plan.sin_mandar.append(slug)
                    continue
                if aviso is None:
                    aviso = AvisoDeInactividad(cliente_slug=slug)
                    reg.add(aviso)
                aviso.avisado_en = datetime.now(timezone.utc)
                aviso.archivar_desde = archivar_el
                aviso.no_antes_de = None
                reg.commit()
                plan.avisadas.append(slug)
            except Exception:  # noqa: BLE001 — una cuenta con algo roto no frena a las demás
                log.exception("La revisión de inactividad falló para el cliente %s", slug)
                plan.errores.append(slug)
                try:
                    reg.rollback()
                except Exception:  # noqa: BLE001
                    pass
    finally:
        reg.close()

    borradas: list[tuple[str, str]] = []
    if por_borrar:
        from app.services.baja import NoSeBorra, borrar_archivado

        for slug, nombre, correos in por_borrar:
            if parar is not None and parar():
                break
            try:
                borrar_archivado(slug)
            except NoSeBorra as e:
                # Queda archivada, con su base intacta: se reintenta en la
                # vuelta siguiente (o la operadora la reactiva o la borra).
                log.error("No se pudo eliminar la cuenta sin uso %s: %s", slug, e)
                plan.errores.append(slug)
                if slug in plan.eliminadas:
                    plan.eliminadas.remove(slug)
                continue
            except Exception:  # noqa: BLE001
                log.exception("El borrado de la cuenta sin uso %s falló", slug)
                plan.errores.append(slug)
                if slug in plan.eliminadas:
                    plan.eliminadas.remove(slug)
                continue
            borradas.append((slug, nombre))
            if slug not in plan.eliminadas:
                plan.eliminadas.append(slug)  # un reintento que esta vez salió
            asunto, cuerpo = mensaje_de_eliminada(nombre)
            for destino in correos:
                try:
                    mailer.send_mail_to([destino], asunto, cuerpo)
                except Exception:  # noqa: BLE001 — el correo de despedida no deshace nada
                    log.exception("No salió el correo de cuenta eliminada de %s", slug)

    if borradas:
        # Borrar cambia quién puede entrar y qué lista la consola: las cachés
        # de `buscar` las vacía el ORM al confirmar; las de la consola, acá.
        try:
            from app.plataforma_metricas import limpiar_cache_metricas

            limpiar_cache_metricas()
        except Exception:  # noqa: BLE001
            pass
        destino = correos_de_operador()
        if destino:
            filas_html = [(escape(nombre), escape(slug)) for slug, nombre in borradas]
            asunto = "RECABRA · cuentas eliminadas por falta de uso"
            mailer.send_mail_to(destino, asunto, mailer.html_shell(
                asunto, filas_html,
                "Estaban en plan gratis, sin ningún contrato propio. Se les avisó por correo y nadie entró "
                "en el plazo. Se borró su base y sus filas del registro: no se pueden reactivar.",
            ))
    return plan
