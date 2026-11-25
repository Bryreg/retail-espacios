"""El descuento por transferencia de una cuenta de cobro (pago en línea con Wompi).

Revisión: 0004_descuento_transferencia
Anterior: 0003_invitacion_anulada
Creada:   2026-11-25

SÓLO ADITIVO (`tests/test_migraciones.py` lo vigila): dos columnas con
`server_default` 0, también puestas en los modelos (`models/cobro.py`).

· `facturas_cobro.descuento_transferencia_cop`: la cuenta de cobro va por el
  precio de lista —el de pagar en línea— y por transferencia queda saldada con
  esto menos. Las de antes quedan en 0: para ellas nada cambia.
· `pagos_cobro.descuento_cop`: el descuento que aplicó un pago por
  transferencia; cuenta como pagado, igual que una retención. 0 en los de antes.

La tabla `pagos_en_linea` es nueva: la crea `create_all`, como todas.
"""
import sqlalchemy as sa

from app.migraciones import agregar_columna_si_falta

revision = "0004_descuento_transferencia"
down_revision = "0003_invitacion_anulada"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agregar_columna_si_falta(
        "facturas_cobro",
        sa.Column("descuento_transferencia_cop", sa.BigInteger(), nullable=False, server_default=sa.text("0")),
    )
    agregar_columna_si_falta(
        "pagos_cobro",
        sa.Column("descuento_cop", sa.BigInteger(), nullable=False, server_default=sa.text("0")),
    )


def downgrade() -> None:
    # Sólo aditivo: no se vuelve atrás borrando.
    pass
