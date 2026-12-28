"""«Datos por corregir» del Panel de ventas (etapa 5 D; ``services/corregir.py``).

Todo de administración y con su línea en la bitácora. Lo que toca contratos o
términos lleva la compuerta del plan. Nada manda correos: por eso se deshace
durante 10 minutos (decisión 1 del dueño, ronda 16).

· ``POST /api/corregir/plano/{espacio}`` — «Pasarlo a la base» de UN contrato
  que sólo vive en el plano (la importación de siempre, sólo ése).
· ``POST /api/corregir/plano/{espacio}/deshacer`` — su «Deshacer».
· ``POST /api/corregir/estado/{space_id}/deshacer`` — el «Deshacer» de
  «Dejarla libre» y «Liberarla» (que son ``PATCH /spaces/{id}/status``).
· ``POST /api/corregir/sin-termino/{lease_id}`` — «Ponerle su %» o «Es la cara
  entera» de un contrato de participación sin término.
· ``POST /api/corregir/sin-termino/{lease_id}/deshacer`` — su «Deshacer».
"""
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.database import get_db
from app.plan import exige_plan_pago, exige_plan_para_dar_de_baja
from app.services import corregir as servicio
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de
from app.services.importar_del_plano import aplicar as aplicar_importacion
from app.services.reglas_participacion import pct

router = APIRouter(prefix="/corregir", tags=["corregir"])


def _codigo(espacio: str) -> str:
    return (espacio or "").strip().upper()


@router.post("/plano/{espacio}", dependencies=[Depends(exige_plan_pago)])
def pasar_a_la_base(espacio: str, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Pasarlo a la base»: el contrato que el plano dibuja en ese espacio y la
    base no tiene. Lo demás que sólo vive en el plano queda como estaba."""
    codigo = _codigo(espacio)
    plan = aplicar_importacion(db, solo=codigo)
    if not plan.importables:
        raise HTTPException(status_code=409, detail={"code": "nada_que_pasar",
                                                     "message": "Ese contrato ya no está para pasar: recarga y mira cómo quedó."})
    anotar(db, request, rol, accion="contrato.importado", entidad="espacio", entidad_id=codigo,
           detalle=f"1 contrato importado del JSON del layout: {codigo}")
    db.commit()
    x = plan.importables[0]
    return {"espacio": x.espacio, "proveedor": x.proveedor, "desde": x.desde, "hasta": x.hasta}


@router.post("/plano/{espacio}/deshacer", dependencies=[Depends(exige_plan_para_dar_de_baja)])
def deshacer_pasar(espacio: str, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Deshacer» de «Pasarlo a la base»: 10 minutos, si nada se le colgó."""
    try:
        lease, codigo = servicio.deshacer_importacion(db, espacio)
        anotar(db, request, rol, "contrato.importacion_deshecha", entidad="espacio", entidad_id=codigo,
               detalle=f"{codigo} · {lease.start_date.isoformat()}→{lease.end_date.isoformat()}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"espacio": codigo, "deshecho": True}


@router.post("/estado/{space_id}/deshacer")
def deshacer_estado(space_id: int, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Deshacer» de «Dejarla libre» y «Liberarla»: el estado de antes."""
    try:
        space, antes, despues = servicio.deshacer_estado(db, space_id)
        anotar(db, request, rol, "espacio.estado_deshecho", entidad="espacio", entidad_id=space.code,
               detalle=f"{despues} → {antes}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"espacio": space.code, "estado": antes}


class SuPct(BaseModel):
    #: 1..10000 (centésimas de %): 3000 es el 30 %, 10000 la cara entera.
    puntos_basicos: int = Field(..., ge=1, le=10_000)


@router.post("/sin-termino/{lease_id}", dependencies=[Depends(exige_plan_pago)])
def ponerle_su_pct(lease_id: int, cuerpo: SuPct, request: Request, rol: str = Depends(require_admin),
                   db: Session = Depends(get_db)):
    """«Ponerle su %» o «Es la cara entera» (10000): el término que le faltaba.
    El contrato no cambia y al proveedor no le llega ningún correo."""
    try:
        t, lease, cara = servicio.ponerle_su_pct(db, lease_id, cuerpo.puntos_basicos, actor_de(request, rol))
        anotar(db, request, rol, "participacion.termino_puesto", entidad="contrato", entidad_id=lease.id,
               detalle=f"{lease.space.code} · {pct(t.puntos_basicos)}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"lease_id": lease.id, "espacio": lease.space.code, "puntos_basicos": t.puntos_basicos}


@router.post("/sin-termino/{lease_id}/deshacer", dependencies=[Depends(exige_plan_pago)])
def deshacer_su_pct(lease_id: int, request: Request, rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    """«Deshacer» de «Ponerle su %» / «Es la cara entera»: vuelve a contar como la cara entera."""
    try:
        lease, pb = servicio.deshacer_su_pct(db, lease_id, actor_de(request, rol))
        anotar(db, request, rol, "participacion.termino_deshecho", entidad="contrato", entidad_id=lease.id,
               detalle=f"{lease.space.code} · {pct(pb)}")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return {"lease_id": lease.id, "deshecho": True}
