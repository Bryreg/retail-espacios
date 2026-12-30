"""Los avisos de quien monta (ronda 17, MAPA §19.2). La lógica, en
``services/avisos_de_quien_monta.py``; la tabla, en ``models/avisos.py``.

· ``POST /api/avisos-de-quien-monta``: quien monta (o quien administra) manda
  un aviso, con la foto si la hay. No manda correo: queda en el panel.
· ``GET  /api/avisos-de-quien-monta/mios?sede=``: «Tus avisos» de quien monta
  (30 días), con qué hizo quien administra. Sin plata.
· ``GET  /api/avisos-de-quien-monta?sede=``: los que esperan a quien
  administra (la pastilla y «Datos por corregir»). Administración.
· ``GET  /api/avisos-de-quien-monta/{id}/foto``: la foto. Administración.
· ``POST /api/avisos-de-quien-monta/{id}/resolver``: «Descartar» o «Sacarla de
  venta». Administración; no avisa a nadie.
· ``POST /api/avisos-de-quien-monta/{id}/deshacer``: su «Deshacer» (10
  minutos). Administración.

Cada escritura de administración anota en la bitácora con el código completo
del espacio en ``entidad_id`` (así la lee «Hecho hoy» de la sede).
"""
from pathlib import Path
from typing import Literal, Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, ConfigDict
from sqlalchemy.orm import Session

from app.auth import require_admin, require_auth, sub_y_email_de_la_sesion
from app.database import get_db
from app.routers.mounts import MAX_PHOTO, PHOTO_TYPES, _quien_es
from app.services import avisos_de_quien_monta as servicio
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de
from app.services.limites_del_gratis import cupo_de_archivos
from app.services.subidas import leer_con_tope

router = APIRouter(prefix="/avisos-de-quien-monta", tags=["avisos de quien monta"])


async def _foto(foto: Optional[UploadFile]) -> tuple[Optional[bytes], Optional[str]]:
    if foto is None or not foto.filename:
        return None, None
    ext = Path(foto.filename).suffix.lower()
    declarado = (foto.content_type or "").lower().split(";")[0].strip()
    if ext in PHOTO_TYPES:
        tipo = PHOTO_TYPES[ext]
    elif declarado in set(PHOTO_TYPES.values()):
        tipo = declarado
    else:
        raise HTTPException(status_code=422, detail="El archivo tiene que ser una imagen (JPG, PNG, WEBP o HEIC)")
    return await leer_con_tope(foto, MAX_PHOTO, "La foto supera el límite de 10 MB"), tipo


@router.post("", status_code=201, dependencies=[Depends(cupo_de_archivos)])
async def mandar(
    request: Request,
    sede: str = Form(..., max_length=120),
    tipo: str = Form(..., max_length=20),
    espacio: str = Form(..., max_length=160),
    que: Optional[str] = Form(None, max_length=20),
    proveedor: Optional[str] = Form(None, max_length=400),
    nota: Optional[str] = Form(None, max_length=4000),
    foto: Optional[UploadFile] = File(None),
    rol: str = Depends(require_auth),
    identidad: tuple = Depends(sub_y_email_de_la_sesion),
    db: Session = Depends(get_db),
):
    """Quien monta avisa. Abierto a quien monta: es lo que vio en la tienda."""
    datos, tipo_foto = await _foto(foto)
    try:
        a = servicio.mandar(db, sede=sede, tipo=tipo, espacio=espacio, que=que, proveedor=proveedor, nota=nota,
                            foto=datos, foto_tipo=tipo_foto, autor_id=identidad[0],
                            autor=_quien_es(identidad) or getattr(request.state, "actor_email", None))
        # Sin el código en el detalle: no es algo que hizo la administración
        # («Hecho hoy» lee lo que nombra un espacio de la sede).
        anotar(db, request, rol, "aviso_de_quien_monta.enviado", entidad="aviso_de_quien_monta",
               entidad_id=str(a.id), detalle=servicio.TITULO_DEL_TIPO[a.tipo])
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"id": a.id, "tipo": a.tipo, "estado": a.estado}


@router.get("/mios")
def mios(sede: str = Query(..., max_length=120), _rol: str = Depends(require_auth),
         identidad: tuple = Depends(sub_y_email_de_la_sesion), db: Session = Depends(get_db)):
    return servicio.de_quien_monta(db, sede, identidad[0])


@router.get("")
def por_ver(sede: str = Query(..., max_length=120), _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    return servicio.por_ver(db, sede)


@router.get("/{aviso_id}/foto")
def foto(aviso_id: int, _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    a = servicio.leer(db, aviso_id)
    if a.foto is None:
        raise HTTPException(status_code=404, detail="Ese aviso no trae foto.")
    return Response(content=a.foto, media_type=a.foto_tipo or "application/octet-stream",
                    headers={"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"})


class ResolverIn(BaseModel):
    model_config = ConfigDict(extra="forbid")
    accion: Literal["descartar", "sacar_de_venta"]


@router.post("/{aviso_id}/resolver")
def resolver(aviso_id: int, cuerpo: ResolverIn, request: Request, rol: str = Depends(require_admin),
             db: Session = Depends(get_db)):
    """«Descartar» o «Sacarla de venta»: no le avisan a nadie; se deshacen."""
    try:
        a, space, antes = servicio.resolver(db, aviso_id, cuerpo.accion, actor_de(request, rol))
        # Una sola línea, la del aviso (su «Deshacer» devuelve también el
        # estado del espacio): «free → maintenance» va en el detalle.
        sacado = space is not None
        anotar(db, request, rol, "aviso_de_quien_monta.sacado_de_venta" if sacado else "aviso_de_quien_monta.descartado",
               entidad="aviso_de_quien_monta", entidad_id=a.espacio,
               detalle=f"{a.espacio} · aviso {a.id} · {servicio.TITULO_DEL_TIPO[a.tipo]} · {a.autor or 'quien monta'}"
                       + (f" · {antes} → maintenance" if sacado else ""))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"id": a.id, "estado": a.estado, "espacio": a.espacio}


@router.post("/{aviso_id}/deshacer")
def deshacer(aviso_id: int, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    try:
        a, space = servicio.deshacer(db, aviso_id)
        anotar(db, request, rol, "aviso_de_quien_monta.deshecho", entidad="aviso_de_quien_monta", entidad_id=a.espacio,
               detalle=f"{a.espacio} · aviso {a.id} · {servicio.TITULO_DEL_TIPO[a.tipo]} · {a.autor or 'quien monta'}"
                       + (" · maintenance → free" if space is not None else ""))
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"id": a.id, "estado": a.estado}
