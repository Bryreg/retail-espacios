"""«A quién ofrecerle espacio» (ronda 17, MAPA §19.3): las ventas de cada
proveedor en la sede, según el ERP, antes y desde que tiene su espacio. Sólo
lee (``services/ofrecer.py``); es plata: sólo administración.

· ``GET /api/a-quien-ofrecer/ventas?sede=``: ``erp_conectado`` y, con el ERP,
  un renglón por proveedor con contrato que corre en la sede.
"""
from fastapi import APIRouter, Depends, Query, Request
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import cliente_del_pedido
from app.database import get_db
from app.services import ofrecer as servicio
from app.services import panel_de_planogramas

router = APIRouter(prefix="/a-quien-ofrecer", tags=["a quién ofrecerle espacio"])


def _con_siesa(slug: str) -> bool:
    from app.services import siesa

    try:
        return siesa.conectado(slug)
    except Exception:
        return False


@router.get("/ventas")
def ventas(request: Request, sede: str = Query(..., min_length=1, max_length=120),
           _rol: str = Depends(require_admin), db: Session = Depends(get_db)):
    slug = cliente_del_pedido(request).slug
    if not panel_de_planogramas.erp_conectado(slug):
        return {"sede": sede.strip().upper(), "erp_conectado": False, "proveedores": []}
    return {"sede": sede.strip().upper(), "erp_conectado": True,
            "minimo_para_rendir_pct": round(servicio.SUBE_PARA_RENDIR * 100),
            "proveedores": servicio.ventas_por_proveedor(db, sede, _con_siesa(slug))}
