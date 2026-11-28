"""Retirar un planograma publicado (2026-11-28, decisión del dueño).

Revisión: 0006_version_retirada
Anterior: 0005_nit_del_proveedor
Creada:   2026-11-28

SÓLO ADITIVO (`tests/test_migraciones.py` lo vigila): dos columnas que aceptan
NULL, también puestas en el modelo (`models/planogramas.py`,
`VersionDePlanograma`).

· `versiones_de_planograma.retirada_en` / `retirada_por`: la versión se
  retiró («Retirar el planograma publicado»). No se borra: queda en
  «Versiones» y se puede volver a publicar; mientras tanto no rige, su guía no
  se le muestra a quien monta y la sede no la cuenta como en uso.
"""
import sqlalchemy as sa

from app.migraciones import agregar_columna_si_falta

revision = "0006_version_retirada"
down_revision = "0005_nit_del_proveedor"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agregar_columna_si_falta("versiones_de_planograma", sa.Column("retirada_en", sa.DateTime(timezone=True), nullable=True))
    agregar_columna_si_falta("versiones_de_planograma", sa.Column("retirada_por", sa.String(), nullable=True))


def downgrade() -> None:
    # Sólo aditivo: no se vuelve atrás borrando.
    pass
