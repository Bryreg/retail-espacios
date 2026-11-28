"""El cobro por sede (decisión del dueño, 2026-11-27): qué sedes están en el
plan de cada supermercado, mes por mes, y la cuenta que RECABRA propone cada mes.

Cuatro tablas NUEVAS del registro (las crea ``create_all``, sin migración), en
``TABLAS_DEL_REGISTRO`` (``services/traspaso.py``): son de la plataforma, como
la suscripción y los pagos; ni se copian ni se vacían. Se leen y escriben SÓLO
con ``clientes.sesion_registro()``. Todo vive detrás de ``COBRO_POR_SEDE``
(``services/cobro_por_sede.py``): apagado, nadie las lee.

**La identidad de una sede es (supermercado, NOMBRE en mayúsculas).** El modelo
no tiene un id de sede que dure: ``layout_snapshots.id`` sobrevive a un
renombre pero NO a la papelera (restaurar crea otra fila) y en SQLite un id
borrado se puede volver a dar. Por eso: renombrar mueve las filas del nombre
viejo al nuevo (``renombrar``), mandar a la papelera las marca (no cuentan) y
restaurarla las desmarca; una sede nueva que se llame como una que está en la
papelera NO hereda lo pagado (las filas siguen marcadas).

Las filas de un cliente borrado se conservan (constancia de lo cobrado) y no
le llegan a quien funde el mismo código: toda lectura filtra por la fecha de
fundación (``creado_en >= clientes.creado``).
"""
from datetime import datetime, timezone

from sqlalchemy import BigInteger, Boolean, Column, DateTime, Index, Integer, String, Text, text

from app.database import Base

ORIGENES_DE_SEDE = ("al_encender", "cuenta", "activacion", "agregada", "operadora")
MEDIOS_DE_SEDE = ("en_linea", "transferencia", "cotizacion")
ESTADOS_DE_SOLICITUD_DE_SEDE = ("pendiente", "atendida", "descartada")
ESTADOS_DE_CUENTA_PROPUESTA = ("propuesta", "emitida", "sin_cobro", "descartada")


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


class ReglaDeCobroPorSede(Base):
    """Si a UN cliente se le cobra por sede. Sin fila: se decide la primera vez
    que se pregunta (``cobro_por_sede.regla_de``) y queda escrita, para que un
    cambio posterior de la suscripción no lo cambie solo: lo cambia la operadora
    desde la consola, con motivo."""

    __tablename__ = "reglas_cobro_por_sede"

    slug = Column(String, primary_key=True)
    por_sede = Column(Boolean, nullable=False)
    origen = Column(String, nullable=False)  # automatico | operadora
    motivo = Column(String, nullable=True)
    cambiado_por = Column(String, nullable=False)
    cambiado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    # El primer mes que se rige por la regla: el de ese mes NO se cuenta (lo
    # que estaba en uso queda en el plan hasta fin de mes y entra en la cuenta
    # siguiente; nada se cobra hacia atrás).
    primer_periodo = Column(String, nullable=True)
    # Hay que dejar en el plan lo que hoy está en uso (al encender, con el
    # plan pago): lo hace el primer pedido del supermercado, que lee su base.
    sembrar_pendiente = Column(Boolean, nullable=False, default=False)
    sembrada_en = Column(DateTime(timezone=True), nullable=True)


class SedeDelPlan(Base):
    """Una sede en el plan de un supermercado durante UN mes (``periodo``
    «YYYY-MM», mes calendario). Entra por la cuenta del mes (``cuenta``), por
    agregarla y pagarla (``agregada``, ``activacion``), a mano por la operadora
    (``operadora``) o por estar en uso el día en que se encendió la regla
    (``al_encender``). Lo pagado de un mes no se devuelve."""

    __tablename__ = "sedes_del_plan"
    __table_args__ = (
        Index("ix_sedes_del_plan_cliente_periodo", "cliente_slug", "periodo"),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    nombre_sede = Column(String, nullable=False)
    periodo = Column(String, nullable=False)
    origen = Column(String, nullable=False)
    medio = Column(String, nullable=True)  # en_linea | transferencia | None
    mitad = Column(Boolean, nullable=False, default=False)  # agregada después del día 15: 50 %
    monto_cop = Column(BigInteger, nullable=True)  # lo pagado por agregarla (None si entró por la cuenta)
    referencia = Column(String, nullable=True)  # la transacción o la referencia del banco
    pago_en_linea_id = Column(Integer, nullable=True, unique=True)
    cuenta_id = Column(Integer, nullable=True, index=True)  # la cuenta propuesta que la trajo
    numero_cuenta = Column(String, nullable=True)  # la cuenta de cobro emitida afuera por lo pagado al agregarla
    en_papelera = Column(Boolean, nullable=False, default=False)
    creado_por = Column(String, nullable=False)
    creado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)


class SolicitudDeSede(Base):
    """El dueño pide agregar una sede: por transferencia (queda habilitada cuando
    RECABRA registra el pago), en línea (la referencia del intento de Wompi) o
    una cotización (más sedes de las que se cotizan). ``es_activacion``: la
    primera sede, la que activa el plan. Lleva el correo de quien la pidió
    (dato personal: lo recorren la exportación y la anonimización)."""

    __tablename__ = "solicitudes_de_sede"
    __table_args__ = {"sqlite_autoincrement": True}

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    nombre_sede = Column(String, nullable=False)
    periodo = Column(String, nullable=False)
    medio = Column(String, nullable=False)
    mitad = Column(Boolean, nullable=False, default=False)
    monto_cop = Column(BigInteger, nullable=True)
    referencia = Column(String, nullable=True, index=True)  # RCB-… del pago en línea
    es_activacion = Column(Boolean, nullable=False, default=False)
    usuario_id = Column(Integer, nullable=True)
    email = Column(String, nullable=True)
    estado = Column(String, nullable=False, default="pendiente")
    creada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora, index=True)
    atendida_en = Column(DateTime(timezone=True), nullable=True)
    atendida_por = Column(String, nullable=True)


class CuentaPropuesta(Base):
    """La cuenta de un mes que RECABRA arma al contar las sedes en uso: queda
    PROPUESTA (borrador) para que la operadora la emita afuera y la registre.
    Una viva por cliente y mes (las descartadas no cuentan). ``detalle`` es la
    lista por sede (JSON): nombre, contratos, reservas y planogramas."""

    __tablename__ = "cuentas_propuestas"
    __table_args__ = (
        Index(
            "uq_cuenta_propuesta_viva", "cliente_slug", "periodo", unique=True,
            sqlite_where=text("estado != 'descartada'"),
            postgresql_where=text("estado != 'descartada'"),
        ),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    suscripcion_id = Column(Integer, nullable=True)
    periodo = Column(String, nullable=False)
    contada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    contada_por = Column(String, nullable=False)
    sedes_dibujadas = Column(Integer, nullable=False, default=0)
    sedes_en_uso = Column(Integer, nullable=False, default=0)
    detalle = Column(Text, nullable=False, default="[]")
    valor_sede_en_linea_cop = Column(BigInteger, nullable=True)  # por sede, ya con el descuento por cantidad
    valor_sede_transferencia_cop = Column(BigInteger, nullable=False, default=0)
    descuento_pct = Column(Integer, nullable=False, default=0)  # el 20 % por cantidad, si corresponde
    total_cop = Column(BigInteger, nullable=False, default=0)
    descuento_transferencia_cop = Column(BigInteger, nullable=False, default=0)
    cotizar = Column(Boolean, nullable=False, default=False)
    estado = Column(String, nullable=False, default="propuesta")
    factura_id = Column(Integer, nullable=True, index=True)
    atendida_por = Column(String, nullable=True)
    atendida_en = Column(DateTime(timezone=True), nullable=True)


class ConteoPendiente(Base):
    """La cuenta de un mes que NO se pudo contar (la base del cliente no se
    leyó, un error): una fila por cliente y mes. Mientras falta, siguen
    valiendo las sedes del mes anterior —el sistema nunca corta solo— y el
    conteo se reintenta en cada vuelta; desde el día 2 la consola lo marca y
    sale UN correo a quienes operan (``avisado_en``). Se borra al contar."""

    __tablename__ = "conteos_pendientes"
    __table_args__ = (
        Index("uq_conteo_pendiente", "cliente_slug", "periodo", unique=True),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False)
    periodo = Column(String, nullable=False)
    error = Column(String, nullable=True)  # resumido, sin datos del cliente
    intentos = Column(Integer, nullable=False, default=0)
    primer_fallo_en = Column(DateTime(timezone=True), nullable=True)
    ultimo_fallo_en = Column(DateTime(timezone=True), nullable=True)
    avisado_en = Column(DateTime(timezone=True), nullable=True)
