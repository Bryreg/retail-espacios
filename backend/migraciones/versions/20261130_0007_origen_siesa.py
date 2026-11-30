"""El conector Siesa: de dónde vino cada producto y cada venta (2026-11-30).

Revisión: 0007_origen_siesa
Anterior: 0006_version_retirada
Creada:   2026-11-30

SÓLO ADITIVO (`tests/test_migraciones.py` lo vigila): columnas que aceptan
NULL, también puestas en el modelo (`models/integracion.py`).

· `productos_del_erp.origen` y `ventas_del_erp.origen`: «siesa» si lo leyó
  RECABRA de Siesa Hub; NULL (lo de antes) si llegó por la API con llave. Un
  supermercado usa un solo camino a la vez, y lo que llegó por el otro no se
  borra: sólo no se mezcla.
· `ventas_del_erp.venta_bruta`, `descuentos`, `devoluciones`: los componentes de
  la venta de Siesa, para escribir la cuenta en el corte (sin impuestos).

Las tablas propias del conector son nuevas: las crea `create_all`.
"""
import sqlalchemy as sa

from app.migraciones import agregar_columna_si_falta

revision = "0007_origen_siesa"
down_revision = "0006_version_retirada"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agregar_columna_si_falta("productos_del_erp", sa.Column("origen", sa.String(), nullable=True))
    agregar_columna_si_falta("ventas_del_erp", sa.Column("origen", sa.String(), nullable=True))
    agregar_columna_si_falta("ventas_del_erp", sa.Column("venta_bruta", sa.Float(), nullable=True))
    agregar_columna_si_falta("ventas_del_erp", sa.Column("descuentos", sa.Float(), nullable=True))
    agregar_columna_si_falta("ventas_del_erp", sa.Column("devoluciones", sa.Float(), nullable=True))


def downgrade() -> None:
    # Sólo aditivo: no se vuelve atrás borrando.
    pass
