"""Los avisos de quien monta (ronda 17 del rediseño, aprobada por el dueño).

Quien monta ve en la tienda algo que no es de una tarea suya y le avisa a
quien administra desde su pantalla: un proveedor quiere un espacio, algo pasa
en un espacio libre (tiene producto de alguien, está dañado, lo usa la tienda)
o el plano no coincide con la tienda. Los avisos se ven SOLO en el panel de
quien administra; no mandan correo.

Una tabla NUEVA en la base del supermercado (``create_all`` la crea sin
migración, como ``ventas`` y ``lineas_de_venta`` en la etapa 4 B). Ninguna
tabla ni columna que ya existía cambia (``test_t22``). No cuelga de ninguna
por clave foránea: el espacio se nombra por su código completo
(``EJEMPLO-PUN-06``) y la sede por su nombre, como ``mount_confirmations``.

No lleva plata. La foto, si la hay, vive en la fila (``foto``), como las de la
guía de montaje (``fotos_de_guia``): el disco de Render se borra.

``estado``:

· ``por_ver``: lo mandó quien monta y nadie lo miró.
· ``descartado``: quien administra lo descartó (quien monta lee «Lo vio quien
  administra»).
· ``fuera``: quien administra sacó el espacio de venta desde el aviso.

Lo vendido, apartado o registrado después del aviso no se guarda: se deduce al
leer (con ``ultimo_contrato`` y ``ultima_reserva``; ``services/avisos_de_quien_monta.py``), así que no hay que tocar Vender.
``antes`` guarda el estado de antes de la última acción, para su «Deshacer».
"""
from datetime import datetime, timezone

from sqlalchemy import Column, DateTime, Index, Integer, LargeBinary, String, Text

from app.database import Base

#: Qué avisa quien monta.
TIPOS_DE_AVISO = ("quiere", "puesto", "plano")
#: «Algo pasa en un espacio libre»: qué pasa.
QUE_PASA_EN_EL_ESPACIO = ("producto", "danado", "tienda")
#: «El plano no coincide con la tienda»: qué pasa.
QUE_PASA_EN_EL_PLANO = ("falta", "sobra", "lugar", "codigo")
ESTADOS_DE_AVISO = ("por_ver", "descartado", "fuera")


def _ahora():
    return datetime.now(timezone.utc)


class AvisoDeQuienMonta(Base):
    __tablename__ = "avisos_de_quien_monta"
    __table_args__ = (
        Index("ix_avisos_de_quien_monta_sede", "sede", "estado"),
        {"sqlite_autoincrement": True},
    )

    id = Column(Integer, primary_key=True)
    sede = Column(String, nullable=False)
    tipo = Column(String, nullable=False)                 # TIPOS_DE_AVISO
    que = Column(String, nullable=True)                   # QUE_PASA_EN_EL_ESPACIO / _EN_EL_PLANO
    espacio = Column(String, nullable=False)              # código completo: «EJEMPLO-PUN-06» (o «cerca de» en el plano)
    proveedor = Column(String, nullable=True)             # «¿Quién lo quiere?» / «¿De quién es el producto?», como se tecleó
    nota = Column(Text, nullable=True)
    foto = Column(LargeBinary, nullable=True)
    foto_tipo = Column(String, nullable=True)
    autor_id = Column(Integer, nullable=True)             # la cuenta de quien avisó (None con la clave compartida)
    autor = Column(String, nullable=True)                 # su nombre o su correo, para leer
    creado_en = Column(DateTime(timezone=True), nullable=False, default=_ahora)
    estado = Column(String, nullable=False, default="por_ver")   # ESTADOS_DE_AVISO
    antes = Column(String, nullable=True)                 # el estado de antes de la última acción
    resuelto_en = Column(DateTime(timezone=True), nullable=True)
    resuelto_por = Column(String, nullable=True)
    # El último contrato y la última reserva de la base al llegar el aviso: lo
    # vendido, registrado o apartado DESPUÉS (con un id mayor) en ese espacio
    # lo cierra solo. Sin fecha de alta en `space_leases`, así se sabe sin
    # tocar esa tabla.
    ultimo_contrato = Column(Integer, nullable=True)
    ultima_reserva = Column(Integer, nullable=True)
