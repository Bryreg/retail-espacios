"""La ficha del contrato (etapa 5 B del rediseño; dibujo aprobado, MAPA §3.2,
rondas 15 y 16): la ficha de **una venta**.

Cualquier línea de la venta abre la misma ficha. La línea se nombra con una
clave: ``c<id>`` un contrato (``space_leases``), ``r<id>`` un apartado de una
cara o una parte (``reservas_de_espacio``). Un contrato o un apartado de antes
de las ventas (etapa 4 B) no tiene venta: es una «venta de uno».

Lo que hay acá **sólo lee**, salvo ``terminar`` y ``reenviar`` (en el router),
que reusan lo de siempre:

· ``ficha``: las líneas de la venta, con su proveedor y su correo. **Sin
  plata**: lo que suma cada mueble lo pone la pantalla con las cuentas de
  siempre (las del Panel de ventas), para que la ficha y el panel digan lo
  mismo.
· ``correos``: qué salió por correo de cada contrato (venta × proveedor), a
  quién y cuándo, **sacado de la bitácora** (decisión del dueño, 23 dic 2026:
  no se guardan copias). «Ver el correo» se arma en el momento, con los datos
  de hoy, con las mismas palabras que usa ``bulk_leases._avisar``.

El id de una venta o de un contrato de otro supermercado no existe en esta
base: da 404, como todo.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.models.models import AuditEntry, LeaseFile, SpaceLease
from app.models.vender import LineaDeVenta, MontajePendiente, ReservaDeEspacio, Venta
from app.services import reservas as servicio_reservas
from app.services import sede_de_ejemplo
from app.services.catalogo_muebles import nombre_vigente
from app.services.layout_lookup import codigo_para_leer, describe_location
from app.services.ventas import venta_de

_CLAVE = re.compile(r"^([cr])(\d{1,12})$")


def _no_esta() -> HTTPException:
    return HTTPException(status_code=404, detail={"code": "sin_contrato", "message": "Ese contrato no existe."})


def clave_de(lease_id: Optional[int] = None, reserva_id: Optional[int] = None) -> str:
    return f"c{lease_id}" if lease_id is not None else f"r{reserva_id}"


@dataclass
class Linea:
    clave: str
    lease: Optional[SpaceLease] = None
    reserva: Optional[ReservaDeEspacio] = None

    @property
    def space(self):
        return self.lease.space if self.lease is not None else (self.reserva.space if self.reserva else None)

    @property
    def supplier(self):
        return self.lease.supplier if self.lease is not None else (self.reserva.supplier if self.reserva else None)


def _linea_de_reserva(db: Session, r: ReservaDeEspacio) -> Linea:
    """Una reserva ya confirmada por el camino de siempre sigue apuntando a la
    reserva (ESTADO, etapa 4 B): se lee su contrato."""
    if r.lease_id is not None:
        lease = db.get(SpaceLease, r.lease_id)
        if lease is not None:
            return Linea(clave_de(lease_id=lease.id), lease=lease)
    return Linea(clave_de(reserva_id=r.id), reserva=r)


def lineas_de(db: Session, clave: str) -> tuple[Optional[Venta], list[Linea]]:
    """La venta de esa línea y todas sus líneas (contratos y apartados de una
    cara o parte; los apartados de un % no tienen fila propia, como en el
    panel). 404 si la clave no es de esta base."""
    m = _CLAVE.match((clave or "").strip().lower())
    if not m:
        raise _no_esta()
    tipo, n = m.group(1), int(m.group(2))
    venta = None
    if tipo == "c":
        lease = db.get(SpaceLease, n)
        if lease is None:
            raise _no_esta()
        venta = venta_de(db, lease_id=n)
        if venta is None:
            r = db.query(ReservaDeEspacio).filter(ReservaDeEspacio.lease_id == n).first()
            venta = venta_de(db, reserva_id=r.id) if r is not None else None
        sola = Linea(clave_de(lease_id=n), lease=lease)
    else:
        r = db.get(ReservaDeEspacio, n)
        if r is None:
            raise _no_esta()
        venta = venta_de(db, reserva_id=n)
        sola = _linea_de_reserva(db, r)
    if venta is None:
        return None, [sola]
    lineas: list[Linea] = []
    vistas: set[str] = set()
    for ln in db.query(LineaDeVenta).filter(LineaDeVenta.venta_id == venta.id).order_by(LineaDeVenta.orden, LineaDeVenta.id):
        if ln.lease_id is not None:
            lease = db.get(SpaceLease, ln.lease_id)
            x = Linea(clave_de(lease_id=lease.id), lease=lease) if lease is not None else None
        elif ln.reserva_id is not None:
            r = db.get(ReservaDeEspacio, ln.reserva_id)
            x = _linea_de_reserva(db, r) if r is not None else None
        else:
            x = None  # el apartado de un %: sin fila propia
        if x is not None and x.clave not in vistas:
            vistas.add(x.clave)
            lineas.append(x)
    return venta, lineas


def _nombre(db: Session, space) -> tuple[str, str]:
    """(nombre, código como se lee): «Punta de góndola 4», «PUN-04»."""
    if space is None:
        return "", ""
    codigo = codigo_para_leer(db, space.code, space.sede or "")
    return (nombre_vigente(space.name) if space.name else codigo), codigo


def ficha(db: Session, clave: str) -> dict:
    venta, lineas = lineas_de(db, clave)
    sede = next(((x.space.sede or "") for x in lineas if x.space is not None), "")
    salida = []
    for x in lineas:
        nombre, codigo = _nombre(db, x.space)
        s = x.supplier
        if x.lease is not None:
            l = x.lease
            salida.append({
                "clave": x.clave, "lease_id": l.id, "reserva_id": None,
                "espacio": x.space.code if x.space else None, "space_id": x.space.id if x.space else None,
                "codigo": codigo, "nombre": nombre, "proveedor_id": l.supplier_id, "proveedor": s.name if s else None,
                "correo_proveedor": (s.email or None) if s else None, "marca": l.marca,
                "desde": l.start_date.isoformat(), "hasta": l.end_date.isoformat(), "vigente": bool(l.is_active),
            })
        else:
            r = x.reserva
            salida.append({
                "clave": x.clave, "lease_id": None, "reserva_id": r.id,
                "espacio": x.space.code if x.space else None, "space_id": x.space.id if x.space else None,
                "codigo": codigo, "nombre": nombre, "proveedor_id": r.supplier_id, "proveedor": s.name if s else None,
                "correo_proveedor": (s.email or r.correo or None) if s else r.correo, "marca": r.marca,
                "desde": r.desde.isoformat(), "hasta": r.hasta.isoformat(),
                "vigente": bool(servicio_reservas.es_viva(r)), "caduca": r.caduca.isoformat(),
            })
    return {
        "clave": lineas[0].clave if lineas else clave, "venta_id": venta.id if venta else None,
        "sede": sede, "sede_de_ejemplo": sede_de_ejemplo.es_de_ejemplo(db, sede),
        "lineas": salida,
    }


# ─── «Correos»: qué salió, a quién y cuándo ──────────────────────────────────

#: Lo que en la bitácora es firmar un contrato (y por eso salió «Contrato nuevo»).
FIRMAS = ("contrato.alta", "venta.alta", "reserva_espacio.confirmada", "participacion.contrato",
          "participacion.confirmada")


def _utc(t: Optional[datetime]) -> Optional[datetime]:
    if t is None:
        return None
    return t if t.tzinfo is not None else t.replace(tzinfo=timezone.utc)


def _de_la_bitacora(db: Session, venta: Optional[Venta], leases: list[SpaceLease]) -> list[AuditEntry]:
    """Lo anotado sobre la venta y sus contratos (y la reserva o el término de
    donde nació cada uno)."""
    ids = [str(l.id) for l in leases]
    reservas = [str(r.id) for r in db.query(ReservaDeEspacio).filter(
        ReservaDeEspacio.lease_id.in_([l.id for l in leases])).all()] if leases else []
    codigos = [l.space.code for l in leases if l.space is not None]
    filas = []
    if ids:
        filas += db.query(AuditEntry).filter(AuditEntry.entidad == "contrato", AuditEntry.entidad_id.in_(ids)).all()
    if reservas:
        filas += db.query(AuditEntry).filter(AuditEntry.entidad == "reserva", AuditEntry.entidad_id.in_(reservas)).all()
    if codigos:
        filas += db.query(AuditEntry).filter(AuditEntry.entidad == "participacion",
                                             AuditEntry.entidad_id.in_(codigos),
                                             AuditEntry.accion.in_(("participacion.contrato", "participacion.confirmada"))).all()
    if venta is not None:
        filas += db.query(AuditEntry).filter(AuditEntry.entidad == "venta", AuditEntry.entidad_id == str(venta.id)).all()
    return sorted({f.id: f for f in filas}.values(), key=lambda f: (_utc(f.at), f.id))


def _firma_de(lease: SpaceLease, venta: Optional[Venta], entradas: list[AuditEntry]) -> Optional[datetime]:
    """Cuándo se firmó ese contrato, según la bitácora (None: no quedó)."""
    for f in entradas:
        if f.accion not in FIRMAS:
            continue
        if (f.entidad == "contrato" and f.entidad_id == str(lease.id)) or f.entidad == "venta" \
                or (f.entidad == "reserva" and f"contrato {lease.id}" in (f.detalle or "")) \
                or (f.entidad == "participacion" and lease.space is not None and f.entidad_id == lease.space.code
                    and _utc(f.at).date() <= lease.start_date + timedelta(days=366)):
            return _utc(f.at)
    return None


def _plano(texto: str) -> str:
    """Lo que dice un renglón de correo, sin HTML (la vista se lee en la app)."""
    from html import unescape

    return unescape(re.sub(r"<[^>]+>", "", re.sub(r"<br\s*/?>", " · ", texto or ""))).strip()


def _filas_para_correo(db: Session, leases: list[SpaceLease]):
    from app.routers.montajes import fila_para_montar

    filas = []
    for l in leases:
        f = fila_para_montar(db, l)
        f.valor = l.monthly_rent
        f.correo = l.supplier.email if l.supplier else None
        filas.append(f)
    return filas


def vista_al_proveedor(db: Session, leases: list[SpaceLease], supermercado: str) -> dict:
    """La constancia al proveedor, con lo de hoy: lo mismo que arma
    ``bulk_leases._avisar`` para ese proveedor (sólo lo suyo)."""
    from app.services.condiciones import condiciones_de, texto_del_valor
    from app.services.mailer import fecha_de_correo

    filas = _filas_para_correo(db, leases)
    condiciones, cobros = condiciones_de(db, [f.lease_id for f in filas])
    n = len(filas)
    s = leases[0].supplier
    return {
        "para": [s.email] if s and s.email else [],
        "asunto": f"Confirmación de {n} espacio{'s' if n != 1 else ''}",
        "filas": [["Supermercado", supermercado]] + [
            [f"{f.codigo} — {f.nombre or ''}".strip(" —"),
             (f"{f.parte} · " if f.parte else "") + f"{fecha_de_correo(f.desde)} → {fecha_de_correo(f.hasta)} · "
             + texto_del_valor(f.valor, condiciones.get(f.lease_id), cobros.get(f.lease_id))]
            for f in filas],
        "pie": f"Cualquier ajuste sobre lo acordado, comunícate con {supermercado}.",
    }


def vista_a_comercial(db: Session, leases: list[SpaceLease], sede: str, supermercado: str, para: list[str]) -> dict:
    """El resumen a comercial (con precios: es interno), como ``_avisar``."""
    from app.services.condiciones import ETIQUETA_DEL_VALOR, condiciones_de, texto_del_total, texto_del_valor
    from app.services.mailer import fecha_de_correo

    filas = _filas_para_correo(db, leases)
    condiciones, cobros = condiciones_de(db, [f.lease_id for f in filas])
    n = len(filas)
    renglones = [[f"{f.codigo or ''} · {f.proveedor or ''}",
                  (f"{f.parte} · " if f.parte else "") + f"{fecha_de_correo(f.desde)} → {fecha_de_correo(f.hasta)} · "
                  + texto_del_valor(f.valor, condiciones.get(f.lease_id), cobros.get(f.lease_id))] for f in filas]
    total = texto_del_total([(f.valor, condiciones.get(f.lease_id), cobros.get(f.lease_id)) for f in filas])
    if total is not None:
        renglones.append([ETIQUETA_DEL_VALOR, total])
    return {
        "para": para,
        "asunto": f"{n} contrato{'s' if n != 1 else ''} nuevo{'s' if n != 1 else ''} — {sede or 'sede'}",
        "filas": renglones,
        "pie": f"Contratos de {supermercado}, recién guardados en RECABRA.",
    }


def vista_de_montaje(db: Session, lease: SpaceLease, sede: str, para: list[str]) -> dict:
    """El aviso de montaje de un mueble, sin precios (las palabras de
    ``_avisar``). Sin el enlace: es personal y no se muestra."""
    from app.services.mailer import fecha_de_correo

    f = _filas_para_correo(db, [lease])[0]
    donde = describe_location(db, f.codigo or "", f.sede or sede)
    return {
        "para": para,
        "asunto": f"1 espacio por montar — {sede or 'sede'}",
        "filas": [[codigo_para_leer(db, f.codigo or "", f.sede or sede),
                   " · ".join(x for x in (f.parte, f"Dónde queda: {donde}" if donde else None,
                                          f"{f.proveedor or ''}{f' · {f.marca}' if f.marca else ''}",
                                          f"desde el {fecha_de_correo(f.desde)}") if x)]],
        "pie": "Abrir la tarea: abre sin contraseña, solo esta tarea. La foto es obligatoria: es la prueba de que "
               "la exhibición quedó armada.",
        "sin_precios": True,
    }


def correos(db: Session, clave: str, supermercado: str) -> dict:
    """Por contrato (venta × proveedor): qué correo salió, a quién y cuándo."""
    from app.services.contacts import recipients_for
    from app.services.mailer import correo_configurado

    venta, lineas = lineas_de(db, clave)
    leases = [x.lease for x in lineas if x.lease is not None]
    sede = next(((x.space.sede or "") for x in lineas if x.space is not None), "")
    ejemplo = sede_de_ejemplo.es_de_ejemplo(db, sede)
    quienes = recipients_for(db, sede)
    entradas = _de_la_bitacora(db, venta, leases)
    por_proveedor: dict[int, list[Linea]] = {}
    for x in lineas:
        sid = x.lease.supplier_id if x.lease is not None else x.reserva.supplier_id
        por_proveedor.setdefault(sid, []).append(x)
    contratos = []
    primero = True
    for sid, xs in por_proveedor.items():
        suyos = [x.lease for x in xs if x.lease is not None]
        s = xs[0].supplier
        nombre_prov = s.name if s else "—"
        correo_prov = (s.email or "").strip() if s else ""
        ids = {str(l.id) for l in suyos}
        filas = []
        firmas = [t for t in (_firma_de(l, venta, entradas) for l in suyos) if t is not None]
        firma = min(firmas) if firmas else None
        if suyos:
            filas.append({
                "tipo": "proveedor", "que": "Contrato nuevo",
                "nota": "Solo su contrato" if correo_prov else "No salió: no tiene correo",
                "a_quien": nombre_prov, "direccion": [correo_prov] if correo_prov else [],
                "cuando": firma.isoformat() if firma else None, "salio": bool(correo_prov),
                "correo": vista_al_proveedor(db, suyos, supermercado) if correo_prov else None,
            })
            if primero and quienes["comercial"]:
                todos = [x.lease for x in lineas if x.lease is not None]
                filas.append({
                    "tipo": "comercial", "que": "Resumen de la venta", "nota": "Con precios: es interno",
                    "a_quien": f"Comercial de {sede}", "direccion": list(quienes["comercial"]),
                    "cuando": firma.isoformat() if firma else None, "salio": True,
                    "correo": vista_a_comercial(db, todos, sede, supermercado, list(quienes["comercial"])),
                })
                primero = False
        for f in entradas:
            if f.entidad != "contrato" or f.entidad_id not in ids:
                continue
            lease = next(l for l in suyos if str(l.id) == f.entidad_id)
            _, nombre = _nombre(db, lease.space)  # el código («PUN-04»): como se nombra en el panel
            if f.accion == "contrato.editado" and "sin reenvío" not in (f.detalle or ""):
                filas.append({"tipo": "cambio", "que": "Tu contrato cambió", "nota": "Solo su contrato",
                              "a_quien": nombre_prov, "direccion": [correo_prov] if correo_prov else [],
                              "cuando": _utc(f.at).isoformat(), "salio": bool(correo_prov), "correo": None,
                              "sin_vista": "Decía lo que cambió ese día, y RECABRA no guarda una copia: no se puede volver a armar."})
            elif f.accion == "venta.reenviada":
                filas.append({"tipo": "proveedor", "que": "Contrato reenviado", "nota": "Solo su contrato",
                              "a_quien": nombre_prov, "direccion": [correo_prov] if correo_prov else [],
                              "cuando": _utc(f.at).isoformat(), "salio": bool(correo_prov),
                              "correo": vista_al_proveedor(db, suyos, supermercado) if correo_prov else None})
            elif f.accion == "montaje.recordado":
                filas.append({"tipo": "recordar", "que": f"Recordatorio: el armado de la {nombre}", "nota": "Sin precios",
                              "a_quien": "Quien monta", "direccion": list(quienes["montaje"]),
                              "cuando": _utc(f.at).isoformat(), "salio": bool(quienes["montaje"]),
                              "correo": vista_de_montaje(db, lease, sede, list(quienes["montaje"]))})
            elif f.accion == "contrato.baja":
                filas.append({"tipo": "fin", "que": "Tu contrato terminó", "nota": "Solo lo suyo, sin el motivo",
                              "a_quien": nombre_prov, "direccion": [correo_prov] if correo_prov else [],
                              "cuando": _utc(f.at).isoformat(), "salio": bool(correo_prov), "correo": None,
                              "sin_vista": "Ese contrato ya terminó: el correo no se puede volver a armar."})
        # El aviso de montaje: uno por mueble, cuando dejó de esperar su dibujo.
        for l in suyos:
            if db.get(MontajePendiente, l.id) is not None:
                continue
            fl = _firma_de(l, venta, entradas)
            subido = (db.query(LeaseFile.uploaded_at).filter(LeaseFile.lease_id == l.id)
                      .order_by(LeaseFile.id.desc()).first())
            cuando = max([t for t in (fl, _utc(subido[0] if subido else None)) if t is not None], default=None)
            _, nombre = _nombre(db, l.space)
            filas.append({"tipo": "montaje", "que": f"Aviso de montaje: {nombre}", "nota": "Sin precios",
                          "a_quien": "Quien monta", "direccion": list(quienes["montaje"]),
                          "cuando": cuando.isoformat() if cuando else None, "salio": bool(quienes["montaje"]),
                          "lease_id": l.id, "correo": vista_de_montaje(db, l, sede, list(quienes["montaje"]))})
        filas.sort(key=lambda r: (r["cuando"] is None, r["cuando"] or ""))
        contratos.append({"proveedor_id": sid, "proveedor": nombre_prov,
                          "leases": [l.id for l in suyos], "filas": filas})
    return {"sede": sede, "sede_de_ejemplo": ejemplo, "correo_listo": correo_configurado(), "contratos": contratos}
