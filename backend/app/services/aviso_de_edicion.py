"""Los correos de «Editar contrato»: «Contrato modificado», a TODOS y SIEMPRE
(decisión del dueño, 2026-10-22; ``services/editar_contrato.py``).

Salen después del commit, como los de Vender (``bulk_leases._avisar``), y por
los mismos caños: ``correo_configurado`` y ``send_mail_to_bg`` se llaman por
``bulk_leases`` para que una prueba los intercepte en un solo lugar.

· **Comercial** (el gerente y el administrador de la sede): «Contrato
  modificado — PUN-04 · POBLADO», una tabla «Antes | Ahora» con cada campo
  (lo que no cambió dice «igual») y quién lo cambió y cuándo. Con la plata
  entera.
· **El proveedor** (el correo del proveedor del contrato que queda): «Tu
  contrato cambió: PUN-04 — <supermercado>», «Hola, <proveedor>.» y la tabla
  «Antes | Ahora» sólo de lo suyo. Si
  el contrato pasó a OTRO proveedor, el nuevo recibe sólo lo de ahora (lo de
  antes era de otro) y el de antes no recibe nada: no se le cuenta a quién se
  le dio.
· **Montaje** (la mercaderista de la sede): «Contrato modificado — PUN-04 ·
  POBLADO», sin plata, con el espacio como lo escribe la app («PUN-03 · EN1»)
  y el enlace firmado de montaje del contrato que queda.
  Si ese contrato todavía espera su planometría (``montajes_pendientes``: uno
  nuevo de un reemplazo, o uno en su lugar que todavía no la tiene), su aviso
  espera como cualquier otro y sale al cargarla, con los datos de ese momento.
"""
from __future__ import annotations

from datetime import datetime, timezone
from html import escape

from fastapi import BackgroundTasks
from sqlalchemy.orm import Session

from app.clientes import Cliente
from app.fechas import ZONA_DEL_NEGOCIO
from app.models.models import SpaceLease, Supplier
from app.schemas.spaces import AvisosContrato
from app.services import reglas_participacion as reglas
from app.services.contacts import recipients_for
from app.services.editar_contrato import Editado, cambios
from app.services.layout_lookup import describe_location
from app.services.mailer import app_base_url, html_de_montaje
from app.services.cola_de_correos import encolar_correo
from app.services.montajes_pendientes import ids_pendientes


_GRIS = "#6b7280"
_TINTA = "#111827"
_CELDA = "padding:6px 12px;font-size:13px;vertical-align:top;"


def _tabla_antes_ahora(filas: list[tuple[str, str, str, bool]], con_antes: bool = True) -> str:
    """La tabla del dibujo aprobado: «Antes | Ahora», un renglón por campo. Lo
    que no cambió dice «igual» en «Ahora»; lo que cambió, lo de antes tachado y
    lo nuevo en negrita. ``con_antes=False`` (el proveedor nuevo de un contrato
    que pasó a otro): sólo «Ahora», porque lo de antes era de otro."""
    cabeza = (f'<tr><th style="{_CELDA}text-align:left;"></th>'
              + (f'<th style="{_CELDA}text-align:left;color:{_GRIS};font-weight:600;">Antes</th>' if con_antes else "")
              + f'<th style="{_CELDA}text-align:left;color:{_GRIS};font-weight:600;">Ahora</th></tr>')
    cuerpo = []
    for campo, antes, ahora, cambio in filas:
        celda_campo = f'<td style="{_CELDA}color:{_GRIS};white-space:nowrap;">{escape(campo)}</td>'
        if not con_antes:
            cuerpo.append(f"<tr>{celda_campo}"
                          f'<td style="{_CELDA}color:{_TINTA};font-weight:600;">{escape(ahora)}</td></tr>')
            continue
        if cambio:
            celda_antes = f'<td style="{_CELDA}color:{_GRIS};text-decoration:line-through;">{escape(antes)}</td>'
            celda_ahora = f'<td style="{_CELDA}color:{_TINTA};font-weight:600;">{escape(ahora)}</td>'
        else:
            celda_antes = f'<td style="{_CELDA}color:{_TINTA};">{escape(antes)}</td>'
            celda_ahora = f'<td style="{_CELDA}color:{_GRIS};">igual</td>'
        cuerpo.append(f"<tr>{celda_campo}{celda_antes}{celda_ahora}</tr>")
    return (f'<table style="border-collapse:collapse;width:100%;background:#f9fafb;border-radius:6px;">'
            f"{cabeza}{''.join(cuerpo)}</table>")


def _correo(titulo: str, intro: str, cuerpo: str, pie: str = "") -> str:
    """La misma carcasa de ``mailer.html_shell`` (el título, el papel, la
    firma), con una introducción y una tabla propia. ``titulo`` es TEXTO (se
    escapa acá); ``intro``, ``cuerpo`` y ``pie`` son HTML que quien llama ya
    escapó."""
    return (
        '<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;'
        'padding:24px;background:#ffffff;border:1px solid #e5e7eb;border-radius:8px;">'
        f'<h2 style="margin:0 0 12px;font-size:18px;color:{_TINTA};">{escape(titulo)}</h2>'
        f'<p style="margin:0 0 12px;font-size:14px;color:#374151;">{intro}</p>'
        f"{cuerpo}"
        + (f'<p style="margin:16px 0 0;font-size:13px;color:#374151;">{pie}</p>' if pie else "")
        + '<p style="margin:24px 0 0;font-size:11px;color:#9ca3af;">'
        "Mensaje automático del sistema de gestión de espacios — RECABRA.</p>"
        "</div>"
    )


def _cuando(dt: datetime) -> str:
    local = dt.astimezone(ZONA_DEL_NEGOCIO)
    return f"{reglas._fecha_corta(local.date())}, {local:%H:%M}"


def avisar_edicion(db: Session, background_tasks: BackgroundTasks, cliente: Cliente, hecho: Editado,
                   actor: str) -> AvisosContrato:
    """Un correo por rol. Devuelve a quién se encoló (lo ENCOLADO, no lo
    entregado), como Vender."""
    from app.routers import bulk_leases as bl
    from app.routers.montajes import fila_para_montar

    listo = bl.correo_configurado()
    encolados = AvisosContrato(smtp_listo=listo, comercial=[], montaje=[], proveedor=[])
    antes, despues = hecho.antes, hecho.despues
    if not despues:
        return encolados
    sede = despues[0].sede or antes.sede
    who = recipients_for(db, sede)
    filas = cambios(antes, despues)
    # El espacio como se lee («GON-02·A», «PUN-03·EN1»); de un porcentaje, su
    # cara (el `…-PC<n>` es un número interno).
    codigo = antes.nombre
    reemplazo = hecho.modo == "reemplazo"
    pendientes = ids_pendientes(db, [d.lease_id for d in despues])
    encolados.montaje_pendiente = sorted(pendientes)
    # La sede de ejemplo no manda un solo correo (2026-11-23).
    from app.services import sede_de_ejemplo

    if sede_de_ejemplo.es_de_ejemplo(db, sede):
        encolados.sede_de_ejemplo = True
        return encolados

    # ── Comercial ───────────────────────────────────────────────────────────
    if who["comercial"] and listo:
        encolados.comercial.extend(who["comercial"])
        asunto = f"Contrato modificado — {codigo} · {sede or 'sede'}"
        cuerpo = _tabla_antes_ahora(filas)
        cuerpo += (f'<p style="margin:12px 0 0;font-size:13px;color:#374151;">Lo cambió: '
                   f"<strong>{escape(actor or '—')}</strong> · {_cuando(datetime.now(timezone.utc))}</p>")
        pie = f"RECABRA · {escape(cliente.nombre)}."
        if reemplazo:
            nuevos = ("los del contrato nuevo se piden" if len(despues) == 1
                      else "los de los contratos nuevos se piden")
            pie = (f"El contrato anterior se cerró como <strong>reemplazado</strong> (no cancelado): su "
                   f"planometría y su montaje quedan con él, y {nuevos} en Pendientes. " + pie)
        encolar_correo(
            background_tasks, db, bl.send_mail_to_bg, who["comercial"], asunto,
            _correo(asunto, f"Se modificó un contrato de {escape(sede or 'la sede')}:", cuerpo, pie))

    # ── El proveedor: sólo lo suyo ──────────────────────────────────────────
    # Al correo del proveedor del contrato QUE QUEDA, y a ningún otro: si el
    # contrato pasó a otro proveedor, el de antes no recibe nada (no se le
    # cuenta a quién se le dio) y el correo del de antes nunca le llegó al
    # nuevo (``editar_contrato._sin_el_correo_del_anterior``).
    lease = db.get(SpaceLease, despues[0].lease_id)
    supplier: Supplier | None = lease.supplier if lease is not None else None
    if listo and supplier is not None and supplier.email:
        encolados.proveedor.append(supplier.email)
        mismo = antes.supplier_id == despues[0].supplier_id
        asunto = f"Tu contrato cambió: {codigo} — {cliente.nombre}"
        # Lo de antes era de otro proveedor: al nuevo, sólo lo de ahora.
        cuerpo = _tabla_antes_ahora(filas, con_antes=mismo)
        encolar_correo(
            background_tasks, db, bl.send_mail_to_bg, [supplier.email], asunto,
            _correo(asunto, f"Hola, {escape(supplier.name or despues[0].proveedor)}. Actualizamos tu contrato con "
                            f"{escape(cliente.nombre)}:", cuerpo,
                    f"Cualquier ajuste sobre lo acordado, comunícate con {escape(cliente.nombre)}."),
        )

    # ── Montaje: sin plata, con su enlace ───────────────────────────────────
    a_montar = [d for d in despues if d.lease_id not in pendientes]
    if who["montaje"] and listo and a_montar:
        encolados.montaje.extend(who["montaje"])
        asunto = f"Contrato modificado — {codigo} · {sede or 'sede'}"
        # Un bloque por espacio con un botón grande, como el aviso de montaje
        # (`mailer.html_de_montaje`): a 360 px la tabla de dos columnas quedaba
        # apretada y el enlace era una línea de texto.
        espacios: list[tuple[str, str, str]] = []
        for d in a_montar:
            fila = fila_para_montar(db, db.get(SpaceLease, d.lease_id))
            donde = describe_location(db, fila.codigo or "", fila.sede or sede)
            # El código como lo escribe la app («PUN-03 · EN1»), no con guion.
            espacios.append((
                escape(d.rotulo),
                (f"Dónde queda: {escape(donde)}<br>" if donde else "")
                + f"{escape(fila.proveedor or '')}{f' · {escape(fila.marca)}' if fila.marca else ''}<br>"
                + f"{escape(reglas._fecha_corta(d.desde))} → {escape(reglas._fecha_corta(d.hasta))}",
                bl._enlace_de_montaje(fila, cliente),
            ))
        pie = (f'Quien tenga cuenta en RECABRA también lo ve en <a href="{app_base_url()}/" '
               'style="color:#0369A1;">Montajes</a>.<br><br><span style="color:#94A3B8;font-size:12px;">'
               "Los enlaces son personales: no los reenvíes.</span>")
        encolar_correo(
            background_tasks, db, bl.send_mail_to_bg, who["montaje"], asunto,
            html_de_montaje(asunto, espacios, pie, intro="Cambió el contrato de un espacio que montas. Sin precios.",
                            boton="Abrir el montaje"))
    return encolados


# ─── El contrato ENTERO de un proveedor (2026-12-31) ─────────────────────────
# ``services/editar_contrato_entero.py``: varias ediciones de una vez, y UN
# correo por rol para todo el contrato, no uno por mueble. Se ARMA antes del
# commit (la bitácora dice a quién se avisó) y se ENCOLA después, como
# «Terminar contrato» (``aviso_de_fin.correos_de_varios`` / ``avisar_varios``).


def _bloque(titulo: str, tabla: str) -> str:
    return (f'<p style="margin:16px 0 6px;font-size:14px;color:{_TINTA};font-weight:600;">{escape(titulo)}</p>'
            f"{tabla}")


def _codigos(hechos: list[Editado]) -> str:
    """«GON-01·A, PUN-06 y PUN-04»."""
    cs = [h.antes.nombre for h in hechos]
    return cs[0] if len(cs) == 1 else f"{', '.join(cs[:-1])} y {cs[-1]}"


def armar_ediciones(db: Session, cliente: Cliente, hechos: list[Editado], actor: str) -> tuple[AvisosContrato, list, list[str]]:
    """Los correos de varias ediciones de un contrato: uno a comercial (antes →
    ahora de cada mueble, con la plata), uno a cada proveedor que queda con
    algún mueble (sólo lo suyo; a uno que recibe un mueble de otro, sólo lo de
    ahora de ese mueble) y uno a quien monta (sin plata, los que ya tienen su
    dibujo). Lo que sólo cambió cómo se lee el precio no se reenvía. Devuelve
    lo que se encolaría, los correos ``(para, asunto, html)`` y a quién se le
    avisa por su nombre (para la bitácora: nunca un correo); no manda nada."""
    from app.routers import bulk_leases as bl
    from app.routers.montajes import fila_para_montar
    from app.services import sede_de_ejemplo

    listo = bl.correo_configurado()
    encolados = AvisosContrato(smtp_listo=listo, comercial=[], montaje=[], proveedor=[])
    correos: list[tuple[list[str], str, str]] = []
    nombres: list[str] = []
    hechos = [h for h in hechos if h.despues and not h.sin_reenvio]
    if not hechos:
        return encolados, correos, nombres
    sede = hechos[0].despues[0].sede or hechos[0].antes.sede
    pendientes = ids_pendientes(db, [d.lease_id for h in hechos for d in h.despues])
    encolados.montaje_pendiente = sorted(pendientes)
    if sede_de_ejemplo.es_de_ejemplo(db, sede):
        encolados.sede_de_ejemplo = True
        return encolados, correos, nombres
    if not listo:
        return encolados, correos, nombres
    who = recipients_for(db, sede)
    codigos = _codigos(hechos)

    # ── Comercial: todo, con la plata ───────────────────────────────────────
    if who["comercial"]:
        encolados.comercial.extend(who["comercial"])
        nombres.append("comercial")
        asunto = f"Contrato modificado — {codigos} · {sede or 'sede'}"
        proveedor = hechos[0].antes.proveedor
        cuerpo = "".join(_bloque(h.antes.nombre, _tabla_antes_ahora(cambios(h.antes, h.despues))) for h in hechos)
        cuerpo += (f'<p style="margin:12px 0 0;font-size:13px;color:#374151;">Lo cambió: '
                   f"<strong>{escape(actor or '—')}</strong> · {_cuando(datetime.now(timezone.utc))}</p>")
        correos.append((list(who["comercial"]), asunto, _correo(
            asunto, f"Se modificó el contrato con {escape(proveedor or 'un proveedor')} en "
                    f"{escape(sede or 'la sede')}:", cuerpo, f"RECABRA · {escape(cliente.nombre)}.")))

    # ── Cada proveedor que queda con algún mueble: sólo lo suyo ─────────────
    por_proveedor: dict[int, tuple[Supplier, list[Editado]]] = {}
    for h in hechos:
        lease = db.get(SpaceLease, h.despues[0].lease_id)
        s = lease.supplier if lease is not None else None
        if s is None:
            continue
        por_proveedor.setdefault(s.id, (s, []))[1].append(h)
    for supplier, suyos in por_proveedor.values():
        if not supplier.email:
            continue
        encolados.proveedor.append(supplier.email)
        nombres.append(supplier.name or "el proveedor")
        cods = _codigos(suyos)
        asunto = f"Tu contrato cambió: {cods} — {cliente.nombre}"
        # De un mueble que era de otro, sólo lo de ahora: lo de antes era de otro.
        cuerpo = "".join(_bloque(h.antes.nombre, _tabla_antes_ahora(
            cambios(h.antes, h.despues), con_antes=h.antes.supplier_id == supplier.id)) for h in suyos)
        correos.append(([supplier.email], asunto, _correo(
            asunto, f"Hola, {escape(supplier.name or '')}. Actualizamos tu contrato con {escape(cliente.nombre)}:",
            cuerpo, f"Cualquier ajuste sobre lo acordado, comunícate con {escape(cliente.nombre)}.")))

    # ── Quien monta: sin plata, lo que ya tiene su dibujo ───────────────────
    a_montar = [d for h in hechos for d in h.despues if d.lease_id not in pendientes]
    if who["montaje"] and a_montar:
        encolados.montaje.extend(who["montaje"])
        nombres.append("quien monta")
        asunto = f"Contrato modificado — {_codigos([h for h in hechos if any(d in a_montar for d in h.despues)])} · {sede or 'sede'}"
        espacios: list[tuple[str, str, str]] = []
        for d in a_montar:
            fila = fila_para_montar(db, db.get(SpaceLease, d.lease_id))
            donde = describe_location(db, fila.codigo or "", fila.sede or sede)
            espacios.append((
                escape(d.rotulo),
                (f"Dónde queda: {escape(donde)}<br>" if donde else "")
                + f"{escape(fila.proveedor or '')}{f' · {escape(fila.marca)}' if fila.marca else ''}<br>"
                + f"{escape(reglas._fecha_corta(d.desde))} → {escape(reglas._fecha_corta(d.hasta))}",
                bl._enlace_de_montaje(fila, cliente),
            ))
        pie = (f'Quien tenga cuenta en RECABRA también lo ve en <a href="{app_base_url()}/" '
               'style="color:#0369A1;">Montajes</a>.<br><br><span style="color:#94A3B8;font-size:12px;">'
               "Los enlaces son personales: no los reenvíes.</span>")
        correos.append((list(who["montaje"]), asunto, html_de_montaje(
            asunto, espacios, pie, intro="Cambió el contrato de los espacios que montas. Sin precios.",
            boton="Abrir el montaje")))
    return encolados, correos, nombres


def encolar_ediciones(db: Session, background_tasks: BackgroundTasks, correos: list) -> None:
    """Después del commit: lo armado, a la cola de siempre."""
    from app.routers import bulk_leases as bl

    for para, asunto, html in correos:
        encolar_correo(background_tasks, db, bl.send_mail_to_bg, para, asunto, html)
