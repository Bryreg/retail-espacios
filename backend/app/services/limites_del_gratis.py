"""Los topes del plan gratis, contra el abuso (2026-11-23).

El alta es self-service y el plan gratis no cuesta nada: sin topes, una cuenta
gratis puede llenar la base de planos y archivos o usar el correo de RECABRA
para escribirle a cualquiera (las invitaciones y la guía de montaje van a la
dirección que se teclee). Estos topes valen SÓLO en plan gratis: Galerías, los
clientes de antes y todo el que tiene el plan activo no pasan por ninguno.

Cada uno se cambia por variable de entorno; ``0`` lo apaga.

| Variable | Por defecto | Qué cuenta |
|---|---|---|
| ``GRATIS_MAX_SEDES`` | 3 | Sedes con plano, sin contar la de ejemplo |
| ``GRATIS_MAX_MUEBLES_POR_SEDE`` | 400 | Muebles en el plano de una sede |
| ``GRATIS_MAX_PERSONAS`` | 10 | Personas del equipo más invitaciones pendientes |
| ``GRATIS_MAX_CORREOS_POR_DIA`` | 20 | Correos que la cuenta hace salir en un día (invitaciones, guías, prueba) |
| ``GRATIS_MAX_ARCHIVOS_MB`` | 100 | Lo que pesan sus archivos guardados |

Ninguno borra ni recorta nada de lo que ya hay: quien baja de pago a gratis con
más que el tope sigue viendo y guardando lo suyo; lo que no puede es sumar.
Contestan 409 con un texto que dice el tope y cómo seguir.

Lo que ya topaba de antes y sigue igual para todos: 2 supermercados fundados por
cuenta y ``ALTAS_POR_DIA`` de la plataforma (``routers/alta.py``), 10 MB por
archivo (5 en el catálogo), 2 MiB por plano y 300 filas por planilla.
"""
import json
import os

from fastapi import Depends, HTTPException
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.auth import get_config, set_config
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.fechas import hoy
from app.plan import es_gratis

POR_DEFECTO = {
    "GRATIS_MAX_SEDES": 3,
    "GRATIS_MAX_MUEBLES_POR_SEDE": 400,
    "GRATIS_MAX_PERSONAS": 10,
    "GRATIS_MAX_CORREOS_POR_DIA": 20,
    "GRATIS_MAX_ARCHIVOS_MB": 100,
}

COMO_SEGUIR = "Para seguir, activa el plan: lo pide el dueño desde Ajustes › Cuenta."
CLAVE_DE_CORREOS = "gratis_correos_del_dia"

#: Las tablas que guardan archivos en la base, con su columna de tamaño.
TABLAS_CON_ARCHIVOS = ("space_files", "lease_files", "supplier_assets", "fotos_de_guia")


def tope(nombre: str) -> int:
    """El tope vigente (``0`` = sin tope). Un valor que no es un entero ≥ 0 se
    ignora y vale el de fábrica: un tope mal escrito no se vuelve «sin tope»."""
    crudo = (os.getenv(nombre) or "").strip()
    if crudo.isdigit():
        return int(crudo)
    return POR_DEFECTO[nombre]


def topes() -> dict[str, int]:
    return {nombre: tope(nombre) for nombre in POR_DEFECTO}


def _rechazo(texto: str) -> HTTPException:
    return HTTPException(status_code=409, detail=f"{texto} {COMO_SEGUIR}")


# ─── El plano: sedes y muebles ────────────────────────────────────────────────

def revisar_plano(db: Session, cliente: Cliente, sede: str, muebles: int, antes: int | None) -> None:
    """Antes de guardar un plano. ``antes``: cuántos muebles tenía (``None`` si
    la sede es nueva). No frena un plano que no crece."""
    if not es_gratis(cliente.slug):
        return
    from app.models.models import LayoutSnapshot
    from app.services import sede_de_ejemplo

    maximo = tope("GRATIS_MAX_MUEBLES_POR_SEDE")
    if maximo and muebles > maximo and muebles > (antes or 0):
        raise _rechazo(f"El plan gratis llega hasta {maximo} muebles por sede.")
    maximo = tope("GRATIS_MAX_SEDES")
    if maximo and antes is None and muebles > 0:
        ejemplo = sede_de_ejemplo.nombre(db)
        propias = [s for (s,) in db.query(LayoutSnapshot.sede).all()
                   if (s or "").strip().upper() not in (ejemplo, (sede or "").strip().upper())]
        if len(propias) >= maximo:
            raise _rechazo(f"El plan gratis llega hasta {maximo} sedes (sin contar la de ejemplo).")


# ─── El equipo ────────────────────────────────────────────────────────────────

def revisar_personas(reg, cliente: Cliente, ahora) -> None:
    """Antes de invitar: el equipo más las invitaciones que siguen vivas."""
    if not es_gratis(cliente.slug):
        return
    maximo = tope("GRATIS_MAX_PERSONAS")
    if not maximo:
        return
    from app.models.identidad import Invitacion, Membresia

    miembros = reg.query(Membresia).filter(Membresia.cliente_slug == cliente.slug, Membresia.activo.is_(True)).count()
    pendientes = (
        reg.query(Invitacion)
        .filter(Invitacion.cliente_slug == cliente.slug, Invitacion.usada_en.is_(None),
                Invitacion.anulada_en.is_(None), Invitacion.expira_en > ahora)
        .count()
    )
    if miembros + pendientes >= maximo:
        raise _rechazo(f"El plan gratis llega hasta {maximo} personas en el equipo, contando las invitaciones pendientes.")


# ─── Los correos que una cuenta gratis hace salir ─────────────────────────────

def anotar_correos(db: Session, cliente: Cliente, cuantos: int) -> None:
    """Antes de mandar ``cuantos`` correos por un pedido de la pantalla (una
    invitación, la guía de montaje, el correo de prueba): los suma a la cuenta
    del día (el de Colombia) y rechaza si se pasa. No hace commit: viaja con la
    transacción de quien llama. Lo que manda el sistema solo no pasa por acá."""
    if cuantos <= 0 or not es_gratis(cliente.slug):
        return
    maximo = tope("GRATIS_MAX_CORREOS_POR_DIA")
    if not maximo:
        return
    dia = hoy().isoformat()
    try:
        cuenta = json.loads(get_config(db, CLAVE_DE_CORREOS) or "{}")
    except (ValueError, TypeError):
        cuenta = {}
    llevan = int(cuenta.get("n") or 0) if isinstance(cuenta, dict) and cuenta.get("dia") == dia else 0
    if llevan + cuantos > maximo:
        raise _rechazo(f"El plan gratis manda hasta {maximo} correos por día y hoy ya salieron {llevan}.")
    set_config(db, CLAVE_DE_CORREOS, json.dumps({"dia": dia, "n": llevan + cuantos}))


# ─── Los archivos ─────────────────────────────────────────────────────────────

def bytes_guardados(db: Session) -> int:
    from app.database import Base

    total = 0
    for nombre in TABLAS_CON_ARCHIVOS:
        tabla = Base.metadata.tables[nombre]
        total += int(db.query(func.coalesce(func.sum(tabla.c.size), 0)).scalar() or 0)
    return total


def cupo_de_archivos(
    cliente: Cliente = Depends(cliente_del_pedido),
    db: Session = Depends(get_db),
) -> None:
    """Dependencia de toda ruta que SUBE un archivo: en plan gratis, con el
    cupo ya lleno, no entra otro. (Cada archivo ya tiene su tope propio.)"""
    if not es_gratis(cliente.slug):
        return
    maximo = tope("GRATIS_MAX_ARCHIVOS_MB")
    if maximo and bytes_guardados(db) >= maximo * 1024 * 1024:
        raise _rechazo(f"El plan gratis guarda hasta {maximo} MB de archivos y ya están ocupados.")
