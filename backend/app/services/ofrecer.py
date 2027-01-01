"""«A quién ofrecerle espacio» y «Sugerencias de reparto» (ronda 17, MAPA
§19.3 y §19.4): lo que se lee de las ventas del ERP. **Sólo lee**: no escribe
nada en la base ni en el ERP (Siesa es de sólo lectura), y la base no cambia.

· **Rinde más que su espacio** (``ventas_por_proveedor``): las ventas por día
  de cada proveedor con contrato en la sede, en TODA la sede (el ERP no dice
  en qué mueble se vendió cada producto), antes y desde que tiene su espacio.
  Le rinde si desde entonces vende al día un 10 % más o más
  (``SUBE_PARA_RENDIR``). Sin su NIT no se cruzan sus ventas.
· **Sugerencias de reparto** (``sugerencias``): para cada cara con un
  planograma que rige, las ventas de las últimas 13 semanas de cada producto
  con su ID del ERP piden otro reparto. Los escritos a mano (sin ID) se quedan
  con lo que tienen; lo demás se reparte según lo vendido. Sale si algún
  producto cambia 1 punto o más.

Con el ERP de la API cuenta lo que llegó por la API; con Siesa conectado, lo
leído de Siesa (``filtro_de_origen``): nunca los dos.
"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Optional

from sqlalchemy import func, or_
from sqlalchemy.orm import Session

from app.fechas import hoy
from app.models.integracion import VentaDelErp
from app.models.models import Space, SpaceLease, Supplier
from app.services.integracion_erp import filtro_de_origen, nit_normalizado

#: Le rinde su espacio si vende al día este tanto más desde que lo tiene (10 %).
SUBE_PARA_RENDIR = 0.10
#: Lo más que se mira hacia atrás y desde que tiene el espacio.
DIAS_MAXIMOS = 182
#: Lo menos que tiene que llevar con el espacio para comparar.
DIAS_MINIMOS = 14
#: Las semanas de ventas que mira una sugerencia de reparto.
SEMANAS_DE_SUGERENCIA = 13
#: Desde cuántos puntos (centésimas de %) un cambio cuenta: 1 punto.
PUNTOS_PARA_SUGERIR = 100


def _por_dia(db: Session, sede: str, nit: str, desde: date, hasta: date, siesa: bool) -> Optional[dict]:
    """La venta promedio por día con ventas, del ``desde`` al ``hasta``. Por día,
    el total si llegó (renglón sin producto) o la suma de sus productos."""
    if hasta < desde:
        return None
    filas = (db.query(VentaDelErp.fecha, VentaDelErp.id_producto, VentaDelErp.valor_cop)
             .filter(filtro_de_origen(VentaDelErp.origen, siesa), VentaDelErp.sede == sede,
                     VentaDelErp.nit_normalizado == nit, VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta).all())
    if not filas:
        return {"desde": desde.isoformat(), "hasta": hasta.isoformat(), "por_dia": None, "dias": 0}
    dias: dict[date, dict] = {}
    for fecha, producto, valor in filas:
        d = dias.setdefault(fecha, {"total": None, "productos": 0.0})
        if producto:
            d["productos"] += float(valor or 0)
        else:
            d["total"] = float(valor or 0)
    suma = sum(x["total"] if x["total"] is not None else x["productos"] for x in dias.values())
    return {"desde": desde.isoformat(), "hasta": hasta.isoformat(), "por_dia": int(round(suma / len(dias))),
            "dias": len(dias)}


def ventas_por_proveedor(db: Session, sede: str, siesa: bool) -> list[dict]:
    """Por proveedor con un contrato que ya corre en la sede: sus ventas por día
    antes y desde que tiene su espacio (y el mismo tramo, un año antes)."""
    s = (sede or "").strip().upper()
    dia = hoy()
    ayer = dia - timedelta(days=1)
    espacios = [e.id for e in db.query(Space.id).filter(or_(Space.sede == s, Space.code.like(f"{s}-%"))).all()]
    if not espacios:
        return []
    desde_de: dict[int, date] = {}
    for sup_id, inicio in (db.query(SpaceLease.supplier_id, func.min(SpaceLease.start_date))
                           .filter(SpaceLease.space_id.in_(espacios), SpaceLease.is_active.is_(True),
                                   SpaceLease.start_date <= dia, SpaceLease.end_date >= dia)
                           .group_by(SpaceLease.supplier_id).all()):
        desde_de[sup_id] = inicio
    out = []
    for p in db.query(Supplier).filter(Supplier.id.in_(list(desde_de))).order_by(Supplier.name).all():
        desde = desde_de[p.id]
        nit = nit_normalizado(p.nit)
        fila = {"supplier_id": p.id, "nombre": p.name, "con_nit": bool(nit), "desde": desde.isoformat(),
                "con": None, "antes": None, "anio_anterior": None, "rinde": False, "sube_pct": None}
        if nit:
            ini = max(desde, ayer - timedelta(days=DIAS_MAXIMOS - 1))
            largo = (ayer - ini).days + 1
            if largo >= DIAS_MINIMOS:
                con = _por_dia(db, s, nit, ini, ayer, siesa)
                antes = _por_dia(db, s, nit, desde - timedelta(days=largo), desde - timedelta(days=1), siesa)
                un_anio = _por_dia(db, s, nit, ini - timedelta(days=365), ayer - timedelta(days=365), siesa)
                fila.update(con=con, antes=antes, anio_anterior=un_anio if un_anio and un_anio["por_dia"] else None)
                if con and antes and con["por_dia"] and antes["por_dia"]:
                    sube = con["por_dia"] / antes["por_dia"] - 1
                    fila["sube_pct"] = round(sube * 100)
                    fila["rinde"] = sube >= SUBE_PARA_RENDIR
        out.append(fila)
    return out


# ─── Sugerencias de reparto ──────────────────────────────────────────────────


def _pospuestas(db: Session, mes: str) -> dict[str, int]:
    """Las caras con «Ahora no» este mes (y no deshecho), por su código: viven
    en la bitácora (la base no cambia)."""
    from app.models.models import AuditEntry

    cuenta: dict[str, int] = {}
    for a in (db.query(AuditEntry)
              .filter(AuditEntry.accion.in_(("planograma.sugerencia_pospuesta", "planograma.sugerencia_pospuesta_deshecha")),
                      AuditEntry.detalle.like(f"% · {mes}%"))
              .order_by(AuditEntry.id).all()):
        k = (a.entidad_id or "").upper()
        cuenta[k] = cuenta.get(k, 0) + (1 if a.accion == "planograma.sugerencia_pospuesta" else -1)
    return cuenta


def mes_de_hoy() -> str:
    return hoy().strftime("%Y-%m")


#: Qué se mide (MAPA §4.2): unidades, pesos o mitad y mitad (lo de siempre).
MEDIDAS = ("unidades", "pesos", "mezcla")
MEDIDA_POR_DEFECTO = "mezcla"

#: Las dos reglas fijas de la sugerencia (ronda 20, decisión 5 A; nada que
#: configurar y nada que guardar): nadie baja de 1 frente —el 5 % de la cara,
#: 500 puntos básicos, como `PB_POR_FRENTE` en `Planogramas/reparto.ts`— y un
#: producto con menos de 13 semanas de ventas se queda con lo que tiene hoy.
PB_UN_FRENTE = 500


def periodo_de_sugerencia() -> tuple[date, date]:
    """Las 13 semanas que mira una sugerencia: hasta ayer."""
    hasta = hoy() - timedelta(days=1)
    return hasta - timedelta(days=SEMANAS_DE_SUGERENCIA * 7 - 1), hasta


def reparto(db: Session, sede: str, hoy_pb: dict[int, int], siesa: bool, medir: str = MEDIDA_POR_DEFECTO,
            periodo: Optional[tuple[date, date]] = None) -> Optional[dict]:
    """El reparto según ventas de unas piezas (``{destino_id: pb}``): lo que
    le tocaría a cada producto con su ID del ERP según lo vendido en el
    periodo; los escritos a mano se quedan con lo suyo. Mide en ``pesos``, en
    ``unidades`` o mitad y mitad (``mezcla``); sin las unidades de todos los
    productos, en pesos (y lo dice ``medido``). None si no hay con qué
    sugerir (menos de dos productos con su ID, o sin ventas). Sólo lee."""
    from app.models.planogramas import Destino

    s = (sede or "").strip().upper()
    desde, hasta = periodo or periodo_de_sugerencia()
    destinos = {d.id: d for d in db.query(Destino).filter(Destino.id.in_(list(hoy_pb) or [-1])).all()}
    con_id = {k: str(d.codigo_externo).strip() for k, d in destinos.items() if d.codigo_externo and str(d.codigo_externo).strip()}
    a_mano = len(con_id) < len(hoy_pb)
    if len(con_id) < 2:
        return None
    filas = (db.query(VentaDelErp.id_producto, func.sum(VentaDelErp.valor_cop), func.sum(VentaDelErp.unidades),
                      func.count(VentaDelErp.unidades), func.count(func.distinct(VentaDelErp.fecha)))
             .filter(filtro_de_origen(VentaDelErp.origen, siesa), VentaDelErp.sede == s,
                     VentaDelErp.id_producto.in_(set(con_id.values())),
                     VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta)
             .group_by(VentaDelErp.id_producto).all())
    pesos = {r[0]: float(r[1] or 0) for r in filas}
    unidades = {r[0]: float(r[2] or 0) for r in filas if r[3]}
    dias = (db.query(func.count(func.distinct(VentaDelErp.fecha)))
            .filter(filtro_de_origen(VentaDelErp.origen, siesa), VentaDelErp.sede == s,
                    VentaDelErp.id_producto.in_(set(con_id.values())),
                    VentaDelErp.fecha >= desde, VentaDelErp.fecha <= hasta).scalar() or 0)
    total_p = sum(pesos.get(c, 0) for c in con_id.values())
    if total_p <= 0:
        return None
    total_u = sum(unidades.get(c, 0) for c in con_id.values())
    con_unidades = total_u > 0 and all(c in unidades for c in con_id.values() if pesos.get(c, 0) > 0)
    medido = medir if medir in MEDIDAS else MEDIDA_POR_DEFECTO
    if medido != "pesos" and not con_unidades:
        medido = "pesos"

    def parte(c: str, cuales=None) -> float:
        cs = list(con_id.values()) if cuales is None else cuales
        tp = sum(pesos.get(x, 0) for x in cs)
        p = pesos.get(c, 0) / tp if tp > 0 else 0.0
        if medido == "pesos":
            return p
        tu = sum(unidades.get(x, 0) for x in cs)
        u = unidades.get(c, 0) / tu if tu > 0 else 0.0
        return u if medido == "unidades" else (p + u) / 2

    # Regla 2: con menos de 13 semanas de ventas (su primera venta en la sede
    # cae dentro del periodo, o nunca vendió), se queda con lo que tiene hoy.
    primeras = dict(
        db.query(VentaDelErp.id_producto, func.min(VentaDelErp.fecha))
        .filter(filtro_de_origen(VentaDelErp.origen, siesa), VentaDelErp.sede == s,
                VentaDelErp.id_producto.in_(set(con_id.values())), VentaDelErp.fecha <= hasta)
        .group_by(VentaDelErp.id_producto).all())
    nuevos = {k for k, c in con_id.items() if primeras.get(c) is None or primeras[c] > desde}
    viejos = [k for k in con_id if k not in nuevos]
    repartible = sum(hoy_pb[k] for k in viejos)
    cuotas = {k: parte(con_id[k], [con_id[x] for x in viejos]) for k in viejos}
    sug: dict[int, float] = {k: repartible * cuotas[k] for k in viejos}
    # Regla 1: nadie baja de 1 frente. Los que quedarían abajo suben a 1 y lo
    # que falta lo ceden los demás, en proporción a lo que venden.
    minimo = min(PB_UN_FRENTE, repartible / len(viejos)) if viejos else 0
    al_minimo: set[int] = set()
    while True:
        abajo = {k for k in viejos if k not in al_minimo and sug[k] < minimo - 1e-9}
        if not abajo:
            break
        al_minimo |= abajo
        resto = [k for k in viejos if k not in al_minimo]
        queda = repartible - minimo * len(al_minimo)
        total_c = sum(cuotas[k] for k in resto)
        for k in al_minimo:
            sug[k] = minimo
        for k in resto:
            sug[k] = queda * (cuotas[k] / total_c if total_c > 0 else 1 / len(resto))

    productos = []
    for k, pb in hoy_pb.items():
        d = destinos.get(k)
        if k in con_id:
            ventas = round(10000 * parte(con_id[k]))
            regla = "nuevo" if k in nuevos else ("minimo" if k in al_minimo else None)
            sugerido = pb if k in nuevos else round(sug[k])
        else:
            sugerido, ventas, regla = pb, None, None
        productos.append({"destino_id": k, "nombre": d.nombre if d else "", "con_erp": k in con_id,
                          "hoy_pb": pb, "sugerido_pb": sugerido, "ventas_pb": ventas, "regla": regla})
    # Que sumen lo mismo que hoy: el redondeo se lo lleva el que más vende.
    dif = sum(hoy_pb.values()) - sum(x["sugerido_pb"] for x in productos)
    if dif:
        libres = [x for x in productos if x["con_erp"] and x["regla"] is None] or \
                 [x for x in productos if x["con_erp"] and x["regla"] != "nuevo"]
        if libres:
            mayor = max(libres, key=lambda x: x["sugerido_pb"])
            mayor["sugerido_pb"] += dif
    return {"productos": productos, "a_mano": a_mano, "medido": medido, "con_unidades": con_unidades,
            "desde": desde.isoformat(), "hasta": hasta.isoformat(), "dias_con_datos": int(dias),
            "dias": (hasta - desde).days + 1}


def sugerencias(db: Session, sede: str, siesa: bool) -> dict:
    """Las sugerencias de reparto de la sede: una por cara con planograma que
    rige, si las ventas de 13 semanas piden mover algún producto 1 punto o más."""
    from app.models.planogramas import Destino, PiezaDePlanograma, Planograma
    from app.services import planogramas as pg
    from app.services.layout_lookup import PlanoIndexado, caras_de, normalizar
    from app.services.panel_de_planogramas import _versiones_por_planograma

    s = (sede or "").strip().upper()
    dia = hoy()
    desde, hasta = periodo_de_sugerencia()
    pls = db.query(Planograma).filter(Planograma.sede == s).order_by(Planograma.id).all()
    por_planograma = _versiones_por_planograma(db, [p.id for p in pls])
    pospuestas = _pospuestas(db, mes_de_hoy())
    muebles = {str(f.get("id")): f for f in PlanoIndexado(db).de_sede(s)}
    filas, dejadas, a_mano = [], [], False
    for pl in pls:
        vig, _estados = pg._estados(por_planograma.get(pl.id, []), dia)
        if vig is None:
            continue
        vig_id = getattr(vig, "id", vig)
        piezas = db.query(PiezaDePlanograma).filter(PiezaDePlanograma.version_id == vig_id).all()
        hoy_pb: dict[int, int] = {}
        for p in piezas:
            hoy_pb[p.destino_id] = hoy_pb.get(p.destino_id, 0) + int(p.puntos_basicos or 0)
        if len(hoy_pb) < 2:
            continue
        r = reparto(db, s, hoy_pb, siesa, periodo=(desde, hasta))
        if r is None:
            if any(not (d.codigo_externo or "").strip() for d in db.query(Destino).filter(Destino.id.in_(list(hoy_pb))).all()):
                a_mano = True
            continue
        a_mano = a_mano or r["a_mano"]
        productos = r["productos"]
        cambian = [x for x in productos if x["con_erp"] and abs(x["sugerido_pb"] - x["hoy_pb"]) >= PUNTOS_PARA_SUGERIR]
        if not cambian:
            continue
        mas = max(cambian, key=lambda x: abs(x["sugerido_pb"] - x["hoy_pb"]))
        mas = {k: mas[k] for k in ("destino_id", "nombre", "hoy_pb", "sugerido_pb", "con_erp")}
        codigo = (pl.codigo or "").upper()
        f = muebles.get(str(pl.fixture_id)) or {}
        corto = normalizar(f.get("code")) or (codigo[len(s) + 1:] if codigo.startswith(f"{s}-") else codigo)
        nombre = f"{corto}·{pl.cara}" if f and caras_de(f) == 2 else corto
        fila = {"planograma_id": pl.id, "nombre": nombre, "fixture_id": pl.fixture_id, "cara": pl.cara, "codigo_cara": codigo,
                "productos": len(productos), "cambian": len(cambian), "mas": mas,
                "desde": desde.isoformat(), "hasta": hasta.isoformat()}
        (dejadas if pospuestas.get(codigo, 0) > 0 else filas).append(fila)
    return {"sede": s, "sugerencias": filas, "dejadas": dejadas, "a_mano": a_mano,
            "desde": desde.isoformat(), "hasta": hasta.isoformat()}
