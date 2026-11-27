"""El NIT del proveedor (integración con el ERP del supermercado).

Revisión: 0005_nit_del_proveedor
Anterior: 0004_descuento_transferencia
Creada:   2026-11-26

SÓLO ADITIVO (`tests/test_migraciones.py` lo vigila): una columna que acepta
NULL, también puesta en el modelo (`models/models.py`, `Supplier.nit`).

· `suppliers.nit`: el NIT tal como se escribió («900.123.456-7»). Con él se
  cruzan las ventas que manda el ERP y se le ofrece al ERP lo que se le cobra
  a cada proveedor. Los proveedores de antes quedan sin NIT: la pantalla lo
  dice («Falta el NIT del proveedor») y no se le ofrece nada al ERP.

Las cuatro tablas de la integración son nuevas: las crea `create_all`.
"""
import sqlalchemy as sa

from app.migraciones import agregar_columna_si_falta

revision = "0005_nit_del_proveedor"
down_revision = "0004_descuento_transferencia"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agregar_columna_si_falta("suppliers", sa.Column("nit", sa.String(), nullable=True))


def downgrade() -> None:
    # Sólo aditivo: no se vuelve atrás borrando.
    pass
