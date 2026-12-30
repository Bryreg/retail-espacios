"""El Panel de planogramas (etapa 5 E del rediseño, 2026-12-28).

El dibujo aprobado (rama ``claude/que-esperamos-179747428832610``,
``features/usabilidad/prototipo/``, MAPA §5.1 y §5.2; ronda 16, dibujos 05, 06
y 16; ronda 18) cuenta **cada cara que lleva planograma** y la pone en UNA
columna: Te toca a ti, Esperando a otros o Todo bien. Acá se arma, con lo que
ya existe, lo que necesita cada cara: su etapa, su versión, el último aviso de
quien monta y la última revisión. La columna la decide el navegador
(``PanelDePlanogramas/planogramas.ts``), con esta etapa.

**Qué caras llevan planograma** (decisión 4 del dueño, ronda 19): las de los
muebles con la marca «Lleva planograma» de Diseñar el plano
(``layout_lookup.lleva_planograma``: sin marca escrita, lo que **no se vende**,
como antes de que la marca existiera) y **cualquier cara que ya tenga uno** (un
borrador, o una versión que rige o va a regir), aunque no esté marcada.

**Datos por corregir** (§5.2, ronda 16): «Producto que el ERP ya no trae» (un
producto del planograma que el ERP dio de baja; sólo con el ERP conectado) y
«Planograma de una cara que ya no lleva planograma» (su versión sigue
publicada pero la cara ya no está: el mueble se borró, perdió su cara B o su
tipo ya no tiene una cara para planificar; o alguien le quitó la marca «Lleva
planograma» al mueble, ronda 19).

Todo es de administración y ninguna función hace commit. La base no cambia:
lo que el dibujo guarda aparte («Dejarlo») queda en la bitácora.
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Optional

from sqlalchemy.orm import Session

from app.fechas import ZONA_DEL_NEGOCIO, hoy
from app.models.planogramas import (
    Destino, FotoDeGuia, PiezaDePlanograma, Planograma, VersionDePlanograma,
)
from app.services import planogramas as pg
from app.services import supervision_planogramas as sup
from app.services.layout_lookup import (
    PlanoIndexado, caras_de, desmarcado_de_planograma, lleva_planograma, normalizar,
)
from app.services.catalogo_muebles import nombre_vigente
from app.services.participaciones import _armar_cara, _error, _iso

#: Lo que no le avisa a nadie se deshace durante estos minutos (decisión 1 del dueño).
MINUTOS_PARA_DESHACER = 10


def _utc(d: datetime) -> datetime:
    return d if d.tzinfo is not None else d.replace(tzinfo=timezone.utc)


def _dia(d: Optional[datetime]):
    """El día de Colombia de un instante guardado."""
    return _utc(d).astimezone(ZONA_DEL_NEGOCIO).date() if d is not None else None


def _versiones_por_planograma(db: Session, ids: list[int]) -> dict[int, list[VersionDePlanograma]]:
    fuera: dict[int, list[VersionDePlanograma]] = {}
    for v in (db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id.in_(ids or [-1]))
              .order_by(VersionDePlanograma.id).all()):
        fuera.setdefault(v.planograma_id, []).append(v)
    return fuera


def etapa_de(montaje: Optional[str], vigente: bool, programada: bool, borrador: bool) -> str:
    """La etapa de la cara, como la del dibujo (``ETAPAS_P``): ``revisar``
    (llegó la foto), ``nosepudo``, ``borrador``, ``corregir`` (se pidió
    corregir), ``armar`` (rige y nadie avisó), ``publicado`` (todavía no rige),
    ``bien`` (armado igual a la guía) o ``sin`` (todavía no tiene planograma).
    Lo que te toca a ti manda sobre lo que espera a otros."""
    if vigente:
        if montaje == "por_revisar":
            return "revisar"
        if montaje == "no_se_pudo":
            return "nosepudo"
    if borrador:
        return "borrador"
    if vigente:
        if montaje == "no_coincide":
            return "corregir"
        if montaje == "sin_montar":
            return "armar"
    if programada:
        return "publicado"
    if vigente:
        return "bien"
    return "sin"


def caras_del_panel(db: Session, sede: str) -> list[dict]:
    """Cada cara de la sede que lleva planograma, con su etapa y lo que la
    tarjeta, la tabla y «Revisar el armado» necesitan. Sin plata ni contratos."""
    s = normalizar(sede)
    dia = hoy()
    plano = PlanoIndexado(db)
    pls = {(pl.fixture_id, pl.cara): pl for pl in db.query(Planograma).filter(Planograma.sede == s).all()}
    por_planograma = _versiones_por_planograma(db, [p.id for p in pls.values()])
    filas = []
    for f in plano.de_sede(s):
        for letra in (("A", "B") if caras_de(f) == 2 else ("A",)):
            cara = _armar_cara(s, f, letra)
            if cara.superficie is None:
                continue
            pl = pls.get((str(f.get("id")), letra))
            versiones = por_planograma.get(pl.id, []) if pl is not None else []
            vigente, estados = pg._estados(versiones, dia)
            programada = min((v for v in versiones if estados[v.id] == "programada"), key=lambda v: v.rige_desde,
                             default=None)
            borrador = pl is not None and pl.borrador_en is not None
            if not lleva_planograma(f) and not (borrador or vigente is not None or programada is not None):
                continue
            filas.append((cara, f, pl, vigente, programada, borrador))
    avisos, revisiones = sup._ultimos(db, [v.id for *_x, v, _p, _b in filas if v is not None])
    fuera = []
    for cara, f, pl, vigente, programada, borrador in filas:
        aviso = avisos.get(vigente.id) if vigente is not None else None
        rev = revisiones.get(vigente.id) if vigente is not None else None
        montaje = sup.estado_de(aviso, rev, "vigente") if vigente is not None else None
        etapa = etapa_de(montaje, vigente is not None, programada is not None, borrador)
        # La versión de la que se habla: la que rige; si no, la que va a regir.
        version = vigente or programada
        fotos: list[int] = []
        if etapa == "revisar" and vigente is not None:
            q = db.query(FotoDeGuia.id).filter(FotoDeGuia.version_id == vigente.id)
            if rev is not None:
                q = q.filter(FotoDeGuia.subida_en > rev.revisada_en)
            fotos = [x for (x,) in q.order_by(FotoDeGuia.id.desc()).all()]
        if etapa == "borrador":
            piezas = pg._piezas_de(db, pl, None)
            desde = _dia(pl.borrador_en)
        elif version is not None:
            piezas = pg._piezas_de(db, pl, version.id)
            desde = version.rige_desde
        else:
            piezas, desde = [], None
        productos = len(piezas)
        # Desde cuándo espera lo que espera: el armado, desde que rige; lo que
        # se pidió corregir, desde la revisión.
        espera_desde = None
        if etapa == "armar" and vigente is not None:
            espera_desde = vigente.rige_desde
        elif etapa == "corregir" and rev is not None:
            espera_desde = _dia(rev.revisada_en)
        fuera.append({
            "fixture_id": str(f.get("id")), "cara": cara.letra, "caras": caras_de(f),
            "codigo": normalizar(f.get("code")) or cara.corto, "codigo_cara": cara.codigo,
            "tipo": nombre_vigente(f.get("label")) or None, "tipo_de_mueble": f.get("type"),
            "comercializable": cara.comercializable, "etapa": etapa, "montaje": montaje,
            "version": ({"id": version.id, "numero": version.numero, "rige_desde": version.rige_desde,
                         "estado": "vigente" if version is vigente else "programada"} if version is not None else None),
            "programada": ({"id": programada.id, "numero": programada.numero, "rige_desde": programada.rige_desde}
                           if programada is not None else None),
            "borrador": borrador, "borrador_en": _iso(pl.borrador_en) if borrador else None,
            "productos": productos, "destinos": pg._nombres_de_destinos(db, piezas), "desde": desde, "espera_desde": espera_desde,
            "aviso": sup.aviso_out(aviso) if sup._aviso_es_posterior(aviso, rev) else None,
            "revision": sup.revision_out(rev) if rev is not None and montaje in ("no_coincide", "coincide") else None,
            "fotos": fotos,
        })
    return fuera


# ─── Datos por corregir (§5.2) ────────────────────────────────────────────────


def erp_conectado(slug: str) -> bool:
    """Con el ERP conectado: la integración encendida y, del supermercado, Siesa
    conectado o una llave viva de la API. Sin eso no hay catálogo que mire si
    un producto dejó de llegar."""
    from app.services import integracion_erp, siesa

    if not integracion_erp.encendido():
        return False
    try:
        return siesa.conectado(slug) or bool(integracion_erp.listar_llaves(slug))
    except Exception:
        return False


def _dejados(db: Session) -> dict[tuple[str, str], int]:
    """Lo que alguien decidió «Dejarlo» (y no deshizo): por cara y producto.
    Vive en la bitácora: la base no cambia."""
    from app.models.models import AuditEntry

    cuenta: dict[tuple[str, str], int] = {}
    for a in (db.query(AuditEntry)
              .filter(AuditEntry.accion.in_(("planograma.producto_dejado", "planograma.producto_dejado_deshecho")))
              .order_by(AuditEntry.id).all()):
        partes = (a.detalle or "").split(" · ")
        if len(partes) < 2:
            continue
        clave = ((a.entidad_id or "").upper(), partes[1].strip())
        cuenta[clave] = cuenta.get(clave, 0) + (1 if a.accion == "planograma.producto_dejado" else -1)
    return cuenta


def _productos_que_el_erp_ya_no_trae(db: Session, s: str, slug: str) -> list[dict]:
    from app.models.integracion import ProductoDelErp
    from app.services import integracion_erp, siesa

    plano = PlanoIndexado(db)
    pls = db.query(Planograma).filter(Planograma.sede == s).order_by(Planograma.id).all()
    if not pls:
        return []
    por_planograma = _versiones_por_planograma(db, [p.id for p in pls])
    dia = hoy()
    usados: dict[tuple[int, int], dict] = {}
    for pl in pls:
        try:
            cara = pg.resolver(db, s, pl.fixture_id, pl.cara, plano)
        except Exception:
            continue
        versiones = por_planograma.get(pl.id, [])
        _vig, estados = pg._estados(versiones, dia)
        vivas = {v.id for v in versiones if estados.get(v.id) in ("vigente", "programada")}
        q = db.query(PiezaDePlanograma).filter(PiezaDePlanograma.planograma_id == pl.id)
        for p in q.all():
            en_borrador = p.version_id is None and pl.borrador_en is not None
            if not (en_borrador or p.version_id in vivas):
                continue
            u = usados.setdefault((pl.id, p.destino_id), {"pl": pl, "cara": cara, "destino_id": p.destino_id,
                                                          "en_borrador": False, "publicado": False, "foto": None})
            u["en_borrador"] = u["en_borrador"] or en_borrador
            if p.version_id is not None:
                u["publicado"] = True
                if p.foto_json:
                    u["foto"] = json.loads(p.foto_json)
    if not usados:
        return []
    destinos = {d.id: d for d in db.query(Destino).filter(Destino.id.in_({k[1] for k in usados})).all()}
    codigos: dict[tuple[int, int], str] = {}
    for k, u in usados.items():
        d = destinos.get(k[1])
        cod = (d.codigo_externo if d is not None else None) or (u["foto"] or {}).get("codigo_externo")
        if cod:
            codigos[k] = str(cod).strip()
    if not codigos:
        return []
    con_siesa = siesa.conectado(slug)
    bajas = {p.id_externo: p for p in db.query(ProductoDelErp)
             .filter(integracion_erp.filtro_de_origen(ProductoDelErp.origen, con_siesa),
                     ProductoDelErp.id_externo.in_(set(codigos.values())), ProductoDelErp.activo.is_(False)).all()}
    dejados = _dejados(db)
    fuera = []
    for k, cod in codigos.items():
        p = bajas.get(cod)
        if p is None:
            continue
        u = usados[k]
        if dejados.get((u["cara"].codigo.upper(), cod), 0) > 0:
            continue
        d = destinos.get(k[1])
        desde = _dia(p.actualizado_en)
        f = u["cara"].fixture or {}
        fuera.append({
            "id": f"erp-{u['pl'].id}-{k[1]}", "caso": "producto_del_erp",
            "producto": p.nombre or (d.nombre if d is not None else cod), "codigo_externo": cod,
            "destino_id": k[1], "fixture_id": u["pl"].fixture_id, "cara": u["pl"].cara, "caras": caras_de(f),
            "codigo": normalizar(f.get("code")), "codigo_cara": u["cara"].codigo,
            "dias": (dia - desde).days if desde else None, "en_borrador": u["en_borrador"], "publicado": u["publicado"],
        })
    fuera.sort(key=lambda x: (x["codigo_cara"], x["producto"]))
    return fuera


def _caras_que_ya_no_llevan(db: Session, s: str) -> list[dict]:
    """Un planograma que rige (o va a regir) en una cara que ya no está: el
    mueble se borró del plano, perdió su cara B o su tipo ya no tiene una cara
    para planificar. Nadie lo ve (ni la lista ni la guía), pero sigue publicado.
    También el de un mueble al que alguien le quitó la marca «Lleva
    planograma» (``desmarcada``, ronda 19): sigue en el panel, pero ya no
    debería llevarlo; se retira o se vuelve a marcar."""
    plano = PlanoIndexado(db)
    pls = db.query(Planograma).filter(Planograma.sede == s).order_by(Planograma.id).all()
    por_planograma = _versiones_por_planograma(db, [p.id for p in pls])
    dia = hoy()
    muebles = {str(f.get("id")): f for f in plano.de_sede(s)}
    fuera = []
    for pl in pls:
        versiones = por_planograma.get(pl.id, [])
        _vig, estados = pg._estados(versiones, dia)
        vivas = [v for v in versiones if estados.get(v.id) in ("vigente", "programada")]
        if not vivas:
            continue
        f = muebles.get(str(pl.fixture_id))
        if f is None:
            motivo = "sin_mueble"
        elif pl.cara == "B" and caras_de(f) != 2:
            motivo = "sin_cara_b"
        elif _armar_cara(s, f, pl.cara).superficie is None:
            motivo = "sin_superficie"
        elif desmarcado_de_planograma(f):
            motivo = "desmarcada"
        else:
            continue
        corto = (pl.codigo or "").upper()
        if corto.startswith(f"{s}-"):
            corto = corto[len(s) + 1:]
        fuera.append({
            "id": f"cara-{pl.id}", "caso": "cara_sin_planograma", "planograma_id": pl.id, "motivo": motivo,
            # El mueble, para «Volver a marcarla» (lo abre en Diseñar el plano); None si se borró.
            "fixture_id": str(pl.fixture_id) if f is not None else None,
            "codigo": corto or pl.fixture_id, "codigo_cara": (pl.codigo or "").upper() or None,
            "tipo": (nombre_vigente(f.get("label")) or None) if f is not None else None,
            "versiones": [v.numero for v in vivas],
        })
    return fuera


def por_corregir(db: Session, sede: str, slug: str) -> dict:
    s = normalizar(sede)
    conectado = erp_conectado(slug)
    casos = (_productos_que_el_erp_ya_no_trae(db, s, slug) if conectado else []) + _caras_que_ya_no_llevan(db, s)
    return {"sede": s, "erp_conectado": conectado, "casos": casos}


# ─── Lo que escribe (sin commit) ──────────────────────────────────────────────


def _reciente(desde: Optional[datetime]) -> bool:
    return desde is not None and datetime.now(timezone.utc) - _utc(desde) <= timedelta(minutes=MINUTOS_PARA_DESHACER)


def quitar_del_borrador(db: Session, sede: str, fixture_id: str, letra: str, destino_id: int, actor: str) -> tuple:
    """«Quitarlo del borrador»: el producto sale del borrador de la cara. Si la
    cara no tenía borrador, se arma con lo de la versión que rige (como al
    retirar) y sin ese producto: lo que está armado en la tienda no cambia
    hasta publicar. Devuelve (cara, nuevo, pb)."""
    cara = pg.resolver(db, sede, fixture_id, letra)
    pl = pg._planograma(db, cara)
    if pl is None:
        raise _error(404, "sin_planograma", "Esta cara no tiene planograma.")
    nuevo = pl.borrador_en is None
    if nuevo:
        versiones = db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id == pl.id).all()
        vigente, estados = pg._estados(versiones, hoy())
        base = vigente or min((v for v in versiones if estados.get(v.id) == "programada"),
                              key=lambda v: v.rige_desde, default=None)
        if base is None:
            raise _error(409, "sin_publicado", "Esta cara no tiene un planograma que rija.")
        for k, p in enumerate(pg._piezas_de(db, pl, base.id)):
            db.add(PiezaDePlanograma(planograma_id=pl.id, version_id=None, destino_id=p.destino_id,
                                     puntos_basicos=p.puntos_basicos, vertices_json=p.vertices_json, orden=k))
        pl.borrador_en, pl.borrador_por = datetime.now(timezone.utc), actor
        db.flush()
    piezas = [p for p in pg._piezas_de(db, pl, None) if p.destino_id == destino_id]
    if not piezas:
        if nuevo:
            raise _error(409, "sin_producto", "Ese producto ya no está en el planograma de esta cara.")
        raise _error(409, "sin_producto", "Ese producto ya no está en el borrador.")
    pb = sum(p.puntos_basicos for p in piezas)
    for p in piezas:
        db.delete(p)
    pl.version = (pl.version or 0) + 1
    pl.actualizado_en, pl.actualizado_por = datetime.now(timezone.utc), actor
    db.flush()
    return cara, nuevo, pb


def deshacer_quitar(db: Session, sede: str, fixture_id: str, letra: str, destino_id: int, nuevo: bool,
                    pb: int, actor: str):
    """Lo contrario de «Quitarlo del borrador»: si el borrador lo armó esa
    acción, se descarta; si no, el producto vuelve con su parte (en el lugar de
    la versión que rige, si ahí estaba; si no, sin ubicar)."""
    cara = pg.resolver(db, sede, fixture_id, letra)
    pl = pg._planograma(db, cara)
    if pl is None or pl.borrador_en is None:
        raise _error(409, "ya_cambio", "El borrador ya cambió: ábrelo para ver cómo quedó.")
    if nuevo:
        for p in pg._piezas_de(db, pl, None):
            db.delete(p)
        pl.borrador_en, pl.borrador_por = None, None
    else:
        if any(p.destino_id == destino_id for p in pg._piezas_de(db, pl, None)):
            raise _error(409, "ya_esta", "Ese producto ya volvió al borrador.")
        versiones = db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id == pl.id).all()
        vigente, _e = pg._estados(versiones, hoy())
        de_la_vigente = [p for p in (pg._piezas_de(db, pl, vigente.id) if vigente is not None else [])
                         if p.destino_id == destino_id]
        orden = len(pg._piezas_de(db, pl, None))
        if de_la_vigente:
            for k, p in enumerate(de_la_vigente):
                db.add(PiezaDePlanograma(planograma_id=pl.id, version_id=None, destino_id=destino_id,
                                         puntos_basicos=p.puntos_basicos, vertices_json=p.vertices_json, orden=orden + k))
        else:
            db.add(PiezaDePlanograma(planograma_id=pl.id, version_id=None, destino_id=destino_id,
                                     puntos_basicos=max(1, min(10000, pb or 1)), vertices_json=None, orden=orden))
    pl.version = (pl.version or 0) + 1
    pl.actualizado_en, pl.actualizado_por = datetime.now(timezone.utc), actor
    db.flush()
    return cara


def retirar_el_de_una_cara_que_ya_no_esta(db: Session, planograma_id: int, sede: str, actor: str) -> tuple:
    """«Retirar el planograma» de §5.2: las versiones que rigen o van a regir
    dejan de regir (no se borran), como «Retirar el planograma publicado», pero
    sin resolver la cara, que ya no existe. Devuelve (planograma, números)."""
    pl = db.get(Planograma, planograma_id)
    s = normalizar(sede)
    if pl is None or pl.sede != s:
        raise _error(404, "sin_planograma", "Ese planograma no existe.")
    if not any(c["planograma_id"] == pl.id for c in _caras_que_ya_no_llevan(db, s)):
        raise _error(409, "sigue_en_el_plano", "La cara de ese planograma sigue en el plano: retíralo desde Planogramas.")
    versiones = db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id == pl.id).all()
    _vig, estados = pg._estados(versiones, hoy())
    vivas = [v for v in versiones if estados.get(v.id) in ("vigente", "programada")]
    ahora = datetime.now(timezone.utc)
    for v in vivas:
        v.retirada_en, v.retirada_por = ahora, actor
    pl.actualizado_en, pl.actualizado_por = ahora, actor
    db.flush()
    return pl, sorted(v.numero for v in vivas)


def deshacer_el_retiro(db: Session, planograma_id: int, sede: str, actor: str) -> tuple:
    """Vuelven a regir las versiones que se retiraron juntas hace 10 minutos o
    menos (las de la última vez)."""
    pl = db.get(Planograma, planograma_id)
    if pl is None or pl.sede != normalizar(sede):
        raise _error(404, "sin_planograma", "Ese planograma no existe.")
    versiones = [v for v in db.query(VersionDePlanograma).filter(VersionDePlanograma.planograma_id == pl.id).all()
                 if v.retirada_en is not None]
    if not versiones:
        raise _error(409, "ya_cambio", "No hay nada retirado que deshacer.")
    ultima = max(_utc(v.retirada_en) for v in versiones)
    if not _reciente(ultima):
        raise _error(409, "tarde", f"Pasaron más de {MINUTOS_PARA_DESHACER} minutos: ya no se puede deshacer.")
    juntas = [v for v in versiones if abs((_utc(v.retirada_en) - ultima).total_seconds()) < 1]
    for v in juntas:
        v.retirada_en, v.retirada_por = None, None
    pl.actualizado_en, pl.actualizado_por = datetime.now(timezone.utc), actor
    db.flush()
    return pl, sorted(v.numero for v in juntas)


def deshacer_armado_bien(db: Session, version_id: int, actor: str):
    """El «Deshacer» de «Armado bien»: la última revisión de esa versión, si
    dijo «coincide», es de hace 10 minutos o menos y nadie volvió a avisar
    después. Vuelve a «Foto por revisar» (o a como estaba)."""
    from app.models.planogramas import RevisionDePlanograma

    from app.services import guia as guia_servicio

    v, pl = guia_servicio.version_o_404(db, version_id)
    avisos, revisiones = sup._ultimos(db, [version_id])
    r, a = revisiones.get(version_id), avisos.get(version_id)
    if r is None or r.resultado != "coincide":
        raise _error(409, "ya_cambio", "La última revisión de esta cara ya no es «Armado bien».")
    if sup._aviso_es_posterior(a, r):
        raise _error(409, "ya_cambio", "Quien monta volvió a avisar después: mira «Revisar el armado».")
    if not _reciente(r.revisada_en):
        raise _error(409, "tarde", f"Pasaron más de {MINUTOS_PARA_DESHACER} minutos: ya no se puede deshacer.")
    db.query(RevisionDePlanograma).filter(RevisionDePlanograma.id == r.id).delete()
    db.flush()
    return v, pl


def ya_recordado_hoy(db: Session, codigo_cara: str) -> bool:
    from app.models.models import AuditEntry

    inicio = datetime.combine(hoy(), datetime.min.time(), tzinfo=ZONA_DEL_NEGOCIO).astimezone(timezone.utc)
    q = db.query(AuditEntry).filter(AuditEntry.accion == "planograma.recordado",
                                    AuditEntry.entidad_id == codigo_cara.upper())
    for a in q.order_by(AuditEntry.id.desc()).limit(20).all():
        if _utc(a.at) >= inicio:
            return True
    return False
