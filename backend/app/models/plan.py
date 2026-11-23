"""El plan de cada supermercado: gratis o pago (2026-11-23).

Decisión del dueño para el lanzamiento comercial: **gratis es todo menos
contratos y reservas** —el plano, los muebles, las tarifas, las temporadas, el
equipo, los planogramas y una sede de ejemplo para recorrer—; al querer hacer
un contrato o una reserva, el supermercado pasa al plan pago.

Tres tablas NUEVAS del registro (la base por defecto): ``create_all()`` las crea
sin migración, igual que ``estados_cliente`` y las del cobro. Ninguna columna se
agrega a una tabla que ya existía. Se leen y escriben SÓLO con
``clientes.sesion_registro()`` y están clasificadas en ``TABLAS_DEL_REGISTRO``
(``services/traspaso.py``).

**FILA AUSENTE en ``planes_cliente`` = plan completo (pago).** Galerías y todo
cliente que ya existía quedan como estaban, sin backfill: la única puerta que
escribe ``gratis`` es el alta self-service (``routers/alta.py``), y de ahí en
más sólo ``services/plan.py``.

No se mezcla con el estado de cuenta (``estados_cliente``: activo, gracia, sólo
lectura, suspendido), que sigue siendo de la cobranza: el plan dice QUÉ se
puede hacer; el estado de cuenta, si se está al día.
"""
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Index, Integer, String, text

from app.database import Base

PLANES = ("gratis", "pago")
#: Quién puede cambiar un plan: el alta (nace gratis), la operadora desde la
#: consola o, el día que se conecte, la pasarela de pagos (su webhook).
ORIGENES_DE_PLAN = ("alta", "operadora", "pasarela")
ESTADOS_DE_SOLICITUD = ("pendiente", "atendida", "descartada")


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


class PlanDeCliente(Base):
    """El plan de UN cliente, hoy. Sin fila = plan completo.

    Se borra con el cliente (``services/plan.olvidar_cliente``): quien funde de
    nuevo el mismo slug nace gratis por el alta, no hereda el plan de otro.
    """

    __tablename__ = "planes_cliente"

    slug = Column(String, primary_key=True)
    plan = Column(String, nullable=False)  # gratis | pago
    cambiado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    # El correo de la operadora, ``sistema:alta`` o ``sistema:pasarela``.
    cambiado_por = Column(String, nullable=False)


class CambioDePlan(Base):
    """El historial: ``planes_cliente`` guarda sólo el último; esto, todos.

    ``referencia_pago`` es lo que identifica el pago que activó el plan: hoy la
    referencia de la transferencia que escribe la operadora; mañana, el id de la
    transacción de la pasarela (y con ``origen = "pasarela"`` es lo que vuelve
    idempotente a un webhook que llega dos veces). Se borra con el cliente.
    """

    __tablename__ = "cambios_de_plan"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    de = Column(String, nullable=False)
    a = Column(String, nullable=False)
    motivo = Column(String, nullable=False)
    actor = Column(String, nullable=False)
    origen = Column(String, nullable=False)  # alta | operadora | pasarela
    referencia_pago = Column(String, nullable=True, index=True)
    en = Column(DateTime(timezone=True), nullable=False, default=_ahora, index=True)


class SolicitudDeActivacion(Base):
    """«Pedir la activación»: el dueño de un supermercado en plan gratis avisa
    que quiere pasar al plan pago.

    Una sola PENDIENTE por cliente (el índice único parcial de abajo, como el
    de las cuentas de cobro vivas): tocar el botón dos veces, o dos dueños a la
    vez, no manda dos correos ni deja dos filas. Lleva el correo de quien la pidió —dato
    personal: entra en la exportación y en la anonimización de una persona, que
    recorren las columnas de texto de las tablas del registro
    (``services/titulares.py``)—. Se borra con el cliente.
    """

    __tablename__ = "solicitudes_de_activacion"
    __table_args__ = (
        Index(
            "uq_solicitud_de_activacion_pendiente", "cliente_slug", unique=True,
            sqlite_where=text("estado = 'pendiente'"),
            postgresql_where=text("estado = 'pendiente'"),
        ),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    usuario_id = Column(Integer, nullable=True)
    email = Column(String, nullable=False)
    estado = Column(String, nullable=False, default="pendiente")  # pendiente | atendida | descartada
    creada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora, index=True)
    atendida_en = Column(DateTime(timezone=True), nullable=True)
    atendida_por = Column(String, nullable=True)
