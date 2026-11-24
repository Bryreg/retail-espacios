"""La consola de RECABRA por tareas (2026-11-24): tres lecturas para quien opera.

* ``pendientes()`` — lo que espera una acción de la operadora HOY, en una sola
  lectura del registro: las solicitudes de activación del plan y las cuentas
  de cobro vencidas o por vencer (con lo que haría la escalera). Reúne lo que
  antes había que ir a buscar a dos cajones (Planes y Cobros), cada uno con su
  propia lectura de todos los clientes. **Barre a todos**: deja la línea
  ``pendientes`` en la bitácora, que alcanza el reporte de transparencia de
  todos (``plataforma_reporte._accesos_del_cliente``).
* ``ficha(slug)`` — un cliente con todo junto: su fila de estado de cuenta (la
  misma de ``GET /clientes``), su plan con el historial, su cobro (la misma
  fila de ``GET /cobros``), quiénes tienen acceso (sólo cuántos, por rol), si
  su base responde, si tiene correos sin salir, sus solicitudes de supresión y
  lo último que la plataforma hizo o miró de él. **Sólo ese cliente**: deja la
  línea ``ficha`` con ``periodo="<slug>:<AAAA-MM>"``, que alcanza sólo su
  reporte. No abre la base de negocio de nadie.
* ``ajustes()`` — los ajustes VIGENTES del sistema, que se cambian en Render
  (variables de entorno), para leerlos sin entrar al panel. **Nunca un
  secreto**: de una clave sólo se dice si está puesta. No es un dato de ningún
  cliente: no deja línea, como ``/salud``.

Todo es sólo lectura. Las acciones siguen siendo las rutas de siempre.
"""
from __future__ import annotations

import os
from datetime import date, datetime, time, timedelta, timezone

#: Una cuenta de cobro que vence dentro de estos días ya pide atención.
DIAS_POR_VENCER = 5
#: Cuánto de la bitácora de la plataforma trae la ficha.
DIAS_DE_HISTORIA = 90
LINEAS_DE_HISTORIA = 30


class ClienteDesconocido(Exception):
    pass


def _dia(valor) -> date | None:
    if valor is None:
        return None
    if isinstance(valor, datetime):
        return valor.date()
    if isinstance(valor, date):
        return valor
    try:
        return date.fromisoformat(str(valor)[:10])
    except ValueError:
        return None


def _pide_atencion(fila: dict, hoy: date) -> bool:
    """Una fila de la cartera que la operadora tiene que mirar hoy."""
    if not fila.get("activo") or fila.get("exento"):
        return False
    if fila.get("dias_atraso") is not None:
        return True
    prox = fila.get("proxima_factura")
    vence = _dia(prox.get("vence_el")) if prox else None
    if vence is not None and vence <= hoy + timedelta(days=DIAS_POR_VENCER):
        return True
    corresponde = fila.get("estado_correspondiente")
    return corresponde is not None and corresponde != fila.get("estado")


def pendientes() -> dict:
    from app.services import cobranza
    from app.services import plan as plan_srv

    planes = plan_srv.planes_para_la_consola()
    solicitudes = [s for s in planes["solicitudes"] if s["estado"] == "pendiente"]
    con_solicitud = {s["cliente_slug"] for s in solicitudes}
    cartera = cobranza.cartera()
    hoy = _dia(cartera["hoy"]) or date.today()
    cobros = [c for c in cartera["clientes"] if _pide_atencion(c, hoy)]
    cobros.sort(key=lambda c: (-(c["dias_atraso"] or 0), c["nombre"].lower()))
    return {
        "hoy": cartera["hoy"],
        "cobranza_automatica": cartera["cobranza_automatica"],
        "precio": planes["precio"],
        "solicitudes": solicitudes,
        "planes": [c for c in planes["clientes"] if c["slug"] in con_solicitud],
        "cobros": cobros,
        "dias_por_vencer": DIAS_POR_VENCER,
    }


# ─── La ficha de un cliente ────────────────────────────────────────────────

def _personas(reg, slug: str) -> dict:
    """Cuántas personas tienen acceso, por rol, y cuántas invitaciones esperan.
    Nunca quiénes: la consola no muestra a la gente de un supermercado."""
    from sqlalchemy import func

    from app.models.identidad import Invitacion, Membresia

    por_rol = dict(
        reg.query(Membresia.rol, func.count(Membresia.id))
        .filter(Membresia.cliente_slug == slug, Membresia.activo == True)  # noqa: E712
        .group_by(Membresia.rol)
        .all()
    )
    ahora = datetime.now(timezone.utc)
    invitaciones = 0
    for inv in reg.query(Invitacion).filter(Invitacion.cliente_slug == slug, Invitacion.usada_en.is_(None)).all():
        if getattr(inv, "anulada_en", None) is not None:
            continue
        expira = inv.expira_en if inv.expira_en.tzinfo else inv.expira_en.replace(tzinfo=timezone.utc)
        if expira > ahora:
            invitaciones += 1
    return {
        "duenos": int(por_rol.get("owner", 0)),
        "administradores": int(por_rol.get("admin", 0)),
        "trabajadores": int(por_rol.get("worker", 0)),
        "invitaciones_pendientes": invitaciones,
    }


def _con_correos_pendientes() -> set[str]:
    import app.main as principal

    with principal._con_correos_candado:
        return set(principal._con_correos)


def con_correos_pendientes() -> list[str]:
    """Los clientes con correos que esperan reintento (en memoria: lo anota
    la cola de correos de este proceso en cada pasada)."""
    return sorted(_con_correos_pendientes())


def ficha(slug: str, fila_de_estado: dict) -> dict:
    """``fila_de_estado`` es la misma fila de ``GET /clientes`` (la arma el
    router, que es donde vive esa forma)."""
    from app.clientes import degradados, sesion_registro
    from app.models.supresion import SolicitudSupresion
    from app.plan import plan_de
    from app.plataforma_reporte import _accesos_del_cliente
    from app.services import cobranza
    from app.services import plan as plan_srv

    cartera = cobranza.cartera()
    cobro = next((c for c in cartera["clientes"] if c["slug"] == slug), None)
    planes = plan_srv.planes_para_la_consola()
    plan_fila = next((c for c in planes["clientes"] if c["slug"] == slug), None)
    solicitudes = [s for s in planes["solicitudes"] if s["cliente_slug"] == slug]

    reg = sesion_registro()
    try:
        personas = _personas(reg, slug)
        supresiones = [
            {
                "id": s.id, "estado": s.estado, "motivo": s.motivo, "email": s.email,
                "creado_en": s.creado_en, "atendido_en": s.atendido_en, "atendido_por": s.atendido_por,
                "nota": s.nota, "cliente_slug": s.cliente_slug, "usuario_id": s.usuario_id,
            }
            for s in reg.query(SolicitudSupresion)
            .filter(SolicitudSupresion.cliente_slug == slug)
            .order_by(SolicitudSupresion.creado_en.desc())
            .all()
        ]
        hasta = datetime.now(timezone.utc)
        desde = datetime.combine(hasta.date() - timedelta(days=DIAS_DE_HISTORIA), time.min, tzinfo=timezone.utc)
        accesos = _accesos_del_cliente(reg, slug, desde, hasta)
    finally:
        reg.close()

    return {
        "cliente": fila_de_estado,
        "plan": {
            "plan": plan_de(slug),
            "fila": plan_fila,
            "historial": plan_srv.historial(slug)[:20],
            "solicitudes": solicitudes,
            "precio": planes["precio"],
        },
        "cobro": cobro,
        "cobranza_automatica": cartera["cobranza_automatica"],
        "hoy": cartera["hoy"],
        "personas": personas,
        "base_responde": slug not in degradados(),
        "correos_sin_salir": slug in _con_correos_pendientes(),
        "supresiones": supresiones,
        "historia": {"dias": DIAS_DE_HISTORIA, "lineas": accesos["lineas"][:LINEAS_DE_HISTORIA], "total": accesos["total"]},
    }


# ─── Los ajustes vigentes ──────────────────────────────────────────────────

def _env(nombre: str) -> str:
    return (os.getenv(nombre) or "").strip()


def _si_no(prendido: bool) -> str:
    return "prendido" if prendido else "apagado"


def _puesta(nombre: str) -> str:
    return "configurada" if _env(nombre) else "sin configurar"


def ajustes() -> dict:
    """Cada ajuste con su valor VIGENTE (el que el programa está usando, que
    puede ser el de por defecto), el de por defecto, qué hace y dónde se
    cambia. Las claves secretas sólo dicen si están puestas."""
    from app import clientes
    from app.routers import alta
    from app.services import (
        cobranza_automatica, cuentas_inactivas, fotos_vencidas, limites_del_gratis, mailer, retencion,
        tamano_de_base, terminos,
    )
    from app.services import plan as plan_srv

    precio = plan_srv.precio()
    filas: list[dict] = []

    def fila(grupo: str, variable: str, valor, por_defecto, que: str, secreto: bool = False):
        filas.append({
            "grupo": grupo, "variable": variable,
            "valor": "" if valor is None else str(valor),
            "por_defecto": None if por_defecto is None else str(por_defecto),
            "que": que, "secreto": secreto,
        })

    g = "Plan y precio"
    fila(g, "PLAN_PRECIO_COP", precio["valor_cop"] if precio else "sin precio", "sin precio",
         "Precio del plan pago al mes, en pesos. Sin él, la pantalla dice que RECABRA escribe con el valor.")
    fila(g, "PLAN_PRECIO_UNIDAD", precio["unidad"] if precio else (_env("PLAN_PRECIO_UNIDAD") or "supermercado_mes"),
         "supermercado_mes", "Si el precio es por supermercado o por sede.")
    fila(g, "PLAN_DESCUENTO_DESDE_SEDE", _env("PLAN_DESCUENTO_DESDE_SEDE") or "sin descuento", "sin descuento",
         "Sólo por sede: con cuántas sedes baja el precio de todas.")
    fila(g, "PLAN_DESCUENTO_PCT", _env("PLAN_DESCUENTO_PCT") or "sin descuento", "sin descuento",
         "Sólo por sede: cuánto baja, en porcentaje.")
    fila(g, "PLAN_COTIZAR_MAS_DE_SEDES", _env("PLAN_COTIZAR_MAS_DE_SEDES") or "nunca", "nunca",
         "Sólo por sede: con más sedes que éstas, el valor se cotiza.")
    fila(g, "PLAN_MOSTRAR_TRANSFERENCIA", plan_srv._cuando_mostrar_la_transferencia(), "con_solicitud",
         "Cuándo ve el dueño los datos para transferir.")
    fila(g, "COBRO_INSTRUCCIONES_TRANSFERENCIA", _env("COBRO_INSTRUCCIONES_TRANSFERENCIA") or "sin texto", "sin texto",
         "Los datos para transferir que ve el dueño en «Activar el plan».")
    fila(g, "PLAN_AL_FUNDAR", plan_srv.plan_al_fundar(), "gratis",
         "Con qué plan nace un supermercado que se funda por el alta.")
    fila(g, "SEDE_DE_EJEMPLO", "no" if _env("SEDE_DE_EJEMPLO") == "0" else "sí", "sí",
         "Si el que se funda nace con la sede de ejemplo.")
    fila(g, "PLAN_GRATIS_DEJA_CANCELAR", _si_no(_env("PLAN_GRATIS_DEJA_CANCELAR").lower() in ("1", "true", "si", "sí", "on")),
         "apagado", "En plan gratis, si se puede cancelar un contrato o una reserva que ya existía.")

    g = "Topes del plan gratis"
    textos = {
        "GRATIS_MAX_SEDES": "Sedes con plano (sin contar la de ejemplo).",
        "GRATIS_MAX_MUEBLES_POR_SEDE": "Muebles en el plano de una sede.",
        "GRATIS_MAX_PERSONAS": "Equipo más invitaciones pendientes.",
        "GRATIS_MAX_CORREOS_POR_DIA": "Correos que la cuenta hace salir en un día.",
        "GRATIS_MAX_ARCHIVOS_MB": "Lo que pesan sus archivos, en MB.",
    }
    for nombre, valor in limites_del_gratis.topes().items():
        fila(g, nombre, valor if valor else "sin tope", limites_del_gratis.POR_DEFECTO[nombre], textos.get(nombre, ""))

    g = "Cobros y cuentas sin uso"
    fila(g, cobranza_automatica.INTERRUPTOR, _si_no(cobranza_automatica.automatica_prendida()), "apagado",
         "Prendida, la escalera pasa sola a gracia y a sólo lectura a las suscripciones automáticas. Apagada, sólo ensaya.")
    fila(g, cuentas_inactivas.INTERRUPTOR, _si_no(cuentas_inactivas.prendido()), "apagado",
         "Prendida, una cuenta gratis sin uso recibe el aviso y después se elimina. Apagada, sólo ensaya.")
    fila(g, "INACTIVIDAD_DIAS", cuentas_inactivas.dias_sin_uso(), 15, "Días sin ingresos para que una cuenta esté «sin uso».")
    fila(g, "INACTIVIDAD_AVISO_DIAS", cuentas_inactivas.dias_de_aviso(), 15, "Días entre el aviso y la eliminación.")

    g = "Altas"
    fila(g, "ALTAS_POR_DIA", alta.altas_por_dia() or "sin tope", 10, "Supermercados nuevos en 24 horas, en toda la plataforma.")
    fila(g, "ALTAS_POR_IP_DIA", alta.altas_por_ip_dia() or "sin tope", 3, "Altas desde una misma conexión en 24 horas.")
    fila(g, "ALTAS_POR_USUARIO", alta.altas_por_usuario() or "sin tope", 2, "Supermercados que puede fundar una misma cuenta.")

    g = "Lo que se guarda"
    for nombre, defecto in retencion.PLAZOS.items():
        fila(g, nombre, retencion.dias(nombre), defecto, "Días que se guarda, antes de que el mantenimiento lo borre.")
    fila(g, fotos_vencidas.INTERRUPTOR, _si_no(fotos_vencidas.borrado_prendido()), "apagado",
         "Prendida, borra las fotos de contratos terminados hace tiempo. Apagada, sólo ensaya.")

    g = "Correo y seguridad"
    fila(g, "EMAIL_PROVIDER", mailer.proveedor(), "smtp", "Por dónde salen los correos.")
    fila(g, "Correo listo para salir", "sí" if mailer.correo_configurado() else "no", None,
         "Si el proveedor de correo tiene lo que necesita (sin mostrar la clave).")
    fila(g, "EMAIL_API_KEY", _puesta("EMAIL_API_KEY"), None, "La clave del proveedor de correo.", secreto=True)
    fila(g, "OPERADOR_EMAILS", f"{len([x for x in _env('OPERADOR_EMAILS').split(',') if x.strip()])} correo(s)", None,
         "Quiénes entran a esta consola.")
    fila(g, "OPERADOR_EXIGE_MFA", _si_no(_env("OPERADOR_EXIGE_MFA") == "1"), "apagado",
         "Si la consola pide verificación en dos pasos.")
    fila(g, terminos.VARIABLE, terminos.version_vigente() or "sin términos vigentes", "sin términos vigentes",
         "La versión de los Términos del servicio que se pide aceptar.")
    fila(g, "MANTENIMIENTO_TOKEN", _puesta("MANTENIMIENTO_TOKEN"), None,
         "La clave del mantenimiento programado y del respaldo nocturno.", secreto=True)
    fila(g, "RESPALDO_PASSPHRASE", _puesta("RESPALDO_PASSPHRASE"), None, "La frase con la que se cifra el respaldo.", secreto=True)
    fila(g, "SENTRY_DSN", _puesta("SENTRY_DSN"), None, "El aviso de errores en Sentry.", secreto=True)

    g = "Capacidad"
    fila(g, "CUOTA_BASE_MB", tamano_de_base.cuota_mb(), 1024, "El disco de la base contratado, en MB (avisa desde el 70 %).")
    fila(g, "DB_CONEXIONES_CLIENTES", clientes.conexiones_maximas() or "sin tope", 30, "Conexiones a las bases de los clientes.")
    fila(g, "DB_MOTORES_MAX", clientes.motores_maximos() or "sin tope", 300, "Supermercados con su base abierta a la vez.")
    fila(g, "STATEMENT_TIMEOUT_S", _env("STATEMENT_TIMEOUT_S") or "30", 30, "Segundos que puede durar una consulta.")

    return {"donde": "Render › el servicio › Environment", "ajustes": filas}
