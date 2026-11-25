"""Cómo opera la tienda de UN cliente, para la asesoría (2026-11-25).

Las lecturas que el dueño de RECABRA pidió sumar a la sesión de asesoría
(«hazlos todos»; en esta tanda, las que son LECTURAS de lo que ya se guarda):

1. **Montajes**: de lo que vendió, cuánto está montado y verificado, cuánto
   sin montar o «no se pudo» (con el motivo, que es una lista fija), y cuánto
   tarda: del arranque del contrato al montaje y del montaje a la verificación.
2. **Equipo**: cuántas personas con cuenta tiene por rol, cuántas entraron en
   30 días y qué TIPO de cosas hace cada rol (la bitácora del supermercado,
   agrupada). Sólo conteos: ni nombres, ni correos, ni la línea de la bitácora.
3. **Planogramas de la tienda**: los muebles no comercializables del plano
   contra los planogramas publicados: cuántas caras tienen, cuántas no y cómo
   está la guía de la versión que rige.
4. **Renovaciones**: con cuánta anticipación se firmaron las del pasado (el día
   de la firma sale de la línea «contrato.alta» de la bitácora del supermercado:
   SÓLO su fecha) y, de lo que vence en 60 días, qué ya tiene la siguiente.
5. **Salidas**: por qué se fueron los proveedores en 12 meses. **La causa no es
   texto libre**: ``bajas_de_contrato.motivo`` es ``cancelado`` o ``sede``
   (lista fija) y un contrato que terminó por fecha sin otro después «venció sin
   renovar». No hay un campo donde alguien escriba el porqué, así que no hay
   nada que sanear ni que agrupar por palabras: se cuentan las causas.

**Sólo lee**, como ``plataforma_detalle``: ningún ``add``/``commit``/``delete``.
Abre la base de ESTE cliente una vez y el registro (membresías y último
ingreso) para el conteo del equipo. **Nada sale sin agregar**: ni un nombre de
proveedor, ni de persona, ni un correo, ni una nota, ni el detalle de una línea
de bitácora, ni su IP, ni un id. Los códigos de espacio no salen tampoco: el
detalle ya los publica. Cada dato está en el ``CATALOGO`` del reporte de
transparencia (``montajes_de_contratos``, ``uso_por_rol``,
``planogramas_de_la_tienda``, ``renovaciones``, ``salidas_de_proveedores``).
"""
import json
import logging
from datetime import date, datetime, time, timedelta, timezone
from statistics import median

from app.fechas import ZONA_DEL_NEGOCIO
from app.fechas import hoy as hoy_en_colombia
from app.plataforma_detalle import BaseIlegible
from app.plataforma_metricas import _ahora_iso, _es_comercializable, rango_del_periodo
from app.plataforma_tendencia import ClienteDesconocido

log = logging.getLogger("recabra.plataforma.operacion")

__all__ = ["armar_operacion", "BaseIlegible", "ClienteDesconocido", "GRUPOS_DE_ACCION", "grupo_de_accion"]

#: Lo que se le toca montar ya: empezó o empieza en 7 días o menos (la regla
#: de Montajes, `utils/montajes.ts::DIAS_ANTES_DE_EMPEZAR`).
DIAS_ANTES_DE_EMPEZAR = 7
#: La ventana del equipo: los últimos 30 días hasta hoy (la de adopción).
DIAS_EQUIPO = 30
#: Lo que «vence» (la ventana del detalle).
DIAS_POR_VENCER = 60
#: Para los tiempos de montaje: los contratos que arrancaron en los últimos 12 meses.
DIAS_HISTORIA = 365

#: Los roles de la bitácora del supermercado que se cuentan, en este orden.
#: «plataforma» (RECABRA atendiendo un derecho), «anónimo» (un intento fallido)
#: y «sistema» (el mantenimiento) no son el equipo y no se cuentan.
ROLES = ("owner", "admin", "worker", "montaje")

#: El TIPO de acción, por el prefijo del código de la bitácora. La regla es
#: fija y la lee el operador en la pantalla: nunca se mira el detalle de la línea.
GRUPOS_DE_ACCION = (
    ("ingresos", ("login.", "clave.")),
    ("contratos", ("contrato.", "reserva", "participacion.", "cobro.")),
    ("plano", ("plano.", "sede.", "espacio.", "ficha_mueble.", "repisa.", "distribucion.", "zona")),
    ("montajes", ("montaje.", "guia.", "planograma.", "destino.", "planometria.", "archivo.", "enlace.")),
    ("equipo_y_ajustes", ("usuario.", "invitacion.", "ajustes.", "terminos.", "datos.", "supresion.",
                          "copia.", "proveedor.", "arte.", "titular.")),
)


def grupo_de_accion(accion: str) -> str:
    """El grupo de un código de la bitácora (``contrato.alta`` → ``contratos``);
    ``otras`` si ningún prefijo lo toma."""
    a = (accion or "").strip().lower()
    for grupo, prefijos in GRUPOS_DE_ACCION:
        if any(a.startswith(p) for p in prefijos):
            return grupo
    return "otras"


def _utc(instante: datetime | None) -> datetime | None:
    if instante is None:
        return None
    return instante if instante.tzinfo else instante.replace(tzinfo=timezone.utc)


def _dia(instante: datetime | None) -> date | None:
    """El día de Colombia de una marca (SQLite la devuelve sin huso: es UTC)."""
    u = _utc(instante)
    return u.astimezone(ZONA_DEL_NEGOCIO).date() if u is not None else None


def _cuenta_desde(inicio: date) -> datetime:
    """Desde qué instante un reporte de montaje cuenta para el contrato que
    arranca ``inicio``: la medianoche de Colombia de la víspera (la regla de
    ``routers/montaje.py::_se_confirma_desde`` y ``utils/montajeDelContrato.ts``)."""
    return datetime.combine(inicio - timedelta(days=1), time.min, tzinfo=ZONA_DEL_NEGOCIO)


def _mediana(valores: list[int]) -> float | None:
    return float(median(valores)) if valores else None


def _tramos(dias: list[int], cortes: tuple[tuple[str, int | None], ...]) -> list[dict]:
    """Cuántos valores caen en cada tramo ``(clave, tope inclusive)``; el último
    tope ``None`` es «más»."""
    salida = []
    for clave, tope in cortes:
        salida.append({"tramo": clave, "contratos": 0, "_tope": tope})
    for d in dias:
        for t in salida:
            if t["_tope"] is None or d <= t["_tope"]:
                t["contratos"] += 1
                break
    for t in salida:
        t.pop("_tope")
    return salida


# ─── Los contratos, con su id (sólo para cruzar; el id no sale) ──────────────

def _contratos(db) -> list[dict]:
    """Todos los contratos de la base, sin la sede de ejemplo: código, fechas,
    canon del mes, si alguien lo cerró (y cómo) y el proveedor como NÚMERO (el
    id interno, para saber si la siguiente es del mismo; nunca sale)."""
    from app.models.models import Space, SpaceLease
    from app.services.historial import cerrados_a_mano
    from app.services.meses import al_mes_de
    from app.services.sede_de_ejemplo import fuera_el_ejemplo

    filas = fuera_el_ejemplo(
        db,
        db.query(SpaceLease.id, Space.code, SpaceLease.supplier_id, SpaceLease.start_date,
                 SpaceLease.end_date, SpaceLease.monthly_rent)
        .join(Space, Space.id == SpaceLease.space_id),
    ).all()
    cerrados = cerrados_a_mano(db, [f[0] for f in filas])
    return [
        {
            "id": lid, "codigo": (codigo or "").strip().upper(), "proveedor": prov,
            "inicio": ini, "fin": fin, "canon": al_mes_de(total or 0.0, ini, fin),
            "cerrado": cerrados.get(lid),  # None | "cancelado" | "reemplazado"
        }
        for lid, codigo, prov, ini, fin, total in filas
    ]


def siguiente_de(c: dict, por_codigo: dict) -> dict | None:
    """El contrato que sigue a ``c`` en su espacio: no cerrado a mano, empieza
    después que ``c`` y termina después. El más temprano, si hay varios."""
    candidatos = [
        o for o in por_codigo.get(c["codigo"], [])
        if o["id"] != c["id"] and o["cerrado"] is None and o["inicio"] > c["inicio"] and o["fin"] > c["fin"]
    ]
    return min(candidatos, key=lambda o: (o["inicio"], o["id"])) if candidatos else None


# ─── 1 · Montajes ─────────────────────────────────────────────────────────────

def _montajes(db, contratos: list[dict], dia: date) -> dict:
    from app.models.models import MountConfirmation
    from app.models.vender import MontajePendiente, VerificacionDeMontaje

    reportes: dict[str, list] = {}
    for m in (db.query(MountConfirmation.id, MountConfirmation.space_code, MountConfirmation.estado,
                       MountConfirmation.motivo, MountConfirmation.confirmado_en)
              .filter(MountConfirmation.archivado_en.is_(None)).all()):
        reportes.setdefault((m[1] or "").strip().upper(), []).append(m)
    verificaciones: dict[int, list] = {}
    for v in db.query(VerificacionDeMontaje.montaje_id, VerificacionDeMontaje.resultado,
                      VerificacionDeMontaje.verificada_en).all():
        verificaciones.setdefault(v[0], []).append(v)
    pendientes = {lid for (lid,) in db.query(MontajePendiente.lease_id).all()}

    def reportes_de(c):
        desde = _cuenta_desde(c["inicio"])
        return sorted((r for r in reportes.get(c["codigo"], []) if r[4] is not None and _utc(r[4]) >= desde),
                      key=lambda r: (_utc(r[4]), r[0]))

    estados = {k: 0 for k in ("verificado", "no_coincide", "sin_verificar", "no_se_pudo",
                              "sin_montar", "esperando_planometria")}
    motivos: dict[str, int] = {}
    vigentes = [c for c in contratos if c["cerrado"] is None
                and c["inicio"] <= dia + timedelta(days=DIAS_ANTES_DE_EMPEZAR) and c["fin"] >= dia]
    for c in vigentes:
        lista = reportes_de(c)
        if not lista:
            estados["esperando_planometria" if c["id"] in pendientes else "sin_montar"] += 1
            continue
        ultimo = lista[-1]
        if ultimo[2] == "no_montado":
            estados["no_se_pudo"] += 1
            motivo = ultimo[3] if ultimo[3] in ("sin_material", "sin_producto", "espacio_ocupado") else "otro"
            motivos[motivo] = motivos.get(motivo, 0) + 1
            continue
        vs = sorted(verificaciones.get(ultimo[0], []), key=lambda v: _utc(v[2]))
        if not vs:
            estados["sin_verificar"] += 1
        elif vs[-1][1] == "coincide":
            estados["verificado"] += 1
        else:
            estados["no_coincide"] += 1

    # Cuánto tarda, con los contratos que arrancaron en 12 meses.
    hasta_montaje: list[int] = []
    hasta_verificacion: list[int] = []
    for c in contratos:
        if c["cerrado"] == "reemplazado" or not (dia - timedelta(days=DIAS_HISTORIA) <= c["inicio"] <= dia):
            continue
        montados = [r for r in reportes_de(c) if r[2] == "montado"]
        if not montados:
            continue
        primero = montados[0]
        hasta_montaje.append(max(0, (_dia(primero[4]) - c["inicio"]).days))
        vs = sorted(verificaciones.get(primero[0], []), key=lambda v: _utc(v[2]))
        if vs:
            hasta_verificacion.append(max(0, (_dia(vs[0][2]) - _dia(primero[4])).days))

    cortes = (("0", 0), ("1_3", 3), ("4_7", 7), ("mas_7", None))
    return {
        "contratos": len(vigentes),
        "por_estado": estados,
        "motivos_no_se_pudo": dict(sorted(motivos.items())),
        "dias_hasta_montaje": {"mediana": _mediana(hasta_montaje), "contratos": len(hasta_montaje),
                               "tramos": _tramos(hasta_montaje, cortes)},
        "dias_hasta_verificacion": {"mediana": _mediana(hasta_verificacion), "contratos": len(hasta_verificacion),
                                    "tramos": _tramos(hasta_verificacion, cortes)},
    }


# ─── 2 · El equipo ────────────────────────────────────────────────────────────

def _equipo(db, slug: str, dia: date) -> dict:
    from app.clientes import sesion_registro
    from app.models.identidad import Membresia, Usuario
    from app.models.models import AuditEntry

    corte = datetime.combine(dia - timedelta(days=DIAS_EQUIPO), time.min, tzinfo=ZONA_DEL_NEGOCIO)
    reg = sesion_registro()
    try:
        filas = (reg.query(Membresia.rol, Usuario.ultimo_login)
                 .join(Usuario, Usuario.id == Membresia.usuario_id)
                 .filter(Membresia.cliente_slug == slug, Membresia.activo == True)  # noqa: E712
                 .all())
    finally:
        reg.close()
    personas: dict[str, int] = {}
    entraron: dict[str, int] = {}
    for rol, login in filas:
        personas[rol] = personas.get(rol, 0) + 1
        if login is not None and _utc(login) >= corte:
            entraron[rol] = entraron.get(rol, 0) + 1

    # La bitácora del supermercado: SÓLO el rol, el código de la acción y la
    # fecha. Ni el detalle (trae nombres y correos), ni la IP, ni la entidad.
    acciones: dict[str, dict[str, int]] = {}
    for rol, accion in (db.query(AuditEntry.rol, AuditEntry.accion)
                        .filter(AuditEntry.at >= corte.astimezone(timezone.utc)).all()):
        if rol not in ROLES:
            continue
        g = grupo_de_accion(accion)
        acciones.setdefault(rol, {}).setdefault(g, 0)
        acciones[rol][g] += 1

    return {
        "dias": DIAS_EQUIPO,
        "roles": [
            {
                "rol": rol,
                "personas": personas.get(rol) if rol != "montaje" else None,
                "entraron": entraron.get(rol) if rol != "montaje" else None,
                "acciones": dict(sorted(acciones.get(rol, {}).items())),
            }
            for rol in ROLES
            if personas.get(rol) or acciones.get(rol)
        ],
    }


# ─── 3 · Los planogramas de la tienda ─────────────────────────────────────────

def _planogramas(db, dia: date) -> dict:
    from app.models.models import LayoutSnapshot
    from app.models.planogramas import Planograma, VersionDePlanograma
    from app.services import sede_de_ejemplo
    from app.services.layout_lookup import NUNCA_ALQUILABLE, caras_de
    from app.services.supervision_planogramas import _ultimos, estado_de

    ejemplo = sede_de_ejemplo.nombre(db)
    caras: list[tuple[str, str, str]] = []  # (SEDE, fixture_id, cara)
    for snap in db.query(LayoutSnapshot).all():
        sede_snap = (snap.sede or "").strip().upper()
        if ejemplo is not None and sede_snap == ejemplo:
            continue
        try:
            fixtures = json.loads(snap.fixtures_json or "[]")
        except (TypeError, ValueError):
            continue
        for f in fixtures if isinstance(fixtures, list) else []:
            if not isinstance(f, dict) or _es_comercializable(f) or str(f.get("type") or "") in NUNCA_ALQUILABLE:
                continue
            fid = str(f.get("id") or "").strip()
            if not fid:
                continue
            sede = str(f.get("sede") or snap.sede or "").strip().upper()
            caras.append((sede, fid, "A"))
            if caras_de(f) == 2:
                caras.append((sede, fid, "B"))

    planos = {((p.sede or "").strip().upper(), p.fixture_id, (p.cara or "A").upper()): p.id
              for p in db.query(Planograma).all()}
    versiones: dict[int, list] = {}
    for v in db.query(VersionDePlanograma).all():
        versiones.setdefault(v.planograma_id, []).append(v)
    rigen = {}
    for pid, vs in versiones.items():
        vigentes = [v for v in vs if v.rige_desde <= dia and (v.hasta is None or v.hasta >= dia)]
        if vigentes:
            rigen[pid] = (max(vigentes, key=lambda v: v.numero), "vigente")
        else:
            rigen[pid] = (max(vs, key=lambda v: v.numero), "programada" if any(v.rige_desde > dia for v in vs) else "vencida")
    avisos, revisiones = _ultimos(db, [v.id for v, _e in rigen.values()])

    guia = {k: 0 for k in ("coincide", "por_revisar", "no_coincide", "no_se_pudo", "sin_montar", "no_rige")}
    por_sede: dict[str, dict] = {}
    con = 0
    for sede, fid, cara in caras:
        fila = por_sede.setdefault(sede, {"sede": sede, "caras": 0, "con_planograma": 0})
        fila["caras"] += 1
        pid = planos.get((sede, fid, cara))
        if pid is None or pid not in rigen:
            continue
        con += 1
        fila["con_planograma"] += 1
        version, estado_version = rigen[pid]
        e = estado_de(avisos.get(version.id), revisiones.get(version.id), estado_version)
        guia[e if e in guia else "no_rige"] += 1
    return {
        "caras": len(caras),
        "con_planograma": con,
        "sin_planograma": len(caras) - con,
        "guia": guia,
        "por_sede": [dict(f, sin_planograma=f["caras"] - f["con_planograma"]) for _s, f in sorted(por_sede.items())],
    }


# ─── 4 y 5 · Renovaciones y salidas ───────────────────────────────────────────

def _firmas(db) -> dict[int, date]:
    """``{lease_id: día en que se firmó}``: la línea «contrato.alta» de la
    bitácora del supermercado. SÓLO el id de la entidad y la fecha: el detalle
    de la línea (proveedor, correo de quien la anotó) no se lee."""
    from app.models.models import AuditEntry

    firmas: dict[int, date] = {}
    for eid, at in (db.query(AuditEntry.entidad_id, AuditEntry.at)
                    .filter(AuditEntry.accion == "contrato.alta", AuditEntry.entidad == "contrato").all()):
        try:
            lid = int(eid)
        except (TypeError, ValueError):
            continue
        d = _dia(at)
        if d is not None and (lid not in firmas or d < firmas[lid]):
            firmas[lid] = d
    return firmas


def _bajas(db) -> dict[int, tuple[str, date]]:
    from app.models.vender import BajaDeContrato

    return {lid: (motivo, efectiva) for lid, motivo, efectiva in
            db.query(BajaDeContrato.lease_id, BajaDeContrato.motivo, BajaDeContrato.efectiva).all()}


def _renovaciones_y_salidas(db, contratos: list[dict], anio_mes: str, dia: date) -> tuple[dict, dict]:
    from app.plataforma_metricas import _corrido

    por_codigo: dict[str, list] = {}
    for c in contratos:
        por_codigo.setdefault(c["codigo"], []).append(c)
    firmas = _firmas(db)
    bajas = _bajas(db)

    # Renovaciones del pasado: el contrato anterior terminó (fin < hoy), sin
    # cerrarse a mano, y el que sigue es del MISMO proveedor.
    anticipacion: list[int] = []
    sin_fecha = 0
    for c in contratos:
        if c["cerrado"] is not None or c["fin"] >= dia:
            continue
        s = siguiente_de(c, por_codigo)
        if s is None or s["proveedor"] != c["proveedor"]:
            continue
        firma = firmas.get(s["id"])
        if firma is None:
            sin_fecha += 1
        else:
            anticipacion.append((c["fin"] - firma).days)

    # Lo que vence ahora (0..60 días desde hoy): ¿ya tiene la siguiente?
    vencen = {"total": 0, "renovados": 0, "reasignados": 0, "sin_siguiente": 0}
    for c in contratos:
        if c["cerrado"] is not None or not (0 <= (c["fin"] - dia).days <= DIAS_POR_VENCER):
            continue
        vencen["total"] += 1
        s = siguiente_de(c, por_codigo)
        if s is None:
            vencen["sin_siguiente"] += 1
        elif s["proveedor"] == c["proveedor"]:
            vencen["renovados"] += 1
        else:
            vencen["reasignados"] += 1

    cortes = (("despues", -1), ("0_15", 15), ("16_30", 30), ("31_60", 60), ("mas_60", None))
    renovaciones = {
        "renovadas": len(anticipacion) + sin_fecha,
        "sin_fecha_de_firma": sin_fecha,
        "mediana_dias_antes": _mediana(anticipacion),
        "tramos": _tramos(anticipacion, cortes),
        "vencen_60d": vencen,
    }

    # Salidas en los 12 meses que terminan en el período: por causa, nunca por
    # proveedor.
    desde, _h = rango_del_periodo(_corrido(anio_mes, -11))
    _d, hasta = rango_del_periodo(anio_mes)
    causas = {k: {"contratos": 0, "canon_mensual": 0.0} for k in ("vencio_sin_renovar", "cancelado", "sede_borrada")}
    seguidos = {"renovados": 0, "reasignados": 0}
    for c in contratos:
        if c["cerrado"] == "reemplazado":
            continue  # se editó: el acuerdo sigue en el contrato que lo reemplaza
        if c["cerrado"] == "cancelado":
            motivo, efectiva = bajas.get(c["id"], ("cancelado", None))
            sale = efectiva or c["fin"]
            causa = "sede_borrada" if motivo == "sede" else "cancelado"
        else:
            sale = c["fin"]
            if sale >= dia:
                continue  # todavía corre
            s = siguiente_de(c, por_codigo)
            if s is not None:
                if desde <= sale <= hasta:
                    seguidos["renovados" if s["proveedor"] == c["proveedor"] else "reasignados"] += 1
                continue
            causa = "vencio_sin_renovar"
        if not (desde <= sale <= hasta):
            continue
        causas[causa]["contratos"] += 1
        causas[causa]["canon_mensual"] += c["canon"]
    for v in causas.values():
        v["canon_mensual"] = round(v["canon_mensual"], 2)
    salidas = {"desde": desde.isoformat(), "hasta": hasta.isoformat(), "por_causa": causas, **seguidos}
    return renovaciones, salidas


# ─── La única puerta ──────────────────────────────────────────────────────────

def armar_operacion(slug: str, anio_mes: str) -> dict:
    """El cuerpo de ``GET /api/plataforma/clientes/{slug}/operacion``.

    ``ClienteDesconocido`` (404) o ``BaseIlegible`` (503), como el detalle."""
    from app.clientes import buscar, sesion_de

    cliente = buscar(slug)
    if cliente is None:
        raise ClienteDesconocido(slug)
    desde, hasta = rango_del_periodo(anio_mes)
    dia = hoy_en_colombia()
    try:
        db = sesion_de(cliente)
        try:
            contratos = _contratos(db)
            montajes = _montajes(db, contratos, dia)
            equipo = _equipo(db, cliente.slug, dia)
            planogramas = _planogramas(db, dia)
            renovaciones, salidas = _renovaciones_y_salidas(db, contratos, anio_mes, dia)
        finally:
            db.close()
    except Exception as e:  # noqa: BLE001
        log.exception("No se pudo leer la base del cliente %s para la operación", slug)
        raise BaseIlegible(slug) from e

    return {
        "cliente": {"slug": cliente.slug, "nombre": cliente.nombre},
        "periodo": anio_mes,
        "desde": desde.isoformat(),
        "hasta": hasta.isoformat(),
        "hoy": dia.isoformat(),
        "generado_en": _ahora_iso(),
        "montajes": montajes,
        "equipo": equipo,
        "planogramas": planogramas,
        "renovaciones": renovaciones,
        "salidas": salidas,
    }
