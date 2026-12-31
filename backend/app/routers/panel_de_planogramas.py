"""El Panel de planogramas (etapa 5 E del rediseño, 2026-12-28): sus lecturas
y las acciones que el panel agrega a lo de siempre. La lógica, en
``services/panel_de_planogramas.py``.

Todo es de administración (``require_admin``) y cada escritura deja su línea
en la bitácora con el código COMPLETO de la cara en ``entidad_id`` y al
principio del detalle (así lo lee «Hecho hoy» de la sede). Lo que no le avisa a
nadie se deshace durante 10 minutos; lo que manda un correo, no (decisión 1 del
dueño, MAPA §18).

· ``GET  /api/planogramas/panel?sede=``: cada cara que lleva planograma, con su
  etapa, y quién recibe los avisos de montaje de la sede.
· ``POST /api/planogramas/panel/recordar``: «Recordarle a …» (la guía otra vez,
  sólo a quien monta, sin precios; una vez al día por cara). No se deshace.
· ``POST /api/planogramas/panel/rearmar``: «Volver a mandarlo a armar» (no se
  pudo armar): queda «hay que corregir» con el motivo y a quien monta le llega
  la guía de nuevo. No se deshace.
· ``POST /api/planogramas/panel/deshacer-revision``: el «Deshacer» de «Armado
  bien» (10 minutos).
· ``GET  /api/planogramas/panel/corregir?sede=`` y sus acciones: «Quitarlo del
  borrador», «Dejarlo» y «Retirar el planograma», cada una con su «Deshacer».
"""
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from pydantic import BaseModel, ConfigDict, Field, StrictInt
from sqlalchemy.orm import Session

from app.auth import require_admin
from app.clientes import Cliente, cliente_del_pedido
from app.database import get_db
from app.plan import exige_plan_para_dar_de_baja, exige_plan_pago_para_planogramas
from app.services import guia as guia_servicio
from app.services import panel_de_planogramas as servicio
from app.services import planogramas as pg
from app.services import supervision_planogramas as sup
from app.services.bitacora import anotar
from app.services.ciclo_participaciones import actor_de
from app.services.cola_de_correos import encolar_correo
from app.services.mailer import correo_configurado, send_mail_to_bg
from app.services.participaciones import _error

router = APIRouter(prefix="/planogramas/panel", tags=["panel de planogramas"])


class _Estricto(BaseModel):
    model_config = ConfigDict(extra="forbid")


class VersionIn(_Estricto):
    version_id: StrictInt = Field(ge=1)


class ProductoIn(_Estricto):
    sede: str = Field(min_length=1, max_length=120)
    fixture_id: str = Field(min_length=1, max_length=200)
    cara: Literal["A", "B"]
    destino_id: StrictInt = Field(ge=1)


class PlanogramaIn(_Estricto):
    sede: str = Field(min_length=1, max_length=120)
    planograma_id: StrictInt = Field(ge=1)


class DeshacerIn(_Estricto):
    """El «Deshacer» se pide con lo que dice la línea de «Hecho hoy»: el código
    completo de la cara y, si es de un producto, su código del ERP."""
    sede: str = Field(min_length=1, max_length=120)
    codigo_cara: str = Field(min_length=1, max_length=200)
    codigo_externo: str | None = Field(default=None, max_length=200)


def _quien_monta(db: Session, sede: str) -> list[str]:
    """La libreta de la sede: quién recibe los avisos de montaje (sus correos)."""
    from app.services.contacts import clean_recipients, get_contacts

    return clean_recipients(get_contacts(db)["by_sede"].get((sede or "").strip().upper(), {}).get("mercaderista", []))


@router.get("")
def leer_el_panel(
    request: Request,
    sede: str = Query(..., min_length=1, max_length=120),
    _rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Las caras que llevan planograma, con su etapa (la columna la decide el
    navegador), quién recibe los avisos de montaje y cuántos datos hay por
    corregir. Sin plata ni contratos."""
    from app.fechas import hoy
    from app.services import sede_de_ejemplo

    cliente = cliente_del_pedido(request)
    return {
        "sede": sede.strip().upper(), "hoy": hoy(), "caras": servicio.caras_del_panel(db, sede),
        "quien_monta": _quien_monta(db, sede), "sede_de_ejemplo": sede_de_ejemplo.es_de_ejemplo(db, sede),
        "datos_por_corregir": len(servicio.por_corregir(db, sede, cliente.slug)["casos"]),
    }


# ─── Recordarle y volver a mandarlo a armar (avisan: no se deshacen) ─────────


def _la_vigente(db: Session, version_id: int):
    """La versión que rige, con su cara. Una que ya no rige no se arma."""
    v, pl = guia_servicio.version_o_404(db, version_id)
    cara = pg.resolver(db, pl.sede, pl.fixture_id, pl.cara)
    from app.fechas import hoy
    from app.models.planogramas import VersionDePlanograma

    versiones = db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id == pl.id).all()
    _vig, estados = pg._estados(versiones, hoy())
    if estados.get(v.id) != "vigente":
        raise _error(409, "no_rige", "Esa versión ya no es la que rige: mira cómo quedó la cara.")
    return v, pl, cara


def _mandar_la_guia(db: Session, background_tasks: BackgroundTasks, cliente: Cliente, sede: str, version_id: int,
                    a_quien: list[str], corregir=None) -> dict:
    """El correo de la guía (el de siempre, sin precios) a quien monta. La sede
    de ejemplo no manda correo."""
    from app.routers.planogramas import _correo_de_la_guia
    from app.services import limites_del_gratis, sede_de_ejemplo

    ejemplo = sede_de_ejemplo.es_de_ejemplo(db, sede)
    listo = correo_configurado()
    if not ejemplo and listo:
        limites_del_gratis.anotar_correos(db, cliente, len(a_quien))
        asunto, html = _correo_de_la_guia(db, version_id, cliente, corregir)
        encolar_correo(background_tasks, db, send_mail_to_bg, a_quien, asunto, html)
    return {"a": a_quien, "sede_de_ejemplo": ejemplo, "smtp_listo": listo and not ejemplo}


def _sin_a_quien(sede: str):
    return _error(409, "sin_a_quien",
                  f"Nadie recibe los avisos de montaje de {sede}: elige quién los recibe en Configuración › Equipo.")


@router.post("/recordar")
def recordar(
    cuerpo: VersionIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """«Recordarle a …»: la guía de esa cara, otra vez, sólo a quien monta (con
    lo que hay que corregir, si se pidió corregir). Una vez al día por cara.
    Avisa: no se deshace. La sede de ejemplo no manda correo, pero queda en la
    bitácora."""
    v, _pl, cara = _la_vigente(db, cuerpo.version_id)
    a_quien = _quien_monta(db, cara.sede)
    if not a_quien:
        raise _sin_a_quien(cara.sede)
    if servicio.ya_recordado_hoy(db, cara.codigo):
        raise _error(409, "ya_recordado", "Ya se le recordó hoy. Mañana puedes volver a recordarle.")
    pendiente = sup.correccion_pendiente(db, v.id)
    corregir = (sup.texto_de_la_correccion(pendiente["numeros"], pendiente["otra_cosa"], pendiente["nota"])
                if pendiente else None)
    anotar(db, request, rol, "planograma.recordado", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · versión {v.numero} · a quien monta")
    r = _mandar_la_guia(db, background_tasks, cliente, cara.sede, v.id, a_quien, corregir)
    db.commit()
    return r


@router.post("/rearmar")
def volver_a_mandarlo_a_armar(
    cuerpo: VersionIn,
    request: Request,
    background_tasks: BackgroundTasks,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
    cliente: Cliente = Depends(cliente_del_pedido),
):
    """«Volver a mandarlo a armar» de lo que no se pudo armar: queda
    «hay que corregir» con el motivo que avisó quien monta (así el panel lo
    pone en «Esperando a otros») y a quien monta le llega la guía de nuevo.
    Avisa: no se deshace."""
    v, _pl, cara = _la_vigente(db, cuerpo.version_id)
    avisos, revisiones = sup._ultimos(db, [v.id])
    a, r = avisos.get(v.id), revisiones.get(v.id)
    if not (sup._aviso_es_posterior(a, r) and a.estado == "no_se_pudo"):
        raise _error(409, "ya_cambio", "Quien monta ya no dice que no se pudo: mira cómo quedó la cara.")
    a_quien = _quien_monta(db, cara.sede)
    if not a_quien:
        raise _sin_a_quien(cara.sede)
    motivo = sup.MOTIVO_LEGIBLE.get(a.motivo or "", "No se pudo armar")
    rev = sup.revisar(db, v.id, {"resultado": "no_coincide", "otra_cosa": True,
                                 "nota": f"Vuelve a armarla. Antes no se pudo: {motivo.lower()}."}, actor_de(request, rol))
    rev.guia_reenviada = 1
    anotar(db, request, rol, "planograma.rearmado", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · versión {v.numero} · a quien monta")
    salida = _mandar_la_guia(db, background_tasks, cliente, cara.sede, v.id, a_quien,
                             sup.texto_de_la_correccion([], True, rev.nota))
    db.commit()
    return salida


@router.post("/deshacer-revision")
def deshacer_armado_bien(
    cuerpo: VersionIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """El «Deshacer» de «Armado bien» (10 minutos): esa revisión se va y la
    cara vuelve a como estaba («Foto por revisar»)."""
    v, pl = servicio.deshacer_armado_bien(db, cuerpo.version_id, actor_de(request, rol))
    cara = pg.resolver(db, pl.sede, pl.fixture_id, pl.cara)
    anotar(db, request, rol, "planograma.revision_deshecha", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · versión {v.numero}")
    db.commit()
    return {"ok": True}


# ─── Datos por corregir (§5.2) ────────────────────────────────────────────────


@router.get("/corregir")
def leer_lo_que_hay_que_corregir(
    request: Request,
    sede: str = Query(..., min_length=1, max_length=120),
    _rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    return servicio.por_corregir(db, sede, cliente_del_pedido(request).slug)


def _el_producto(db: Session, e: ProductoIn):
    """La cara, su planograma y el destino (con su código del ERP)."""
    from app.models.planogramas import Destino

    cara = pg.resolver(db, e.sede, e.fixture_id, e.cara)
    d = db.get(Destino, e.destino_id)
    if d is None:
        raise _error(404, "sin_destino", "Ese producto ya no está.")
    return cara, d


def _del_codigo(db: Session, e: DeshacerIn):
    """El planograma de ese código de cara (y, con el código del ERP, el
    destino que lo nombra en ese planograma)."""
    from app.models.planogramas import Destino, PiezaDePlanograma, Planograma
    from app.services.layout_lookup import normalizar

    s = normalizar(e.sede)
    pl = (db.query(Planograma).filter(Planograma.sede == s, Planograma.codigo == normalizar(e.codigo_cara))
          .order_by(Planograma.id.desc()).first())
    if pl is None:
        raise _error(404, "sin_planograma", "Ese planograma ya no está.")
    if e.codigo_externo is None:
        return pl, None
    usados = {d for (d,) in db.query(PiezaDePlanograma.destino_id).filter(PiezaDePlanograma.planograma_id == pl.id).all()}
    candidatos = db.query(Destino).filter(Destino.codigo_externo == e.codigo_externo.strip()).all()
    d = next((x for x in candidatos if x.id in usados), None) or next((x for x in candidatos if x.sede == s), None)
    if d is None:
        raise _error(404, "sin_destino", "Ese producto ya no está.")
    return pl, d


def _ultima(db: Session, accion: str, cara_codigo: str, codigo_externo: str):
    """La última línea de esa acción para esa cara y ese producto."""
    from app.models.models import AuditEntry

    for a in (db.query(AuditEntry).filter(AuditEntry.accion == accion, AuditEntry.entidad_id == cara_codigo.upper())
              .order_by(AuditEntry.id.desc()).limit(50).all()):
        partes = (a.detalle or "").split(" · ")
        if len(partes) > 1 and partes[1].strip() == codigo_externo:
            return a
    return None


@router.post("/corregir/quitar", dependencies=[Depends(exige_plan_pago_para_planogramas)])
def quitar_del_borrador(
    cuerpo: ProductoIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """«Quitarlo del borrador»: el producto que el ERP ya no trae sale del
    borrador de la cara (si no había borrador, se arma con lo que rige). No
    avisa: se deshace 10 minutos."""
    from app.services.reglas_participacion import pct

    cara, d = _el_producto(db, cuerpo)
    _c, nuevo, pb = servicio.quitar_del_borrador(db, cuerpo.sede, cuerpo.fixture_id, cuerpo.cara, d.id,
                                                 actor_de(request, rol))
    anotar(db, request, rol, "planograma.producto_quitado", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · {d.codigo_externo or '-'} · {d.nombre} · {pct(pb)}"
           + (" · borrador nuevo" if nuevo else ""))
    db.commit()
    return {"ok": True, "borrador_nuevo": nuevo}


@router.post("/corregir/quitar/deshacer", dependencies=[Depends(exige_plan_pago_para_planogramas)])
def deshacer_quitar(
    cuerpo: DeshacerIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    pl, d = _del_codigo(db, cuerpo)
    if d is None:
        raise _error(422, "sin_producto", "Falta el producto.")
    linea = _ultima(db, "planograma.producto_quitado", pl.codigo, d.codigo_externo or "-")
    if linea is None or not servicio._reciente(linea.at):
        raise _error(409, "tarde", f"Pasaron más de {servicio.MINUTOS_PARA_DESHACER} minutos: ya no se puede deshacer.")
    partes = [p.strip() for p in (linea.detalle or "").split(" · ")]
    nuevo = "borrador nuevo" in partes
    pb = 0
    for p in partes:
        if p.endswith("%"):
            try:
                pb = round(float(p[:-1].strip().replace(",", ".")) * 100)
            except ValueError:
                pb = 0
    cara = servicio.deshacer_quitar(db, pl.sede, pl.fixture_id, pl.cara, d.id, nuevo, pb, actor_de(request, rol))
    anotar(db, request, rol, "planograma.producto_quitado_deshecho", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · {d.codigo_externo or '-'} · {d.nombre}")
    db.commit()
    return {"ok": True}


@router.post("/corregir/dejar")
def dejarlo(
    cuerpo: ProductoIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """«Dejarlo»: el producto sigue en el planograma y el caso sale de la lista.
    Sólo queda en la bitácora (la base no cambia). Se deshace 10 minutos."""
    cara, d = _el_producto(db, cuerpo)
    if not d.codigo_externo:
        raise _error(409, "sin_codigo", "Ese producto no viene del ERP.")
    anotar(db, request, rol, "planograma.producto_dejado", entidad="planograma", entidad_id=cara.codigo,
           detalle=f"{cara.codigo} · {d.codigo_externo} · {d.nombre}")
    db.commit()
    return {"ok": True}


@router.post("/corregir/dejar/deshacer")
def deshacer_dejarlo(
    cuerpo: DeshacerIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    pl, d = _del_codigo(db, cuerpo)
    if d is None:
        raise _error(422, "sin_producto", "Falta el producto.")
    codigo = (pl.codigo or "").upper()
    linea = _ultima(db, "planograma.producto_dejado", codigo, d.codigo_externo or "-")
    if linea is None or not servicio._reciente(linea.at):
        raise _error(409, "tarde", f"Pasaron más de {servicio.MINUTOS_PARA_DESHACER} minutos: ya no se puede deshacer.")
    if servicio._dejados(db).get((codigo, d.codigo_externo or "-"), 0) <= 0:
        raise _error(409, "ya_cambio", "Ese caso ya volvió a la lista.")
    anotar(db, request, rol, "planograma.producto_dejado_deshecho", entidad="planograma", entidad_id=codigo,
           detalle=f"{codigo} · {d.codigo_externo} · {d.nombre}")
    db.commit()
    return {"ok": True}


@router.post("/corregir/retirar", dependencies=[Depends(exige_plan_para_dar_de_baja)])
def retirar_el_planograma(
    cuerpo: PlanogramaIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """«Retirar el planograma» de una cara que ya no está: sus versiones dejan
    de regir (no se borran). Es dar de baja: la compuerta de las bajas. No
    avisa: se deshace 10 minutos."""
    pl, numeros = servicio.retirar_el_de_una_cara_que_ya_no_esta(db, cuerpo.planograma_id, cuerpo.sede,
                                                                 actor_de(request, rol))
    codigo = (pl.codigo or pl.fixture_id).upper()
    anotar(db, request, rol, "planograma.retirado_sin_cara", entidad="planograma", entidad_id=codigo,
           detalle=f"{codigo} · " + ("versión " if len(numeros) == 1 else "versiones ") + ", ".join(map(str, numeros)))
    db.commit()
    return {"ok": True, "versiones": numeros}


@router.post("/corregir/retirar/deshacer", dependencies=[Depends(exige_plan_para_dar_de_baja)])
def deshacer_el_retiro(
    cuerpo: DeshacerIn,
    request: Request,
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    pl, _d = _del_codigo(db, DeshacerIn(sede=cuerpo.sede, codigo_cara=cuerpo.codigo_cara))
    pl, numeros = servicio.deshacer_el_retiro(db, pl.id, cuerpo.sede, actor_de(request, rol))
    codigo = (pl.codigo or pl.fixture_id).upper()
    anotar(db, request, rol, "planograma.retiro_deshecho", entidad="planograma", entidad_id=codigo,
           detalle=f"{codigo} · " + ("versión " if len(numeros) == 1 else "versiones ") + ", ".join(map(str, numeros)))
    db.commit()
    return {"ok": True, "versiones": numeros}


# ─── Sugerencias de reparto (ronda 17, MAPA §19.4) ───────────────────────────


@router.get("/sugerencias")
def sugerencias_de_reparto(
    request: Request,
    sede: str = Query(..., min_length=1, max_length=120),
    _rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """Las caras cuyas ventas de 13 semanas (según el ERP) piden otro reparto.
    Sólo lee. Sin el ERP conectado, ``erp_conectado`` en falso y nada más."""
    from app.services import ofrecer, siesa

    slug = cliente_del_pedido(request).slug
    if not servicio.erp_conectado(slug):
        return {"sede": sede.strip().upper(), "erp_conectado": False, "sugerencias": [], "dejadas": []}
    try:
        con_siesa = siesa.conectado(slug)
    except Exception:
        con_siesa = False
    return {"erp_conectado": True, **ofrecer.sugerencias(db, sede, con_siesa)}


@router.get("/sugerencias/cara")
def sugerencia_de_la_cara(
    request: Request,
    sede: str = Query(..., min_length=1, max_length=120),
    fixture_id: str = Query(..., min_length=1, max_length=120),
    cara: Literal["A", "B"] = Query("A"),
    medir: Literal["unidades", "pesos", "mezcla"] = Query("mezcla"),
    rol: str = Depends(require_admin),
    db: Session = Depends(get_db),
):
    """«Sugerir el reparto según ventas» de UNA cara (MAPA §4.2): por producto,
    lo de hoy, lo sugerido, su parte de las ventas y el porqué. Mira el
    borrador si lo hay (lo que «Pasar al borrador» cambiaría), y si no, lo que
    rige. **Sólo lee**: no guarda nada. Sin el ERP, ``erp_conectado`` en falso."""
    from app.fechas import hoy as _hoy
    from app.models.planogramas import PiezaDePlanograma
    from app.services import ofrecer, siesa

    s = sede.strip().upper()
    c = pg.resolver(db, s, fixture_id, cara)
    pg.exigir_lectura(rol, c)
    desde, hasta = ofrecer.periodo_de_sugerencia()
    base = {"sede": s, "fixture_id": fixture_id, "cara": cara, "desde": desde.isoformat(), "hasta": hasta.isoformat(),
            "dias": (hasta - desde).days + 1, "semanas": ofrecer.SEMANAS_DE_SUGERENCIA}
    slug = cliente_del_pedido(request).slug
    if not servicio.erp_conectado(slug):
        return {**base, "erp_conectado": False, "de": None, "reparto": None}
    try:
        con_siesa = siesa.conectado(slug)
    except Exception:
        con_siesa = False
    pl = pg._planograma(db, c)
    piezas, de = [], None
    if pl is not None and pl.borrador_en is not None:
        piezas, de = pg._piezas_de(db, pl, None), "borrador"
    elif pl is not None:
        vig, _e = pg._estados(servicio._versiones_por_planograma(db, [pl.id]).get(pl.id, []), _hoy())
        if vig is not None:
            vig_id = getattr(vig, "id", vig)
            piezas = db.query(PiezaDePlanograma).filter(PiezaDePlanograma.version_id == vig_id).all()
            de = "vigente"
    hoy_pb: dict[int, int] = {}
    for p in piezas:
        hoy_pb[p.destino_id] = hoy_pb.get(p.destino_id, 0) + int(p.puntos_basicos or 0)
    r = ofrecer.reparto(db, s, hoy_pb, con_siesa, medir, periodo=(desde, hasta)) if len(hoy_pb) >= 2 else None
    return {**base, "erp_conectado": True, "de": de, "medir": medir, "reparto": r,
            "productos": len(hoy_pb), "puntos_para_sugerir": ofrecer.PUNTOS_PARA_SUGERIR}


class SugerenciaIn(_Estricto):
    sede: str = Field(min_length=1, max_length=120)
    planograma_id: StrictInt = Field(ge=1)


def _codigo_de_la_sugerencia(db: Session, e: SugerenciaIn) -> str:
    from app.models.planogramas import Planograma

    pl = db.get(Planograma, e.planograma_id)
    if pl is None or pl.sede != e.sede.strip().upper():
        raise _error(404, "sin_planograma", "Ese planograma ya no está.")
    return (pl.codigo or pl.fixture_id).upper()


@router.post("/sugerencias/ahora-no")
def dejar_la_sugerencia(cuerpo: SugerenciaIn, request: Request, rol: str = Depends(require_admin),
                        db: Session = Depends(get_db)):
    """«Ahora no»: la sugerencia de esa cara se esconde hasta el mes que viene.
    No cambia ningún planograma ni avisa a nadie: queda en la bitácora y se
    deshace 10 minutos."""
    from app.services.ofrecer import mes_de_hoy

    codigo = _codigo_de_la_sugerencia(db, cuerpo)
    anotar(db, request, rol, "planograma.sugerencia_pospuesta", entidad="planograma", entidad_id=codigo,
           detalle=f"{codigo} · {mes_de_hoy()}")
    db.commit()
    return {"ok": True}


@router.post("/sugerencias/ahora-no/deshacer")
def deshacer_dejar_la_sugerencia(cuerpo: SugerenciaIn, request: Request, rol: str = Depends(require_admin),
                                 db: Session = Depends(get_db)):
    from app.services.corregir import _ultima, hace_menos_de_10
    from app.services.ofrecer import mes_de_hoy

    codigo = _codigo_de_la_sugerencia(db, cuerpo)
    ultima = _ultima(db, acciones=("planograma.sugerencia_pospuesta", "planograma.sugerencia_pospuesta_deshecha"),
                     entidad="planograma", entidad_id=codigo)
    if ultima is None or ultima.accion != "planograma.sugerencia_pospuesta":
        raise _error(409, "nada_que_deshacer", "No hay nada que deshacer de esa sugerencia.")
    if not hace_menos_de_10(ultima.at):
        raise _error(409, "ya_no", "Ya no se puede deshacer: pasaron más de 10 minutos.")
    anotar(db, request, rol, "planograma.sugerencia_pospuesta_deshecha", entidad="planograma", entidad_id=codigo,
           detalle=f"{codigo} · {mes_de_hoy()}")
    db.commit()
    return {"ok": True}
