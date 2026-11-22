"""El detalle de una línea de la bitácora, como lo lee una persona.

Lo anotado se guarda como lo arma cada endpoint —«CENTRO-PUN-07 · Galletas Sol ·
2026-11-22→2027-02-21», «… · contrato 25», «3 general(es)»— y así se queda: es
la constancia, y lo que la lee por programa (Ajustes › Equipo busca el correo
al final, «Descargar mis datos» lo mismo) sigue leyendo ``detalle``. Para la
pantalla, el servidor arma AL LEER un ``texto`` aparte (``routers/bitacora.py``),
con las mismas reglas que el resto de la app (2026-11-22):

· el código de espacio, corto y como lo dicen Indicadores y Pendientes: sin la
  sede, con la cara de una góndola doble y la parte separadas por «·»
  (``CENTRO-GON-01-B-PC1`` → ``GON-01·B·PC1``, ``CENTRO-PUN-03-EN2`` →
  ``PUN-03·EN2``; la cara A sólo se nombra si el mueble tiene dos);
· las fechas, «22 nov 2026», y un período, «22 nov – 21 dic 2026» o, si cruza
  de año, con el año en las dos puntas («22 nov 2026 – 21 feb 2027»);
· sin números internos («· contrato 25»);
· plurales de verdad: «3 general(es)» → «3 generales», «1 sede(s)» → «1 sede».

Como se arma al leer, vale también para las líneas de antes.
"""
from __future__ import annotations

import re
from datetime import date

from app.services.layout_lookup import PlanoIndexado, caras_de, normalizar
from app.services.partes import partir_codigo

_MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

_ISO = r"\d{4}-\d{2}-\d{2}"
_RANGO = re.compile(rf"({_ISO})\s*(?:→|->)\s*({_ISO})")
_FECHA = re.compile(rf"\b({_ISO})\b")
_ID_DE_CONTRATO = re.compile(r"\s*·\s*contrato\s+#?\d+\b")
_PLURAL = re.compile(r"(\d+)?(\s*)([^\W\d_]+)\((e?s)\)")


def _fecha(iso: str) -> date | None:
    try:
        return date.fromisoformat(iso)
    except ValueError:
        return None


def fecha_legible(d: date) -> str:
    """``2026-12-01`` → «1 dic 2026» (``fechaCorta`` del navegador)."""
    return f"{d.day} {_MESES[d.month - 1]} {d.year:04d}"


def rango_legible(a: date, b: date) -> str:
    """«1 – 31 dic 2026», «22 nov – 21 dic 2026», «22 nov 2026 – 21 feb 2027»."""
    if a.year != b.year:
        return f"{fecha_legible(a)} – {fecha_legible(b)}"
    if a.month == b.month:
        return f"{a.day} – {b.day} {_MESES[b.month - 1]} {b.year:04d}"
    return f"{a.day} {_MESES[a.month - 1]} – {fecha_legible(b)}"


class Codigos:
    """Los muebles de las sedes, leídos UNA vez por pedido: para saber si una
    góndola tiene dos caras (y entonces la A se nombra)."""

    def __init__(self, plano: PlanoIndexado | None, sedes: list[str] | None = None):
        self._plano = plano
        nombres = set(sedes or []) | set(plano.sedes() if plano else [])
        # La sede más larga primero: «CENTRO NORTE» antes que «CENTRO».
        self._sedes = sorted({normalizar(s) for s in nombres if s and str(s).strip()}, key=len, reverse=True)
        self._patron = (
            re.compile(r"(?<![A-Z0-9-])(" + "|".join(re.escape(s) for s in self._sedes) + r")-([A-Z0-9][A-Z0-9-]*[A-Z0-9])")
            if self._sedes else None
        )

    def corto(self, sede: str, resto: str) -> str:
        """``(CENTRO, GON-01-B-PC1)`` → ``GON-01·B·PC1``."""
        p = partir_codigo(resto)
        doble = None
        if self._plano is not None:
            for f in self._plano.de_sede(sede):
                if normalizar(f.get("code")) == p.base:
                    doble = caras_de(f) == 2
                    break
        trozos = [p.base]
        if p.cara == "B" or doble:
            trozos.append(p.cara)
        if p.parte is not None:
            trozos.append(p.parte.sufijo)
        return "·".join(trozos)

    def reemplazar(self, texto: str) -> str:
        if self._patron is None:
            return texto
        return self._patron.sub(lambda m: self.corto(m.group(1), m.group(2)), texto)


def _plurales(texto: str) -> str:
    """«3 general(es)» → «3 generales»; «1 sede(s)» → «1 sede»; «2 contrato(s)
    vigente(s)» → «2 contratos vigentes». Sin número delante, el plural."""
    ultimo: list[int | None] = [None]

    def cambiar(m: re.Match) -> str:
        if m.group(1) is not None:
            ultimo[0] = int(m.group(1))
        n = ultimo[0]
        palabra = m.group(3) if n == 1 else m.group(3) + m.group(4)
        return f"{m.group(1) or ''}{m.group(2)}{palabra}"

    return _PLURAL.sub(cambiar, texto)


def texto_legible(detalle: str | None, codigos: Codigos | None = None) -> str | None:
    """El ``detalle`` de una línea, para leer en la pantalla."""
    if not detalle:
        return detalle
    t = _ID_DE_CONTRATO.sub("", detalle)
    if codigos is not None:
        t = codigos.reemplazar(t)

    def rango(m: re.Match) -> str:
        a, b = _fecha(m.group(1)), _fecha(m.group(2))
        return rango_legible(a, b) if a and b else m.group(0)

    t = _RANGO.sub(rango, t)
    t = _FECHA.sub(lambda m: fecha_legible(d) if (d := _fecha(m.group(1))) else m.group(0), t)
    return _plurales(t)
