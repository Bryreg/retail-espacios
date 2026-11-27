"""El chat de servicio al cliente de RECABRA (decisión del dueño, 2026-11-25).

Lo usa la dueña o el dueño del supermercado (membresía ``owner``) para hablar
con RECABRA —el comprobante de pago, una duda— y lo responde la operadora
desde la consola. La lógica vive en ``services/chat_de_servicio.py``.

Tres tablas NUEVAS del registro (la base por defecto): ``create_all()`` las
crea sin migración, igual que las del plan y las del cobro. Ninguna columna se
agrega a una tabla que ya existía. Se leen y escriben SÓLO con
``clientes.sesion_registro()`` y están clasificadas en ``TABLAS_DEL_REGISTRO``
(``services/traspaso.py``): ni se copian ni se vacían con los datos de negocio
de un supermercado.

**Son datos personales y, por los comprobantes, bancarios.** No son constancia
contable (eso son las cuentas de cobro y los pagos, que se registran aparte):
al BORRAR un supermercado se borran su conversación, sus mensajes y sus
adjuntos (``services/baja.py`` → ``chat_de_servicio.olvidar_cliente``). Y como
``pagos_en_linea``, la conversación cuelga del cliente por ``cliente_slug`` **y**
``cliente_creado`` (su marca de fundación): quien funde de nuevo el mismo código
no ve nada de la conversación de otro, aunque una fila hubiera quedado.

Los adjuntos van EN LA BASE (el disco de Render se borra en cada despliegue),
como las planometrías y las fotos. Uno por mensaje, PDF/JPG/PNG/WEBP de hasta
5 MB, con el tipo comprobado por los bytes del archivo y no por la extensión.

Quién escribió cada mensaje: ``autor`` (``cliente`` o ``recabra``). Del lado
del supermercado, ``usuario_id`` (el número de la cuenta, no el correo); del
lado de RECABRA, ``operadora`` (su correo, para la constancia interna: al
supermercado le llega «RECABRA», nunca quién).
"""
from datetime import datetime, timezone

from sqlalchemy import (
    Column, DateTime, ForeignKey, Integer, LargeBinary, String, Text, UniqueConstraint,
)

from app.database import Base

ESTADOS_DE_CONVERSACION = ("abierta", "resuelta")
AUTORES = ("cliente", "recabra")


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


class ConversacionDeServicio(Base):
    """La conversación de UN supermercado con RECABRA (una por fundación).

    ``leido_cliente_hasta`` y ``leido_recabra_hasta``: el id del último mensaje
    que vio cada lado; lo que viene después es «sin leer». ``correo_a_recabra_en``
    y ``correo_al_cliente_en``: cuándo salió el último aviso por correo en cada
    sentido (a lo sumo uno cada 30 minutos)."""

    __tablename__ = "conversaciones_de_servicio"
    __table_args__ = (
        UniqueConstraint("cliente_slug", "cliente_creado", name="uq_conversacion_de_servicio_cliente"),
    )

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    cliente_creado = Column(DateTime(timezone=True), nullable=True)
    estado = Column(String, nullable=False, default="abierta")  # abierta | resuelta
    creada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    ultimo_mensaje_en = Column(DateTime(timezone=True), nullable=True, index=True)
    resuelta_en = Column(DateTime(timezone=True), nullable=True)
    resuelta_por = Column(String, nullable=True)
    leido_cliente_hasta = Column(Integer, nullable=False, default=0)
    leido_recabra_hasta = Column(Integer, nullable=False, default=0)
    correo_a_recabra_en = Column(DateTime(timezone=True), nullable=True)
    correo_al_cliente_en = Column(DateTime(timezone=True), nullable=True)


class MensajeDeServicio(Base):
    """Un mensaje. ``factura_id``: la cuenta de cobro a la que va asociado (el
    comprobante desde Suscripción › «Cómo pagar»); sin clave foránea, como los
    pagos. ``cliente_slug`` se repite acá para el freno por hora y el borrado."""

    __tablename__ = "mensajes_de_servicio"

    id = Column(Integer, primary_key=True)
    conversacion_id = Column(
        Integer, ForeignKey("conversaciones_de_servicio.id", ondelete="CASCADE"), nullable=False, index=True,
    )
    cliente_slug = Column(String, nullable=False, index=True)
    autor = Column(String, nullable=False)  # cliente | recabra
    usuario_id = Column(Integer, nullable=True)
    operadora = Column(String, nullable=True)
    texto = Column(Text, nullable=False, default="")
    factura_id = Column(Integer, nullable=True)
    creado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora, index=True)


class AdjuntoDeServicio(Base):
    """El archivo de un mensaje (a lo sumo uno). ``datos`` no se carga al
    listar (``defer``): se sirve sólo por su ruta."""

    __tablename__ = "adjuntos_de_servicio"

    id = Column(Integer, primary_key=True)
    mensaje_id = Column(
        Integer, ForeignKey("mensajes_de_servicio.id", ondelete="CASCADE"), nullable=False, unique=True,
    )
    cliente_slug = Column(String, nullable=False, index=True)
    nombre = Column(String, nullable=False)
    tipo = Column(String, nullable=False)  # application/pdf | image/jpeg | image/png | image/webp
    tamano = Column(Integer, nullable=False)
    datos = Column(LargeBinary, nullable=False)
    creado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
