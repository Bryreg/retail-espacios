"""El conector Siesa (2026-11-30, decisión del dueño): RECABRA LEE de Siesa Hub.

Siesa no llama sola a otras APIs, así que el dueño escribe en Ajustes › Cuenta ›
Integraciones las credenciales de Siesa Hub de su supermercado y RECABRA lee de
ahí los productos y las ventas y los deja en las MISMAS tablas de la API de
integración (``productos_del_erp``, ``ventas_del_erp``). Fase 1: sólo lectura.
La lógica vive en ``services/siesa.py``; las puertas, en ``routers/siesa.py``.

Dónde va cada cosa (clasificación de ``services/traspaso.py``):

* ``conexiones_siesa`` — **del REGISTRO**. Las credenciales van CIFRADAS
  (``LLAVE_DE_CREDENCIALES``) y en el registro, no en la base del cliente, por
  tres razones: (1) la vuelta de mantenimiento necesita saber qué
  supermercados están conectados sin abrir la base de cada uno; (2) la base del
  cliente sale en la copia de seguridad que el dueño descarga (``copia.py``) y
  las credenciales no deben viajar en ningún respaldo, ni cifradas; (3) se
  borran con el supermercado (``services/baja.py``) y con «Desconectar». Atada
  a ``cliente_slug`` + ``cliente_creado`` (la fundación, como las llaves): quien
  funde de nuevo el mismo código no hereda una conexión.
* Lo que RECABRA lee de Siesa es **dato del supermercado** y va en SU base
  (``TABLAS_DEL_CLIENTE``): los centros de operación, el emparejamiento de las
  sedes, los terceros proveedores, los ítems y sus extensiones (para cruzar las
  ventas), las compras de los últimos 12 meses por ítem y proveedor, las
  decisiones sobre los productos compartidos, los días ya leídos y el estado de
  la lectura (para reanudarla). Ninguna guarda credenciales.

Todas son tablas NUEVAS (las crea ``create_all``). Las columnas que se suman a
``productos_del_erp`` y ``ventas_del_erp`` (``origen`` y los componentes de la
venta) van en la migración ``0007_origen_siesa``.
"""
from datetime import datetime, timezone

from sqlalchemy import Column, Date, DateTime, Float, Integer, String, Text, UniqueConstraint

from app.database import Base


def _ahora() -> datetime:
    return datetime.now(timezone.utc)


class ConexionSiesa(Base):
    """La conexión de UN supermercado (una fundación) con su Siesa Hub.

    ``credenciales``: el JSON ``{client_id, conni_key, conni_token}`` cifrado
    con Fernet (``services/siesa.py``); nunca en claro. ``pista_*``: los últimos
    4 caracteres de cada una, lo único que vuelve al navegador. ``id_compania``
    va en claro: es el NIT de la compañía y la pantalla lo muestra entero."""

    __tablename__ = "conexiones_siesa"

    id = Column(Integer, primary_key=True)
    cliente_slug = Column(String, nullable=False, unique=True)
    cliente_creado = Column(DateTime(timezone=True), nullable=True)
    ambiente = Column(String, nullable=False)  # pruebas | produccion
    id_compania = Column(String, nullable=False)
    credenciales = Column(Text, nullable=False)
    pista_client_id = Column(String, nullable=False)
    pista_conni_key = Column(String, nullable=False)
    pista_conni_token = Column(String, nullable=False)
    razon_social = Column(String, nullable=True)
    conectada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    conectada_por = Column(Integer, nullable=True)  # usuario_id, sin correo
    cambiada_en = Column(DateTime(timezone=True), nullable=True)


class CentroDeOperacionSiesa(Base):
    """Un centro de operación de Siesa (``API_v2_CentrosOperacion``)."""

    __tablename__ = "siesa_centros"

    id = Column(Integer, primary_key=True)
    id_co = Column(String, nullable=False, unique=True)  # f285_id, hasta 3 caracteres
    descripcion = Column(String, nullable=True)
    activo = Column(Integer, nullable=False, default=1)
    leido_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)


class SedeSiesa(Base):
    """El emparejamiento: UNA sede de RECABRA con UN centro de operación (un
    centro no se usa en dos sedes). Sin fila, la sede no está emparejada y sus
    ventas no se leen. Se enlaza a la sede por su NOMBRE, como todo lo demás."""

    __tablename__ = "siesa_sedes"

    id = Column(Integer, primary_key=True)
    sede = Column(String, nullable=False, unique=True)
    id_co = Column(String, nullable=False, unique=True)
    emparejada_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)


class TerceroSiesa(Base):
    """Un tercero PROVEEDOR de Siesa (``API_v2_Terceros`` con
    ``f200_ind_proveedor = 1``): para reconocer el NIT del proveedor de un
    contrato y saber a quién se le compró un producto. Sólo el rowid, el NIT
    sin dígito de verificación y la razón social."""

    __tablename__ = "siesa_terceros"

    id = Column(Integer, primary_key=True)
    rowid = Column(Integer, nullable=False, unique=True)  # f200_rowid
    nit_normalizado = Column(String, nullable=False, index=True)
    razon_social = Column(String, nullable=True)


class ItemSiesa(Base):
    """Un ítem de Siesa (``API_v2_Items``): su rowid (con el que lo nombran las
    extensiones) y su Id (``f120_id``, el ID que ve la persona y el
    ``id_externo`` de ``productos_del_erp``)."""

    __tablename__ = "siesa_items"

    id = Column(Integer, primary_key=True)
    rowid = Column(Integer, nullable=False, unique=True)  # f120_rowid
    id_item = Column(String, nullable=False, index=True)  # f120_id


class ExtensionSiesa(Base):
    """Una extensión de ítem (``enterprise_mc_items_extensiones_v1``): las
    ventas y las compras nombran el ítem-extensión (``rowidItemExt``)."""

    __tablename__ = "siesa_extensiones"

    id = Column(Integer, primary_key=True)
    rowid = Column(Integer, nullable=False, unique=True)
    rowid_item = Column(Integer, nullable=False, index=True)


class CompraSiesa(Base):
    """A quién se le compró cada producto (``enterprise_c_acum_compras_v1``):
    por ítem y NIT del proveedor, la fecha de la última compra. ``nit`` es el
    NIT sin dígito de verificación, o ``?<rowid>`` si el tercero no se pudo
    reconocer (cuenta como OTRO proveedor: nunca se supone que es el mismo)."""

    __tablename__ = "siesa_compras"
    __table_args__ = (UniqueConstraint("id_item", "nit", name="uq_siesa_compra"),)

    id = Column(Integer, primary_key=True)
    id_item = Column(String, nullable=False, index=True)
    nit = Column(String, nullable=False)
    ultima_compra = Column(Date, nullable=False)


class ProductoCompartido(Base):
    """La decisión de una persona sobre un producto comprado a más de un
    proveedor: ``cuenta`` (para el proveedor de ``nit``) o ``no_cuenta``.
    ``proveedores``: los NIT (separados por coma) a los que se le había
    comprado al decidir; si aparece uno nuevo, la decisión deja de valer y el
    producto vuelve a «por revisar» (no se borra: queda de constancia)."""

    __tablename__ = "productos_compartidos"

    id = Column(Integer, primary_key=True)
    id_item = Column(String, nullable=False, unique=True)
    decision = Column(String, nullable=False)  # cuenta | no_cuenta
    nit = Column(String, nullable=True)
    proveedores = Column(Text, nullable=False, default="")
    decidido_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    decidido_por = Column(String, nullable=True)  # el rol, como la bitácora


class DiaLeidoSiesa(Base):
    """Un día de ventas ya leído de un centro de operación (aunque no haya
    vendido nada): «Días con datos» sale de acá."""

    __tablename__ = "siesa_dias_leidos"
    __table_args__ = (UniqueConstraint("id_co", "fecha", name="uq_siesa_dia_leido"),)

    id = Column(Integer, primary_key=True)
    id_co = Column(String, nullable=False)
    fecha = Column(Date, nullable=False)
    leido_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)


class LecturaSiesa(Base):
    """El estado de la lectura de este supermercado (una sola fila): cuándo
    terminó la última, si quedó a medias (``cursor``, para reanudarla), el
    último error con palabras de persona y las marcas de agua de cada etapa
    (``marcas``, JSON). Vive en la base del cliente para que el avance de una
    página y los datos de esa página se guarden en la MISMA transacción."""

    __tablename__ = "siesa_lectura"

    id = Column(Integer, primary_key=True)
    marcas = Column(Text, nullable=False, default="{}")
    cursor = Column(Text, nullable=True)
    empezada_en = Column(DateTime(timezone=True), nullable=True)
    terminada_en = Column(DateTime(timezone=True), nullable=True)
    ultimo_dia_nocturno = Column(Date, nullable=True)
    error = Column(Text, nullable=True)
    error_en = Column(DateTime(timezone=True), nullable=True)
    compras_ok = Column(Integer, nullable=False, default=0)
    compras_error = Column(Text, nullable=True)
    productos_leidos = Column(Integer, nullable=True)
