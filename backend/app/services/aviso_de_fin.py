"""«Terminar contrato»: a quién se le avisa por correo y qué dice cada correo.

Decisión del dueño (22 y 23 dic 2026; ronda 15 del dibujo, `png/ronda15/`): al
terminar (cancelar) un contrato se avisa por correo, y no hay «Deshacer».

· **Al proveedor, siempre**, con su correo: «Tu contrato terminó». Sólo con lo
  suyo —el espacio, lo firmado y el día en que termina—, **sin el motivo** (es
  interno: va a la bitácora) y **sin precios**.
· **A quien monta**, sin precios, sólo si ya le había llegado el armado (el
  contrato no está en ``montajes_pendientes``) y el contrato no terminó solo:
  «Retira la exhibición» si el último reporte que cuenta para el contrato dice
  «montado» (la regla de ``routers/montaje.py``: desde la víspera del
  arranque); si no, «Ya no tienes que armarla». Si nunca le llegó el armado, no
  le llega nada.
· La sede de ejemplo no manda un solo correo, como en todo lo demás.

Los correos se arman en ``correos_de`` y lo mismo se le muestra a quien termina
antes de confirmar (``GET /spaces/{id}/leases/{id}/terminar``): lo que se ve es
lo que sale. Se calcula ANTES de escribir la baja y se encola DESPUÉS del
commit, como todos los avisos (``cola_de_correos``).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime, time, timedelta, timezone
from html import escape
from typing import Callable, Optional

from sqlalchemy.orm import Session

from app.fechas import ZONA_DEL_NEGOCIO, fecha_corta, hoy
from app.models.models import MountConfirmation, SpaceLease
from app.models.vender import MontajePendiente
from app.services import sede_de_ejemplo
from app.services.catalogo_muebles import nombre_vigente
from app.services.cola_de_correos import encolar_correo
from app.services.contacts import recipients_for
from app.services.layout_lookup import codigo_para_leer, describe_location
from app.services.mailer import correo_configurado, html_shell

#: Lo que se le dice a quien monta.
QUE_HACER = {
    "retira": "Retira la exhibición",
    "no_armar": "Ya no tienes que armarla",
}


def _utc(t: datetime) -> datetime:
    """SQLite devuelve la hora sin huso; lo guardado es UTC."""
    return t if t.tzinfo is not None else t.replace(tzinfo=timezone.utc)


def que_le_toca_a_quien_monta(db: Session, lease: SpaceLease) -> Optional[str]:
    """``"retira"``, ``"no_armar"`` o ``None`` (no le llegó el armado, o el
    contrato ya terminó solo: no hay nada que decirle)."""
    if lease.end_date < hoy() or lease.space is None:
        return None
    if db.get(MontajePendiente, lease.id) is not None:
        return None  # el aviso de montaje todavía esperaba su planometría
    inicio = datetime.combine(lease.start_date - timedelta(days=1), time.min, tzinfo=ZONA_DEL_NEGOCIO)
    reportes = (
        db.query(MountConfirmation)
        .filter(MountConfirmation.space_code == lease.space.code, MountConfirmation.archivado_en.is_(None))
        .order_by(MountConfirmation.confirmado_en.desc(), MountConfirmation.id.desc())
    )
    ultimo = next((r for r in reportes if r.confirmado_en is not None and _utc(r.confirmado_en) >= inicio), None)
    return "retira" if ultimo is not None and ultimo.estado == "montado" else "no_armar"


@dataclass
class Correo:
    para: list[str]
    asunto: str
    filas: list[tuple[str, str]]
    pie: str

    def html(self) -> str:
        return html_shell(self.asunto, [(escape(a), escape(b)) for a, b in self.filas], escape(self.pie))

    def para_la_pantalla(self) -> dict:
        return {"para": self.para, "asunto": self.asunto, "filas": [list(f) for f in self.filas], "pie": self.pie}


@dataclass
class Avisos:
    """Lo que se mostró antes de confirmar y lo que sale después del commit."""
    sede_de_ejemplo: bool
    correo_listo: bool
    proveedor: Optional[str]
    proveedor_correo: Optional[str]
    quien_monta: Optional[str]          # QUE_HACER, o None
    quien_monta_correos: list[str] = field(default_factory=list)
    #: Por qué no le llega nada a quien monta: «sin_armado» (nunca le llegó el
    #: armado) o «sin_correos» (la sede no tiene a quién avisar de montaje).
    quien_monta_por_que_no: Optional[str] = None
    al_proveedor: Optional[Correo] = None
    a_quien_monta: Optional[Correo] = None

    def para_la_pantalla(self) -> dict:
        return {
            "sede_de_ejemplo": self.sede_de_ejemplo,
            "correo_listo": self.correo_listo,
            "termina": hoy().isoformat(),
            "proveedor": self.proveedor,
            "proveedor_correo": self.proveedor_correo,
            "quien_monta": self.quien_monta,
            "quien_monta_correos": self.quien_monta_correos,
            "quien_monta_por_que_no": self.quien_monta_por_que_no,
            "al_proveedor": self.al_proveedor.para_la_pantalla() if self.al_proveedor else None,
            "a_quien_monta": self.a_quien_monta.para_la_pantalla() if self.a_quien_monta else None,
        }


def correos_de(db: Session, lease: SpaceLease, supermercado: str) -> Avisos:
    """Los dos correos de terminar ``lease`` hoy, sin mandar nada."""
    space, supplier = lease.space, lease.supplier
    sede = (space.sede if space else "") or ""
    ejemplo = sede_de_ejemplo.es_de_ejemplo(db, sede)
    codigo = codigo_para_leer(db, space.code, sede) if space else ""
    nombre = nombre_vigente(space.name) if space and space.name else codigo
    espacio = f"{nombre} ({codigo})" if codigo and codigo != nombre else nombre
    dia = fecha_corta(hoy())
    correo_prov = (supplier.email or "").strip() if supplier else ""
    monta = que_le_toca_a_quien_monta(db, lease)
    a_montaje = recipients_for(db, sede)["montaje"] if monta else []
    av = Avisos(
        sede_de_ejemplo=ejemplo, correo_listo=correo_configurado(),
        proveedor=supplier.name if supplier else None, proveedor_correo=correo_prov or None,
        quien_monta=QUE_HACER[monta] if monta and a_montaje else None,
        quien_monta_correos=list(a_montaje) if monta else [],
        quien_monta_por_que_no=None if monta and a_montaje else ("sin_correos" if monta else "sin_armado"),
    )
    if correo_prov:
        av.al_proveedor = Correo(
            para=[correo_prov],
            asunto=f"Tu contrato terminó: {nombre} en {sede or supermercado}",
            filas=[
                ("Supermercado", supermercado),
                ("Proveedor", supplier.name),
                (espacio, f"firmado del {fecha_corta(lease.start_date)} al {fecha_corta(lease.end_date)}"),
                ("Termina", f"hoy, {dia}"),
            ],
            pie=("Desde hoy ese espacio ya no está a tu nombre. Si tienes una duda sobre lo acordado, "
                 f"responde este correo y le llega a {supermercado}."),
        )
    if monta and a_montaje:
        donde = describe_location(db, space.code, sede) if space else None
        que = "Retira la exhibición desde hoy." if monta == "retira" else "Ya no tienes que armarla."
        av.a_quien_monta = Correo(
            para=list(a_montaje),
            asunto=f"{QUE_HACER[monta] if monta == 'retira' else 'Ya no tienes que armar'}: {nombre}",
            filas=[("Espacio", espacio)] + ([("Dónde", donde)] if donde else [])
            + [("Proveedor", supplier.name if supplier else "—"), ("Qué hacer", que)],
            pie=f"El contrato terminó hoy, {dia}. El enlace de la tarea ya no abre.",
        )
    return av


def avisar(db: Session, background_tasks, av: Avisos, enviar: Optional[Callable] = None) -> dict:
    """Encola los correos ya armados (después del commit). Devuelve a quién."""
    hecho = {"proveedor": [], "montaje": [], "sede_de_ejemplo": av.sede_de_ejemplo}
    if av.sede_de_ejemplo or not av.correo_listo:
        return hecho
    for clave, correo in (("proveedor", av.al_proveedor), ("montaje", av.a_quien_monta)):
        if correo is None or not correo.para:
            continue
        encolar_correo(background_tasks, db, enviar, correo.para, correo.asunto, correo.html())
        hecho[clave] = list(correo.para)
    return hecho
