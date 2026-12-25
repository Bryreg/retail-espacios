"""Leer la bitácora. Sólo el administrador, y sólo de a poco.

La escritura vive en `services/bitacora.py`; acá está la puerta para mirarla.
"""
import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, Query, Request
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.models.models import AuditEntry, Space
from app.services.bitacora import ACCIONES, RETIRADAS
from app.services.bitacora_legible import Codigos, texto_legible
from app.services.layout_lookup import PlanoIndexado

router = APIRouter(prefix="/bitacora", tags=["bitacora"], dependencies=[Depends(require_admin)])

TOPE = 500


class LineaBitacora(BaseModel):
    id: int
    at: datetime
    rol: str
    ip: str
    accion: str
    # El código en español, armado al leer y no al escribir: cambiar la
    # redacción no puede reescribir lo que ya pasó.
    titulo: str
    entidad: Optional[str] = None
    entidad_id: Optional[str] = None
    detalle: Optional[str] = None
    # El detalle como lo lee una persona (`services/bitacora_legible.py`):
    # código corto, fechas cortas, sin números internos, plurales de verdad.
    # `detalle` sigue tal cual se anotó (lo leen por programa Equipo y
    # «Descargar mis datos»).
    texto: Optional[str] = None
    # Quién lo hizo (etapa 5 A, «Hecho hoy» del Panel de ventas): el nombre de
    # su cuenta, o el correo que `anotar` deja al final del detalle. `tuyo`:
    # lo hizo la cuenta de esta sesión. Sin cuenta detrás, los dos vacíos.
    quien: Optional[str] = None
    tuyo: bool = False


#: El correo que `anotar` agrega al final del detalle («… · ana@x.co»).
_CORREO_AL_FINAL = re.compile(r"(?:^|\s·\s)([^\s·@]+@[^\s·@]+\.[^\s·@]+)\s*$")


def correo_de(detalle: Optional[str]) -> Optional[str]:
    """El correo de quien lo hizo, si `anotar` lo dejó al final del detalle."""
    m = _CORREO_AL_FINAL.search(detalle or "")
    return m.group(1).lower() if m else None


def es_de_la_sede(sede: str, entidad_id: Optional[str], detalle: Optional[str]) -> bool:
    """La línea nombra un espacio de esa sede (``SEDE-PUN-03``) en lo que tocó o
    en su detalle. Lo que no nombra ningún espacio (un ingreso, los ajustes) no
    es de ninguna sede."""
    patron = re.compile(r"(?<![A-Z0-9-])" + re.escape(sede) + r"-[A-Z0-9]")
    return bool(patron.search((entidad_id or "").upper()) or patron.search((detalle or "").upper()))


def _nombres(correos: set[str]) -> dict[str, str]:
    """El nombre de la cuenta de cada correo (el registro de cuentas)."""
    if not correos:
        return {}
    from app.clientes import sesion_registro
    from app.models.identidad import Usuario

    reg = sesion_registro()
    try:
        filas = reg.query(Usuario.email, Usuario.nombre).filter(Usuario.email.in_(sorted(correos))).all()
    except Exception:
        return {}
    finally:
        reg.close()
    return {(e or "").lower(): (n or "").strip() for e, n in filas if (n or "").strip()}


def _utc(t: datetime) -> datetime:
    """La hora sale SIEMPRE con huso.

    SQLite guarda la fecha sin él, así que salía como `2026-08-30T00:41:53` a
    secas — y el navegador lee eso como hora LOCAL, no como UTC. En Colombia
    eso son cinco horas de diferencia: la bitácora mostraba "recién" para algo
    de esta madrugada y la fecha exacta quedaba corrida. Se marca acá, que es
    donde se sabe que lo guardado es UTC.
    """
    return t if t.tzinfo is not None else t.replace(tzinfo=timezone.utc)


@router.get("/", response_model=list[LineaBitacora])
def listar(
    request: Request,
    limite: int = Query(default=100, ge=1, le=TOPE),
    accion: Optional[str] = Query(default=None),
    # Etapa 5 A («Hecho hoy»): sólo lo de desde ese momento y sólo lo que nombra
    # un espacio de esa sede. Sólo leen; sin ellos, lo de siempre.
    desde: Optional[datetime] = Query(default=None),
    sede: Optional[str] = Query(default=None, max_length=120),
    # Etapa 5 B (la pestaña «Historial» de la ficha del contrato): sólo lo que
    # tocó esas cosas («contrato» con sus ids, «venta», «espacio» con sus
    # códigos). Sólo leen.
    entidad: Optional[str] = Query(default=None, max_length=40),
    ids: Optional[str] = Query(default=None, max_length=4000),
    db: Session = Depends(get_db),
):
    q = db.query(AuditEntry)
    if accion:
        q = q.filter(AuditEntry.accion == accion)
    if entidad:
        q = q.filter(AuditEntry.entidad == entidad)
        if ids is not None:
            q = q.filter(AuditEntry.entidad_id.in_([x.strip() for x in ids.split(",") if x.strip()][:200]))
    if desde is not None:
        # En UTC: SQLite guarda la hora sin huso (y compara como texto); Postgres, con él.
        utc = desde.replace(tzinfo=timezone.utc) if desde.tzinfo is None else desde.astimezone(timezone.utc)
        q = q.filter(AuditEntry.at >= (utc.replace(tzinfo=None) if db.get_bind().dialect.name == "sqlite" else utc))
    q = q.order_by(AuditEntry.at.desc(), AuditEntry.id.desc())
    clave = (sede or "").strip().upper()
    if clave:
        filas = [f for f in q.limit(TOPE * 4).all() if es_de_la_sede(clave, f.entidad_id, f.detalle)][:limite]
    else:
        filas = q.limit(limite).all()
    # Las sedes: las de los planos y las de los espacios (una sede sin plano
    # todavía, o un código de antes de que se dibujara).
    codigos = (Codigos(PlanoIndexado(db), [s for (s,) in db.query(Space.sede).distinct() if s])
               if any(f.detalle for f in filas) else None)
    correos = {c for c in (correo_de(f.detalle) for f in filas) if c}
    nombres = _nombres(correos)
    mio = (getattr(getattr(request, "state", None), "actor_email", None) or "").strip().lower() or None
    salida = []
    for f in filas:
        correo = correo_de(f.detalle)
        # Con la clave compartida de antes no hay correo ni en la sesión ni en
        # la línea: es «administración», que es quien mira (sólo administración
        # lee la bitácora). Con cuentas, el correo decide.
        salida.append(LineaBitacora(
            id=f.id, at=_utc(f.at), rol=f.rol, ip=f.ip, accion=f.accion,
            titulo=ACCIONES.get(f.accion, f.accion),
            entidad=f.entidad, entidad_id=f.entidad_id, detalle=f.detalle,
            texto=texto_legible(f.detalle, codigos),
            quien=(nombres.get(correo) or correo) if correo else None,
            tuyo=bool(correo and mio and correo == mio) or (not correo and not mio and f.rol in ("admin", "owner")),
        ))
    return salida


@router.get("/acciones", response_model=dict[str, str])
def acciones():
    """El diccionario de códigos, para que el filtro de la pantalla no lo repita.
    Sin las retiradas: filtrar por algo que ya no puede pasar no sirve."""
    return {codigo: titulo for codigo, titulo in ACCIONES.items() if codigo not in RETIRADAS}
