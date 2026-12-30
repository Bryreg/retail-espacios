"""«Datos por corregir» del Panel de ventas (etapa 5 D del rediseño; MAPA §3.7,
ronda 16, dibujos 01 a 04).

Cada caso se resuelve con lo que ya existía (cancelar el contrato, pasar lo del
plano a la base, «¿al mes o total?», liberar, el montaje desde la oficina, la
baja de siempre). Lo que faltaba es lo que el dibujo agrega y **no avisa a
nadie**, que por la decisión 1 del dueño se deshace durante 10 minutos:

* **Pasarlo a la base** de UN contrato que sólo vive en el plano (la
  importación de siempre, sólo con ese espacio) y su «Deshacer»: el contrato
  recién pasado sale de la base si nada se le colgó todavía (una foto, un
  corte, una venta…). El plano lo sigue dibujando: vuelve a ser el mismo caso.
* **Dejarla libre / Liberarla** (`PATCH /spaces/{id}/status`, la de siempre) y
  su «Deshacer»: vuelve el estado de antes, leído de la bitácora.
* **Ponerle su % / Es la cara entera** a un contrato de participación sin
  término: le pone el término que le faltaba (el % de la cara que le toca, o
  la cara entera), con la misma revisión de capacidad que un alta. Su contrato
  no cambia y al proveedor no le llega nada. Se deshace: el término sale.

**Dejarla libre** (ronda 19, decisión 2 del dueño), en «Ocupado sin contrato»:
el «Ocupado» puesto a mano que sólo vive en el JSON viejo del plano. RECABRA
vuelve a guardar ese plano tal como está y, al guardarlo, se borra la marca
(lo mismo que pasa sola en el próximo guardado: el servidor ya no acepta
``status``). **Borra, no escribe** nada comercial en el plano, y por eso **no
se deshace**: deshacer sería escribirla de nuevo (regla «Una sola verdad»).

La base **no cambia**: se escribe en tablas que ya existían.
"""
from __future__ import annotations

import re
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import Base
from app.models.models import AuditEntry, Space, SpaceLease, SpaceStatus
from app.models.participaciones import HistorialParticipacion, Participacion
from app.services import participaciones as pc
from app.services import reglas_participacion as reglas
from app.services.candado import tomar_candados
from app.services.ciclo_participaciones import anotar_historial
from app.services.partes import es_participacion, partir_codigo

MINUTOS_PARA_DESHACER = 10
CARA_ENTERA_PB = 10_000


def _error(status: int, code: str, message: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message})


def _utc(t: Optional[datetime]) -> Optional[datetime]:
    if t is None:
        return None
    return t if t.tzinfo is not None else t.replace(tzinfo=timezone.utc)


def hace_menos_de_10(t: Optional[datetime]) -> bool:
    t = _utc(t)
    return t is not None and datetime.now(timezone.utc) - t <= timedelta(minutes=MINUTOS_PARA_DESHACER)


def _ultima(db: Session, *, acciones: tuple[str, ...], entidad: Optional[str] = None,
            entidad_id: Optional[str] = None, detalle_con: Optional[str] = None) -> Optional[AuditEntry]:
    q = db.query(AuditEntry).filter(AuditEntry.accion.in_(acciones))
    if entidad is not None:
        q = q.filter(AuditEntry.entidad == entidad)
    if entidad_id is not None:
        q = q.filter(AuditEntry.entidad_id == entidad_id)
    if detalle_con is not None:
        q = q.filter(AuditEntry.detalle.like(f"%{detalle_con}%"))
    return q.order_by(AuditEntry.at.desc(), AuditEntry.id.desc()).first()


# ─── «Dejarla libre» / «Liberarla»: deshacer el cambio de estado ─────────────

_ESTADO = re.compile(r"^\s*(\w+|—)\s*→\s*(\w+)")


def deshacer_estado(db: Session, space_id: int) -> tuple[Space, str, str]:
    """Vuelve el estado de antes del último cambio a mano (``espacio.estado``)
    de ese espacio, si fue hace 10 minutos o menos y nada lo cambió después.
    Devuelve el espacio, el estado de antes y el de después (el que se quita)."""
    space = db.get(Space, space_id)
    if space is None:
        raise _error(404, "sin_espacio", "Ese espacio no existe.")
    ultima = _ultima(db, acciones=("espacio.estado", "espacio.estado_deshecho"), entidad="espacio",
                     entidad_id=space.code)
    if ultima is None or ultima.accion != "espacio.estado":
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de este espacio.")
    if not hace_menos_de_10(ultima.at):
        raise _error(409, "ya_no", "Ya no se puede deshacer: pasaron más de 10 minutos.")
    m = _ESTADO.match(ultima.detalle or "")
    if m is None or m.group(1) == "—":
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de este espacio.")
    antes, despues = m.group(1), m.group(2)
    ahora = getattr(space.status, "value", space.status) or "free"
    if ahora != despues:
        raise _error(409, "cambio", "Ese espacio ya cambió: recarga y mira cómo quedó.")
    try:
        nuevo = SpaceStatus(antes)
    except ValueError:
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de este espacio.")
    # Volver a «ocupado» o «reservado» a mano no se ofrece si entretanto se vendió.
    if nuevo != SpaceStatus.free and (space.active_lease or space.upcoming_lease):
        raise _error(409, "choca", "No se puede volver atrás: el espacio ya tiene un contrato.")
    space.status = nuevo
    db.flush()
    return space, antes, despues


# ─── «Pasarlo a la base» de un contrato y su «Deshacer» ──────────────────────

def _cuelga_algo(db: Session, lease_id: int) -> Optional[str]:
    """La primera tabla que tiene una fila de ese contrato (una foto de montaje,
    un corte, una venta, un término…), o None. Se recorre el esquema entero:
    una tabla nueva con su llave hacia el contrato queda cubierta sola."""
    for tabla in Base.metadata.sorted_tables:
        if tabla.name == "space_leases":
            continue
        for fk in tabla.foreign_keys:
            if fk.column.table.name == "space_leases" and fk.column.name == "id":
                fila = db.execute(select(fk.parent).where(fk.parent == lease_id).limit(1)).first()
                if fila is not None:
                    return tabla.name
    return None


def deshacer_importacion(db: Session, espacio: str) -> tuple[SpaceLease, str]:
    """«Deshacer» de «Pasarlo a la base»: el contrato que se pasó de ese espacio
    hace 10 minutos o menos sale de la base, si nada se le colgó todavía. El
    plano lo sigue dibujando, así que vuelve a ser «Contrato que sólo vive en el
    plano». Devuelve el contrato quitado (ya borrado de la sesión) y su espacio."""
    codigo = (espacio or "").strip().upper()
    ultima = _ultima(db, acciones=("contrato.importado", "contrato.importacion_deshecha"),
                     detalle_con=codigo)
    if ultima is None or ultima.accion != "contrato.importado" or codigo not in re.split(r"[:,]\s*", ultima.detalle or ""):
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de ese espacio.")
    if not hace_menos_de_10(ultima.at):
        raise _error(409, "ya_no", "Ya no se puede deshacer: pasaron más de 10 minutos.")
    tomar_candados(db, [codigo])
    db.expire_all()
    space = db.query(Space).filter(Space.code == codigo).first()
    leases = [l for l in (space.leases if space else []) if l.is_active]
    if len(leases) != 1:
        raise _error(409, "cambio", "Ese espacio ya cambió: recarga y mira cómo quedó.")
    lease = leases[0]
    cuelga = _cuelga_algo(db, lease.id)
    if cuelga is not None:
        raise _error(409, "cambio", "Ese contrato ya tiene algo más (un armado, un corte o un archivo): termínalo desde su ficha.")
    db.delete(lease)
    if space.status == SpaceStatus.occupied:
        space.status = SpaceStatus.free
    db.flush()
    return lease, codigo


# ─── «Ponerle su %» / «Es la cara entera» a un contrato sin término ──────────

def _sin_termino_o_error(db: Session, lease_id: int) -> tuple[SpaceLease, Space]:
    lease = db.get(SpaceLease, lease_id)
    if lease is None or lease.space is None:
        raise _error(404, "sin_contrato", "Ese contrato no existe.")
    if not es_participacion(partir_codigo(lease.space.code).parte):
        raise _error(409, "no_es_participacion", "Ese contrato no es de una participación de la cara.")
    return lease, lease.space


def ponerle_su_pct(db: Session, lease_id: int, puntos_basicos: int, actor: str) -> tuple[Participacion, SpaceLease, pc.Cara]:
    """Le pone el término que le faltaba a un contrato ``…-PC<n>``: el % de la
    cara que le toca (``CARA_ENTERA_PB``: «Es la cara entera»). La misma revisión
    de capacidad que un alta, con el candado del mueble; el contrato no cambia y
    no sale ningún correo."""
    if not (1 <= puntos_basicos <= CARA_ENTERA_PB):
        raise _error(422, "pct_invalido", "El % de la cara va de 0,01 a 100.")
    lease, space = _sin_termino_o_error(db, lease_id)
    if db.query(Participacion.id).filter(Participacion.lease_id == lease.id).first() is not None:
        raise _error(409, "ya_tiene_termino", "Ese contrato ya tiene su %: recarga y mira cómo quedó.")
    partido = partir_codigo(space.code)
    sede = (space.sede or "").strip().upper()
    cambio = {"tipo": "alta", "pb": puntos_basicos, "desde": lease.start_date, "hasta": lease.end_date}
    cara = pc.resolver_cara(db, sede, partido.cara_entera)
    pc.revisar_alta(db, cara, pc.leer(db, cara.codigo), cambio, excluir_lease=lease.id)
    pc._bajo_candado(db, cara)
    fresca = pc.resolver_cara(db, sede, partido.cara_entera)
    pc._misma_cara(cara, fresca)
    datos = pc.leer(db, fresca.codigo)
    lease = db.get(SpaceLease, lease_id)
    if db.query(Participacion.id).filter(Participacion.lease_id == lease.id).first() is not None:
        raise _error(409, "ya_tiene_termino", "Ese contrato ya tiene su %: recarga y mira cómo quedó.")
    pc.revisar_alta(db, fresca, datos, cambio, excluir_lease=lease.id)
    cara_space = pc._fila_de_cara(db, fresca, datos)
    n = partido.parte.n
    if db.query(Participacion.id).filter(Participacion.cara_space_id == cara_space.id,
                                         Participacion.numero == n).first() is not None:
        raise _error(409, "numero_usado", f"La participación {n} de esa cara ya tiene otro término: corrígelo desde la cara.")
    ahora = datetime.now(timezone.utc)
    termino = Participacion(space_id=space.id, cara_space_id=cara_space.id, numero=n, estado="contrato",
                            puntos_basicos=puntos_basicos, lease_id=lease.id, version=1,
                            creada_en=ahora, creada_por=actor, actualizada_en=ahora, actualizada_por=actor)
    db.add(termino)
    db.flush()
    # El historial nombra la participación por su espacio (no por el término):
    # así el «Deshacer» puede quitar el término sin dejar una fila colgando.
    anotar_historial(
        db, tipo="contractual", accion="participacion.termino_puesto", actor=actor, cara_space_id=cara_space.id,
        participacion_space_id=space.id,
        detalle=f"Participación {n} · {reglas.pct(puntos_basicos)} · el contrato no tenía término",
        antes=None, despues={"puntos_basicos": puntos_basicos, "codigo": space.code},
    )
    return termino, lease, fresca


def deshacer_su_pct(db: Session, lease_id: int, actor: str) -> tuple[SpaceLease, int]:
    """«Deshacer» de «Ponerle su %» / «Es la cara entera»: el término que se le
    puso hace 10 minutos o menos sale, y el contrato vuelve a contar como la
    cara entera. Sólo si el término sigue como se puso (nadie lo renovó ni lo
    cambió)."""
    lease, space = _sin_termino_o_error(db, lease_id)
    t = db.query(Participacion).filter(Participacion.lease_id == lease.id).first()
    if t is None:
        raise _error(409, "nada_que_deshacer", "Ese contrato no tiene un % que deshacer.")
    if t.creada_por is None or not hace_menos_de_10(t.creada_en) or t.version != 1:
        raise _error(409, "ya_no", "Ya no se puede deshacer: pasaron más de 10 minutos.")
    puesto = (db.query(HistorialParticipacion)
              .filter(HistorialParticipacion.participacion_space_id == space.id,
                      HistorialParticipacion.accion == "participacion.termino_puesto")
              .order_by(HistorialParticipacion.en.desc(), HistorialParticipacion.id.desc()).first())
    if puesto is None or (db.query(HistorialParticipacion.id)
                          .filter(HistorialParticipacion.participacion_id == t.id).first() is not None):
        raise _error(409, "cambio", "Ese % ya cambió: corrígelo desde la cara.")
    if db.query(Participacion.id).filter(Participacion.renueva_a == t.id).first() is not None:
        raise _error(409, "cambio", "Ese contrato ya se renovó: corrígelo desde la cara.")
    pb = t.puntos_basicos
    anotar_historial(
        db, tipo="contractual", accion="participacion.termino_deshecho", actor=actor, cara_space_id=t.cara_space_id,
        participacion_space_id=space.id,
        detalle=f"Participación {t.numero} · {reglas.pct(pb)} · deshecho: vuelve a contar como la cara entera",
        antes={"puntos_basicos": pb, "codigo": space.code}, despues=None,
    )
    db.delete(t)
    db.flush()
    return lease, pb


# ─── «Dejarla libre» (ronda 19): borrar el «Ocupado» a mano del plano ─────────


def _revision(t: Optional[datetime]) -> Optional[datetime]:
    """La revisión del plano, en UTC y al milisegundo (como la compara el guardado)."""
    t = _utc(t)
    return t.replace(microsecond=(t.microsecond // 1000) * 1000) if t is not None else None


def dejarla_libre(db: Session, espacio: str, base_updated_at: Optional[datetime]) -> dict:
    """«Dejarla libre»: vuelve a guardar el plano de la sede de ``espacio`` tal
    como está, sin la marca «Ocupado» vieja de esa cara.

    · Sólo una marca a mano (``importar_del_plano._es_residuo``: ocupada y sin
      proveedor, fechas, valor ni marca). Un contrato del plano con datos no se
      borra así: se pasa a la base.
    · Sólo esa cara: lo demás del plano —otro contrato que sólo vive ahí y
      todavía no se pasó a la base— queda como estaba. Un guardado entero lo
      borraría sin pasarlo.
    · ``base_updated_at``: la revisión del plano que tenía la pantalla. Si otra
      persona guardó en el medio, 409 ``layout_conflict`` y no se escribe nada
      (la escritura es condicional, como la de ``PUT /api/layout/{sede}``).
    · Si la marca ya no está (alguien guardó el plano y se fue sola), no hay
      nada que escribir: ``ya_estaba``.

    Sin commit. Devuelve ``{espacio, sede, ya_estaba, updated_at}``."""
    import json

    from app.models.models import LayoutSnapshot
    from app.services import importar_del_plano as imp
    from app.services.layout_lookup import CAMPOS_DE_CONTRATO

    codigo = (espacio or "").strip().upper()
    marca = None
    for sede, corto, completo, cara, proveedor, desde, hasta, mueble in imp._caras_de_los_planos(db):
        if completo == codigo:
            if not imp._es_residuo(cara, proveedor, desde, hasta):
                raise _error(409, "no_es_una_marca",
                             "Ese espacio tiene datos de un contrato en el plano: pásalo a la base o corrígelo en el plano.")
            marca = (sede, corto, mueble)
            break
    if marca is None:
        return {"espacio": codigo, "sede": None, "ya_estaba": True, "updated_at": None}
    sede, corto, mueble = marca
    snap = db.query(LayoutSnapshot).filter(LayoutSnapshot.sede == sede).first()
    if snap is None:
        return {"espacio": codigo, "sede": sede, "ya_estaba": True, "updated_at": None}
    leido = snap.updated_at
    conflicto = _error(409, "layout_conflict",
                       f"Otra persona guardó el plano de {sede} mientras lo mirabas. No se cambió nada: "
                       "recarga la página y, si la marca sigue, inténtalo en un rato.")
    if base_updated_at is not None and _revision(leido) != _revision(base_updated_at):
        raise conflicto
    try:
        fixtures = json.loads(snap.fixtures_json or "[]")
    except (ValueError, TypeError):
        fixtures = []
    hecho = False
    for f in fixtures if isinstance(fixtures, list) else []:
        if not isinstance(f, dict) or f.get("id") != mueble.get("id"):
            continue
        es_b = corto != (f.get("code") or "").strip().upper()
        lugar = f.get("faceB") if es_b else f
        if isinstance(lugar, dict):
            for campo in CAMPOS_DE_CONTRATO:
                if campo in lugar:
                    lugar.pop(campo)
                    hecho = True
            if es_b and not lugar:
                f.pop("faceB", None)
        break
    if not hecho:
        return {"espacio": codigo, "sede": sede, "ya_estaba": True, "updated_at": _iso_utc(leido)}
    ahora = datetime.now(timezone.utc)
    escritas = (db.query(LayoutSnapshot)
                .filter(LayoutSnapshot.id == snap.id, LayoutSnapshot.updated_at == leido)
                .update({LayoutSnapshot.fixtures_json: json.dumps(fixtures), LayoutSnapshot.updated_at: ahora},
                        synchronize_session=False))
    if escritas == 0:
        raise conflicto
    return {"espacio": codigo, "sede": sede, "ya_estaba": False, "updated_at": _iso_utc(ahora)}


def _iso_utc(t: Optional[datetime]) -> Optional[str]:
    t = _utc(t)
    return t.isoformat() if t is not None else None
