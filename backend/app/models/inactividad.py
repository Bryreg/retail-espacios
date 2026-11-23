"""El aviso previo al archivado de una cuenta sin uso (2026-11-23).

Tabla NUEVA del registro (la base por defecto): `create_all()` la crea sin
migración, como `models/plataforma.py`. Se lee y se escribe SÓLO con
`clientes.sesion_registro()` y está clasificada en `TABLAS_DEL_REGISTRO`
(`services/traspaso.py`).

Una fila por supermercado al que se le avisó que su cuenta se va a archivar por
falta de uso. No lleva correos ni nombres: a quién se le escribió sale, en el
momento, de las membresías de dueña. La lógica vive en
`services/cuentas_inactivas.py`, que está APAGADA por defecto.
"""
from datetime import datetime, timezone

from sqlalchemy import Column, Date, DateTime, Integer, String

from app.database import Base


class AvisoDeInactividad(Base):
    __tablename__ = "avisos_de_inactividad"

    id = Column(Integer, primary_key=True, index=True)
    cliente_slug = Column(String, nullable=False, unique=True, index=True)
    #: Cuándo salió el correo de aviso (sólo queda si salió).
    avisado_en = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=True)
    #: Desde qué día se puede archivar si nadie entró: el que dijo el correo.
    archivar_desde = Column(Date, nullable=True)
    #: Cuándo se archivó. Con esto puesto la fila es la constancia.
    archivado_en = Column(DateTime(timezone=True), nullable=True)
    #: No volver a avisar antes de este día (lo reactivó la operadora).
    no_antes_de = Column(Date, nullable=True)
