"""Los avisos de quien monta (ronda 17, MAPA §19.2): mandarlos, leerlos y
resolverlos. La tabla, en ``models/avisos.py``.

Reglas:

· **Solo en el panel.** Un aviso no manda correo: lo ve quien administra en la
  pastilla «N avisos de quien monta» del Panel de ventas («Un proveedor quiere
  un espacio», «Algo pasa en un espacio libre») o en «Datos por corregir» («El
  plano no coincide con la tienda»).
· **Por cliente y por sede.** La tabla vive en la base del supermercado (la
  sesión normal ``get_db``): lo de un cliente no existe en la de otro. Cada
  lectura pide su sede.
· **Quien monta nunca ve plata.** Lo que lee de sus avisos (``de_quien_monta``)
  no trae tarifas, contratos ni el nombre de otro proveedor: sólo lo que él
  escribió y qué hizo quien administra.
· **Lo que no avisa se deshace.** «Descartar» y «Sacarla de venta» no le
  escriben a nadie: se deshacen durante 10 minutos (regla de la ronda 16).
· **Se cierra solo** al vender, registrar el contrato o apartar ese espacio
  después del aviso (un contrato o una reserva con un id mayor que los que
  había al llegar).
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.models.avisos import (
    QUE_PASA_EN_EL_ESPACIO, QUE_PASA_EN_EL_PLANO, TIPOS_DE_AVISO, AvisoDeQuienMonta,
)
from app.models.models import Space, SpaceLease, SpaceStatus
from app.models.vender import ReservaDeEspacio
from app.services.corregir import hace_menos_de_10
from app.services.participaciones import _error

#: Cuántos días de avisos ve quien monta en «Tus avisos».
DIAS_DE_TUS_AVISOS = 30
TOPE_DE_NOTA = 500
TOPE_DE_PROVEEDOR = 120

TITULO_DEL_TIPO = {"quiere": "Un proveedor quiere un espacio", "puesto": "Algo pasa en un espacio libre",
                   "plano": "El plano no coincide con la tienda"}
TITULO_DEL_QUE = {
    "producto": "Tiene producto de un proveedor", "danado": "Está dañado o no se puede usar",
    "tienda": "Lo está usando la tienda",
    "falta": "Hay un mueble que el plano no tiene", "sobra": "Un mueble del plano ya no está",
    "lugar": "Un mueble está en otro lugar", "codigo": "El código pegado no es el del plano",
}


def _sede(sede: Optional[str]) -> str:
    s = (sede or "").strip().upper()
    if not s:
        raise _error(422, "sin_sede", "Falta la sede.")
    return s


def _codigo(espacio: Optional[str], sede: str) -> str:
    c = (espacio or "").strip().upper()
    if not c:
        raise _error(422, "sin_espacio", "Elige el espacio.")
    if not c.startswith(f"{sede}-"):
        c = f"{sede}-{c}"
    if len(c) > 120:
        raise _error(422, "espacio_largo", "Ese código es muy largo.")
    return c


def _texto(valor: Optional[str], tope: int) -> Optional[str]:
    t = (valor or "").strip()
    return t[:tope] if t else None


def mandar(db: Session, *, sede: str, tipo: str, espacio: str, que: Optional[str], proveedor: Optional[str],
           nota: Optional[str], foto: Optional[bytes], foto_tipo: Optional[str],
           autor_id: Optional[int], autor: Optional[str]) -> AvisoDeQuienMonta:
    """Guarda el aviso. No hace commit."""
    s = _sede(sede)
    if tipo not in TIPOS_DE_AVISO:
        raise _error(422, "tipo", "Elige qué quieres avisar.")
    if tipo == "puesto" and que not in QUE_PASA_EN_EL_ESPACIO:
        raise _error(422, "que", "Elige qué pasa.")
    if tipo == "plano" and que not in QUE_PASA_EN_EL_PLANO:
        raise _error(422, "que", "Elige qué pasa.")
    if tipo == "quiere":
        que = None
        if not _texto(proveedor, TOPE_DE_PROVEEDOR):
            raise _error(422, "sin_proveedor", "Escribe quién lo quiere.")
    aviso = AvisoDeQuienMonta(
        sede=s, tipo=tipo, que=que, espacio=_codigo(espacio, s),
        proveedor=_texto(proveedor, TOPE_DE_PROVEEDOR) if tipo != "plano" else None,
        nota=_texto(nota, TOPE_DE_NOTA), foto=foto or None, foto_tipo=foto_tipo if foto else None,
        autor_id=autor_id, autor=_texto(autor, 200), estado="por_ver",
        ultimo_contrato=db.query(func.max(SpaceLease.id)).scalar() or 0,
        ultima_reserva=db.query(func.max(ReservaDeEspacio.id)).scalar() or 0,
    )
    db.add(aviso)
    db.flush()
    return aviso


def _espacios_del_codigo(db: Session, codigo: str) -> list[Space]:
    """El espacio y sus partes (``…-PU2``, ``…-PC3``)."""
    return db.query(Space).filter(or_(Space.code == codigo, Space.code.like(f"{codigo}-%"))).all()


def _cerrado_por(db: Session, a: AvisoDeQuienMonta, espacios: Optional[list[Space]] = None) -> Optional[str]:
    """«vendido» / «apartado» si después del aviso nació un contrato o una
    reserva viva en ese espacio; None si no."""
    if a.tipo == "plano":
        return None
    ids = [e.id for e in (espacios if espacios is not None else _espacios_del_codigo(db, a.espacio))]
    if not ids:
        return None
    contrato = (db.query(SpaceLease.id)
                .filter(SpaceLease.space_id.in_(ids), SpaceLease.id > (a.ultimo_contrato or 0),
                        SpaceLease.is_active.is_(True)).first())
    if contrato is not None:
        return "vendido"
    reserva = (db.query(ReservaDeEspacio.id)
               .filter(ReservaDeEspacio.space_id.in_(ids), ReservaDeEspacio.id > (a.ultima_reserva or 0),
                       ReservaDeEspacio.estado == "viva").first())
    return "apartado" if reserva is not None else None


def _cuando(t: Optional[datetime]) -> Optional[str]:
    if t is None:
        return None
    return (t if t.tzinfo else t.replace(tzinfo=timezone.utc)).isoformat()


def _publico(a: AvisoDeQuienMonta, *, cerrado: Optional[str]) -> dict:
    """Lo que ve quien administra de un aviso (sin la foto: va por su ruta)."""
    return {
        "id": a.id, "sede": a.sede, "tipo": a.tipo, "que": a.que, "espacio": a.espacio,
        "proveedor": a.proveedor, "nota": a.nota, "con_foto": a.foto is not None,
        "autor": a.autor, "creado_en": _cuando(a.creado_en), "estado": a.estado, "cerrado": cerrado,
        "resuelto_en": _cuando(a.resuelto_en),
    }


def por_ver(db: Session, sede: str) -> dict:
    """Los avisos que esperan a quien administra en esa sede: los de la pastilla
    (quiere / puesto) y los de «Datos por corregir» (plano). Lo ya vendido,
    registrado o apartado después del aviso no sale (se cerró solo)."""
    s = _sede(sede)
    filas = (db.query(AvisoDeQuienMonta)
             .filter(AvisoDeQuienMonta.sede == s, AvisoDeQuienMonta.estado == "por_ver")
             .order_by(AvisoDeQuienMonta.creado_en, AvisoDeQuienMonta.id).all())
    panel, plano = [], []
    for a in filas:
        if _cerrado_por(db, a) is not None:
            continue
        (plano if a.tipo == "plano" else panel).append(_publico(a, cerrado=None))
    return {"sede": s, "avisos": panel, "plano": plano}


#: Lo que lee quien monta de cada aviso suyo. Sin plata, sin otro proveedor.
QUE_HIZO = {
    "por_ver": "Por ver", "descartado": "Lo vio quien administra", "fuera": "La sacaron de venta",
    "apartado": "Se la apartaron al proveedor", "vendido": "Se vendió: te llegará el armado",
    "contrato": "Se registró su contrato: te llegará el armado",
}


def de_quien_monta(db: Session, sede: str, autor_id: Optional[int]) -> dict:
    """«Tus avisos»: los de los últimos 30 días de esa cuenta en esa sede (con
    la clave compartida, los que se mandaron sin cuenta), con qué hizo quien
    administra. Nunca precios ni contratos."""
    s = _sede(sede)
    desde = datetime.now(timezone.utc) - timedelta(days=DIAS_DE_TUS_AVISOS)
    q = db.query(AvisoDeQuienMonta).filter(AvisoDeQuienMonta.sede == s, AvisoDeQuienMonta.creado_en >= desde)
    q = q.filter(AvisoDeQuienMonta.autor_id == autor_id) if autor_id is not None else q.filter(AvisoDeQuienMonta.autor_id.is_(None))
    out = []
    for a in q.order_by(AvisoDeQuienMonta.creado_en.desc(), AvisoDeQuienMonta.id.desc()).all():
        cerrado = _cerrado_por(db, a) if a.estado == "por_ver" else None
        estado = a.estado
        if cerrado == "vendido":
            estado = "contrato" if a.tipo == "puesto" else "vendido"
        elif cerrado == "apartado":
            estado = "apartado"
        out.append({
            "id": a.id, "tipo": a.tipo, "que": a.que, "espacio": a.espacio, "proveedor": a.proveedor,
            "creado_en": _cuando(a.creado_en), "estado": estado, "que_hizo": QUE_HIZO[estado],
        })
    return {"sede": s, "avisos": out}


def leer(db: Session, aviso_id: int, sede: Optional[str] = None) -> AvisoDeQuienMonta:
    a = db.get(AvisoDeQuienMonta, aviso_id)
    if a is None or (sede and a.sede != _sede(sede)):
        raise _error(404, "sin_aviso", "Ese aviso ya no está.")
    return a


def _espacio_para_sacar(db: Session, a: AvisoDeQuienMonta) -> Space:
    """La fila del espacio (la crea libre si no existía, como la foto del
    montaje): «Sacarla de venta» es su estado «Mantenimiento»."""
    space = db.query(Space).filter(Space.code == a.espacio).first()
    if space is None:
        corto = a.espacio[len(a.sede) + 1:] if a.espacio.startswith(f"{a.sede}-") else a.espacio
        space = Space(code=a.espacio, svg_id=f"fix-{a.espacio}", name=corto, zone="aviso",
                      sede=a.sede, area_m2=0.0, status=SpaceStatus.free)
        db.add(space)
        db.flush()
    return space


def resolver(db: Session, aviso_id: int, accion: str, quien: str) -> tuple[AvisoDeQuienMonta, Optional[Space], str]:
    """«Descartar» o «Sacarla de venta». Devuelve el aviso, el espacio (al sacarlo
    de venta) y el estado que tenía el espacio. No hace commit."""
    a = leer(db, aviso_id)
    if a.estado != "por_ver" or _cerrado_por(db, a) is not None:
        raise _error(409, "ya_resuelto", "Ese aviso ya se resolvió: recarga y mira cómo quedó.")
    if accion not in ("descartar", "sacar_de_venta"):
        raise _error(422, "accion", "Esa acción no existe.")
    space, antes = None, ""
    if accion == "sacar_de_venta":
        if a.tipo != "puesto":
            raise _error(409, "no_se_saca", "Sólo un espacio libre que está dañado o que usa la tienda se saca de venta.")
        space = _espacio_para_sacar(db, a)
        if space.active_lease or space.upcoming_lease:
            raise _error(409, "vendido", "Ese espacio ya tiene un contrato: no se saca de venta.")
        antes = getattr(space.status, "value", space.status) or "free"
        if antes == SpaceStatus.maintenance.value:
            raise _error(409, "ya_fuera", "Ese espacio ya está fuera de venta.")
        space.status = SpaceStatus.maintenance
    a.antes = a.estado
    a.estado = "fuera" if accion == "sacar_de_venta" else "descartado"
    a.resuelto_en = datetime.now(timezone.utc)
    a.resuelto_por = quien
    db.flush()
    return a, space, antes


def deshacer(db: Session, aviso_id: int) -> tuple[AvisoDeQuienMonta, Optional[Space]]:
    """El «Deshacer» de «Descartar» y de «Sacarla de venta» (10 minutos): el
    aviso vuelve a «Por ver» y, si se sacó de venta, el espacio vuelve a estar
    libre. No hace commit."""
    a = leer(db, aviso_id)
    if a.estado not in ("descartado", "fuera"):
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de ese aviso.")
    if not hace_menos_de_10(a.resuelto_en):
        raise _error(409, "ya_no", "Ya no se puede deshacer: pasaron más de 10 minutos.")
    space = None
    if a.estado == "fuera":
        space = db.query(Space).filter(Space.code == a.espacio).first()
        if space is not None:
            if getattr(space.status, "value", space.status) != SpaceStatus.maintenance.value:
                raise _error(409, "cambio", "Ese espacio ya cambió: recarga y mira cómo quedó.")
            space.status = SpaceStatus.free
    a.estado = a.antes or "por_ver"
    a.antes = None
    a.resuelto_en = None
    a.resuelto_por = None
    db.flush()
    return a, space
