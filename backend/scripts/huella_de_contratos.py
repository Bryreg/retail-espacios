"""La «huella» de los contratos de una base: para comprobar que una versión
nueva no cambió ni una coma de lo que ya existía (etapa 4, la venta de varios
muebles; `docs/ESTADO.md` › *El rediseño, etapa 4 (B)*).

    cd backend && python scripts/huella_de_contratos.py            # todas las sedes
    cd backend && python scripts/huella_de_contratos.py > antes.txt
    … se arranca la versión nueva contra la MISMA base (una copia) …
    cd backend && python scripts/huella_de_contratos.py > despues.txt && diff antes.txt despues.txt

**Sólo lee.** No escribe una fila ni manda un correo. Usa el mismo
``DATABASE_URL`` que la aplicación: se corre contra una COPIA restaurada
(`docs/operacion.md` §4, ``--como``), nunca contra la base de producción ni
contra ``backend/retail_espacios.db``.

Por sede: cuántos contratos hay, cuántos vivos, la suma de su valor y un sello
(sha256) de cada contrato y de lo que cuelga de él —cómo se escribió el
precio, el cobro por ventas y sus cortes, las reservas y los términos de
participación—, en orden de id. Si la versión nueva sólo agregó cosas (lo
nuevo tiene ids más altos), la huella de lo que ya existía coincide con
``--hasta-id`` igual al último id de antes.
"""
import argparse
import hashlib
import json
import sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.database import SessionLocal  # noqa: E402
from app.models.models import Space, SpaceLease  # noqa: E402
from app.models.participaciones import Participacion  # noqa: E402
from app.models.vender import CobroPorVenta, CondicionesDeContrato, CorteDeVenta, ReservaDeEspacio  # noqa: E402


def huella(db, sede=None, hasta_id=None):
    sedes = defaultdict(lambda: {"contratos": 0, "vivos": 0, "valor": 0.0, "filas": []})
    q = db.query(SpaceLease, Space).join(Space, Space.id == SpaceLease.space_id)
    if sede:
        q = q.filter(Space.sede == sede.strip().upper())
    if hasta_id:
        q = q.filter(SpaceLease.id <= hasta_id)
    for lease, space in q.order_by(SpaceLease.id):
        s = sedes[space.sede or ""]
        s["contratos"] += 1
        s["vivos"] += 1 if lease.is_active else 0
        s["valor"] += float(lease.monthly_rent or 0)
        s["filas"].append(["lease", lease.id, space.code, lease.supplier_id, lease.marca, str(lease.start_date),
                           str(lease.end_date), lease.monthly_rent, lease.is_active, lease.notes])
        c = db.get(CondicionesDeContrato, lease.id)
        if c:
            s["filas"].append(["cond", lease.id, c.modo_precio, c.valor_tecleado])
        cv = db.get(CobroPorVenta, lease.id)
        if cv:
            s["filas"].append(["cobro", lease.id, cv.porcentaje, cv.corte])
        for corte in db.query(CorteDeVenta).filter(CorteDeVenta.lease_id == lease.id).order_by(CorteDeVenta.id):
            s["filas"].append(["corte", lease.id, str(corte.periodo_desde), str(corte.periodo_hasta), corte.ventas, corte.monto])
    for r, space in db.query(ReservaDeEspacio, Space).join(Space, Space.id == ReservaDeEspacio.space_id).order_by(ReservaDeEspacio.id):
        if sede and (space.sede or "") != sede.strip().upper():
            continue
        sedes[space.sede or ""]["filas"].append(["reserva", r.id, space.code, r.supplier_id, str(r.desde), str(r.hasta),
                                                  r.estado, r.lease_id])
    for t in db.query(Participacion).order_by(Participacion.id):
        space = db.get(Space, t.cara_space_id)
        if sede and space is not None and (space.sede or "") != sede.strip().upper():
            continue
        sedes[(space.sede if space else "") or ""]["filas"].append(
            ["termino", t.id, t.estado, t.puntos_basicos, str(t.desde), str(t.hasta), t.lease_id, t.version])
    fuera = {}
    for nombre, s in sorted(sedes.items()):
        sello = hashlib.sha256(json.dumps(s["filas"], default=str, ensure_ascii=False).encode()).hexdigest()
        fuera[nombre] = {"contratos": s["contratos"], "vivos": s["vivos"], "valor": round(s["valor"], 2), "sello": sello}
    return fuera


def main():
    ap = argparse.ArgumentParser(description="La huella de los contratos (sólo lee).")
    ap.add_argument("sede", nargs="?", default=None)
    ap.add_argument("--hasta-id", type=int, default=None, help="sólo los contratos con id hasta éste (lo que ya existía)")
    a = ap.parse_args()
    db = SessionLocal()
    try:
        for nombre, h in huella(db, a.sede, a.hasta_id).items():
            print(f"{nombre or '(sin sede)'}\t{h['contratos']} contratos\t{h['vivos']} vivos\t{h['valor']:.2f}\t{h['sello']}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
