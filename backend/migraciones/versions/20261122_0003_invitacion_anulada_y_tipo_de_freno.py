"""La invitación anulada y el freno del reporte aparte del de las descargas.

Revisión: 0003_invitacion_anulada
Anterior: 0002_indices_de_contratos
Creada:   2026-11-22

SÓLO ADITIVO (`tests/test_migraciones.py` lo vigila): dos columnas que aceptan
NULL, también puestas en los modelos.

· `invitaciones.anulada_en`: una invitación cancelada desde Ajustes › Equipo, o
  reemplazada por una nueva al mismo correo, deja de servir. Antes no había cómo
  cancelarla, y reinvitar dejaba las dos vivas: el canje tomaba la primera
  (`routers/usuarios.py`, `routers/auth.py`). La fila queda, para que el enlace
  viejo diga qué pasó en vez de «no es válido».
· `export_attempts.tipo`: el reporte de transparencia cuenta aparte de las
  descargas (`routers/derechos.py`). NULL es una descarga, como todas las filas
  de antes.
"""
import sqlalchemy as sa

from app.migraciones import agregar_columna_si_falta

revision = "0003_invitacion_anulada"
down_revision = "0002_indices_de_contratos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    agregar_columna_si_falta("invitaciones", sa.Column("anulada_en", sa.DateTime(timezone=True), nullable=True))
    agregar_columna_si_falta("invitaciones", sa.Column("anulada_por", sa.String(), nullable=True))
    agregar_columna_si_falta("export_attempts", sa.Column("tipo", sa.String(), nullable=True))


def downgrade() -> None:
    # Sólo aditivo: no se vuelve atrás borrando. Un error se corrige con otra
    # migración hacia adelante.
    pass
