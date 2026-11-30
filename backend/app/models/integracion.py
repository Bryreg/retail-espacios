"""La API de integración con el ERP del supermercado (2026-11-26).

RECABRA no se conecta a ningún ERP: **ofrece su propia API** (``/api/integracion/v1``)
y el ERP del supermercado —o quien lo integre— la llama con una llave que
genera el dueño en Ajustes › Cuenta › Integraciones. La lógica vive en
``services/integracion_erp.py``; las puertas, en ``routers/integracion.py``.

Cuatro tablas NUEVAS (``create_all`` las crea sin migración; ninguna columna se
agrega a una tabla que ya existía):

* ``llaves_de_integracion`` — **del REGISTRO** (``TABLAS_DEL_REGISTRO``). Hace
  falta saber de qué supermercado es la llave ANTES de abrir su base. Cuelga de
  ``cliente_slug`` **y** ``cliente_creado`` (la fundación, como el chat): quien
  funde de nuevo el mismo código no hereda llaves. Se guarda SÓLO el SHA-256 del
  secreto, nunca el secreto; para reconocerla, el prefijo visible y los últimos
  cuatro caracteres. Se borran al borrar el supermercado (``services/baja.py``).
* ``productos_del_erp``, ``ventas_del_erp`` y ``cobros_al_erp`` — **de la base
  del CLIENTE** (``TABLAS_DEL_CLIENTE``): son datos de su negocio y viajan con
  la copia de seguridad.
"""
from datetime import datetime, timezone

from sqlalchemy import Boolean, Column, Date, DateTime, Float, ForeignKey, Index, Integer, String, UniqueConstraint

from app.database import Base


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


class LlaveDeIntegracion(Base):
    """Una llave de la API de integración de UN supermercado (una fundación).

    ``hash``: SHA-256 en hexadecimal del secreto entero (``rcb_…``), único.
    ``prefijo``: lo que se muestra para reconocerla (``rcb_`` y los 6 primeros
    del secreto); ``ultimos``: sus últimos 4. ``revocada_en``: si está puesta,
    la llave ya no abre nada (no se borra: queda de constancia hasta que se
    borre el supermercado)."""

    __tablename__ = "llaves_de_integracion"

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, index=True)
    cliente_creado = Column(DateTime(timezone=True), nullable=True)
    nombre = Column(String, nullable=False)
    hash = Column(String, nullable=False, unique=True)
    prefijo = Column(String, nullable=False)
    ultimos = Column(String, nullable=False)
    creada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    creada_por = Column(Integer, nullable=True)  # usuario_id del dueño, sin correo
    ultimo_uso_en = Column(DateTime(timezone=True), nullable=True)
    revocada_en = Column(DateTime(timezone=True), nullable=True)
    revocada_por = Column(Integer, nullable=True)


class ProductoDelErp(Base):
    """El catálogo de productos que manda el ERP (``PUT /productos``).

    ``id_externo`` es el ID del producto en el ERP, como texto (conserva los
    ceros a la izquierda). ``activo`` en falso: el ERP lo dio de baja
    (``DELETE``); no se borra porque puede estar en un planograma.
    ``nit_proveedor``: tal como llegó; ``nit_normalizado``: sólo los dígitos,
    sin dígito de verificación, para cruzar."""

    __tablename__ = "productos_del_erp"

    id = Column(Integer, primary_key=True)
    id_externo = Column(String, nullable=False, unique=True)
    nombre = Column(String, nullable=False)
    codigo_barras = Column(String, nullable=True, index=True)
    categoria = Column(String, nullable=True)
    nit_proveedor = Column(String, nullable=True)
    nit_normalizado = Column(String, nullable=True, index=True)
    activo = Column(Boolean, nullable=False, default=True)
    creado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    actualizado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    # El conector Siesa (2026-11-30, migración 0007): «siesa» si lo leyó
    # RECABRA de Siesa Hub; NULL si llegó por la API con llave.
    origen = Column(String, nullable=True)


class VentaDelErp(Base):
    """Un renglón de ventas que manda el ERP (``PUT /ventas``).

    La clave es (sede, fecha, NIT normalizado, producto o vacío): volver a
    mandar el mismo renglón lo REEMPLAZA, no lo suma. ``id_producto`` vacío
    (``""``) es el total del proveedor en ese día y esa sede."""

    __tablename__ = "ventas_del_erp"
    __table_args__ = (
        UniqueConstraint("sede", "fecha", "nit_normalizado", "id_producto", name="uq_venta_del_erp"),
        Index("ix_ventas_del_erp_cruce", "sede", "nit_normalizado", "fecha"),
    )

    id = Column(Integer, primary_key=True)
    sede = Column(String, nullable=False)
    fecha = Column(Date, nullable=False)
    nit_proveedor = Column(String, nullable=False)
    nit_normalizado = Column(String, nullable=False)
    id_producto = Column(String, nullable=False, default="")
    valor_cop = Column(Float, nullable=False)
    unidades = Column(Float, nullable=True)
    recibido_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    llave = Column(String, nullable=True)  # el nombre de la llave que lo mandó
    # El conector Siesa (2026-11-30, migración 0007): «siesa» si lo leyó
    # RECABRA; NULL si llegó por la API. De Siesa, además, los componentes de
    # la cuenta (sin impuestos): ``valor_cop`` = ``venta_bruta`` −
    # ``descuentos`` − ``devoluciones`` (éstas, ya netas de su descuento).
    origen = Column(String, nullable=True)
    venta_bruta = Column(Float, nullable=True)
    descuentos = Column(Float, nullable=True)
    devoluciones = Column(Float, nullable=True)


class CobroAlErp(Base):
    """El estado de UN cobro (un contrato en un mes) que el ERP recogió.

    Sin fila, el cobro está ``pendiente``. El ERP contesta con
    ``POST /cobros/{id}/resultado``: ``registrado`` (con el número de su
    documento) o ``rechazado`` (con el motivo). ``valor_registrado`` es el valor
    que tenía el cobro cuando el ERP lo registró: si después cambia, el cobro
    sale marcado para revisar, nunca se cambia en silencio."""

    __tablename__ = "cobros_al_erp"
    __table_args__ = (UniqueConstraint("lease_id", "periodo", name="uq_cobro_al_erp"),)

    id = Column(Integer, primary_key=True)
    # Con su clave foránea: el borrado de la sede de ejemplo baja por ellas
    # (`services/sede_de_ejemplo.py`, `tests/test_sede_de_ejemplo.py`).
    lease_id = Column(Integer, ForeignKey("space_leases.id"), nullable=False, index=True)
    periodo = Column(String, nullable=False)  # AAAA-MM
    estado = Column(String, nullable=False)  # registrado | rechazado
    documento = Column(String, nullable=True)
    motivo = Column(String, nullable=True)
    valor_registrado = Column(Float, nullable=True)
    respondido_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    respondido_por = Column(String, nullable=True)  # el nombre de la llave
