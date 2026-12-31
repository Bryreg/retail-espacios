"""Editar el contrato ENTERO de un proveedor con varios muebles, de una vez
(decisión del dueño del 25 dic 2026; dibujo aprobado: MAPA §2.2 «Modo editar»,
§3.2 y la ronda 16; ``docs/ESTADO.md`` › *El rediseño: editar el contrato
entero*).

Un contrato con un proveedor son varios contratos de ``space_leases`` (uno por
mueble) que la venta junta (``lineas_de_venta``). Editarlo entero es editar
cada uno con «Editar contrato» de siempre (``services/editar_contrato.py``: la
huella, el «Desde» de lo que arrancó, los cortes, lo que choca), pero **todo o
nada y con un solo envío de correos**:

1. cada edición es de un contrato VIVO de esa venta y de ese proveedor (422 si
   no), sin repetir;
2. se toman juntos, en orden, los candados de todos los muebles (dos ventas con
   muebles cruzados no se traban);
3. cada edición se escribe, una tras otra, en la misma transacción: la segunda
   ya ve lo que escribió la primera;
4. un mueble que pasaría a otro espacio o a otra forma (un reemplazo) se
   rechaza (409 ``edita_forma``): el contrato nuevo no quedaría en la venta sin
   tocar la base. Eso se sigue editando solo, desde su «⋯».

Cualquier rechazo lleva ``pedido`` (cuál de las ediciones) y no deja nada: el
router hace rollback. Nada de acá hace commit ni manda correos.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import SpaceLease
from app.services import editar_contrato
from app.services import vender as venta
from app.services.candado import tomar_candados
from app.services.ficha_de_venta import lineas_de
from app.services.layout_lookup import normalizar

#: Un contrato lleva hasta 300 muebles (``bulk_leases.MAX_FILAS``).
MAX_EDICIONES = 300


def _error(status: int, code: str, message: str, **extra) -> HTTPException:
    return HTTPException(status_code=status, detail={"code": code, "message": message, **extra})


@dataclass
class EditadoEntero:
    proveedor: str
    hechos: list[editar_contrato.Editado] = field(default_factory=list)

    @property
    def codigos(self) -> list[str]:
        return [h.antes.espacio for h in self.hechos]


def _con_el_pedido(e: HTTPException, i: int) -> HTTPException:
    """El mismo rechazo, diciendo cuál de las ediciones fue (``pedido``), y
    cada fila de un 409 ``contrato_invalido`` con su ``pedido``, como
    ``POST /api/ventas``."""
    d = e.detail if isinstance(e.detail, dict) else {"code": "rechazo", "message": str(e.detail)}
    d = {**d, "pedido": i}
    if isinstance(d.get("filas"), list):
        d["filas"] = [{**f, "pedido": i} for f in d["filas"]]
    return HTTPException(status_code=e.status_code, detail=d, headers=getattr(e, "headers", None))


def _suyos(db: Session, clave: str, proveedor_id: int) -> dict[int, SpaceLease]:
    """Los contratos vivos de ESA venta que son de ese proveedor."""
    _venta, todas = lineas_de(db, clave)
    suyos = {x.lease.id: x.lease for x in todas
             if x.lease is not None and x.lease.is_active and x.lease.supplier_id == proveedor_id}
    if not suyos:
        raise _error(422, "nada_que_editar", "Ese proveedor no tiene un contrato vigente en esta venta.")
    return suyos


def editar_entero(db: Session, clave: str, proveedor_id: int, ediciones: list[dict], actor: str) -> EditadoEntero:
    """Escribe todas las ediciones o ninguna (el router hace commit o
    rollback). Levanta lo de ``editar_contrato.editar`` con ``pedido``, y 422 /
    409 propios."""
    if not ediciones:
        raise _error(422, "sin_cambios", "No cambiaste nada.")
    if len(ediciones) > MAX_EDICIONES:
        raise _error(422, "demasiadas", f"Un contrato lleva hasta {MAX_EDICIONES} muebles.")
    suyos = _suyos(db, clave, proveedor_id)
    vistos: set[int] = set()
    for i, p in enumerate(ediciones):
        edita = p.get("edita") or {}
        lease_id = edita.get("lease_id")
        if lease_id is None:
            raise _error(422, "sin_edita", "Cada mueble dice qué contrato edita.", pedido=i)
        if lease_id not in suyos:
            raise _error(422, "no_es_del_contrato",
                         "Ese mueble no es de este contrato: recarga la ficha y vuelve a intentar.", pedido=i)
        if lease_id in vistos:
            raise _error(422, "repetido", "Un mueble viene dos veces.", pedido=i)
        vistos.add(lease_id)

    # Los candados de TODOS los muebles, juntos y en orden: los de los
    # contratos y los de lo que pide cada edición.
    codigos: set[str] = set()
    for lease_id in vistos:
        lease = suyos[lease_id]
        if lease.space is not None:
            codigos.add(normalizar(lease.space.code))
    for p in ediciones:
        sede = normalizar(p.get("sede"))
        for x in p.get("lineas") or []:
            if (x.get("espacio") or "").strip():
                codigos.add(venta._codigo_completo(x["espacio"], sede))
    tomar_candados(db, codigos)

    proveedor = next(iter(suyos.values())).supplier
    hecho = EditadoEntero(proveedor=proveedor.name if proveedor is not None else "")
    for i, p in enumerate(ediciones):
        try:
            uno = editar_contrato.editar(db, p, actor)
        except HTTPException as e:
            raise _con_el_pedido(e, i) from None
        if uno is None or uno.modo != "en_el_lugar":
            raise _error(409, "edita_forma",
                         "Un mueble cambiaría de espacio o de forma de venderse: eso se edita solo, "
                         "desde su «⋯» en la ficha.", pedido=i)
        hecho.hechos.append(uno)
    return hecho


def validar_entero(db: Session, clave: str, proveedor_id: int, ediciones: list[dict], actor: str) -> None:
    """La vista previa: lo mismo, escrito en la transacción para que cada
    edición vea a las otras, y sin quedar (el router hace rollback siempre)."""
    editar_entero(db, clave, proveedor_id, ediciones, actor)


def avisados(avisos, nombres: list[str]) -> str:
    """A quién se le avisó, para la bitácora (nombres; nunca correos), con las
    palabras de ``venta.terminada``: «avisados: comercial, Bebidas, quien monta»."""
    if avisos.sede_de_ejemplo:
        return "sede de ejemplo: sin correo"
    if not avisos.smtp_listo:
        return "sin correo: el envío no está configurado"
    return ("avisados: " + ", ".join(nombres)) if nombres else "sin correo"
