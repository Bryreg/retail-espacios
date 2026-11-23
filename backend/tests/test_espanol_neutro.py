"""El interior de la app va en ESPAÑOL NEUTRO (decisión del dueño, 2026-11-23):
de «tú», sin voseo («Tocá», «podés», «avisale») y sin regionalismos («acá»,
«plata»).

Hasta ese día el interior iba en voseo y sólo lo público en neutro. Lo que el
servidor le dice a una persona —el `detail` de un error, un aviso, un correo—
se escribe acá, en `app/`, así que esta prueba lee los TEXTOS de cada módulo
(las cadenas; nunca los comentarios ni los docstrings, que se siguen
escribiendo como siempre) con las mismas listas que el frontend:
`frontend/scripts/casos/neutro.json` y `frontend/scripts/probar-neutro.mjs`.

Si marca una palabra legítima —un futuro («podrá»), un pasado en primera
persona («monté»), un nombre propio—, se agrega a `permitidas` en ese JSON.
"""
from __future__ import annotations

import io
import json
import re
import tokenize
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
APP = RAIZ / "backend" / "app"
REGLAS = json.loads((RAIZ / "frontend" / "scripts" / "casos" / "neutro.json").read_text(encoding="utf-8"))

LETRA = "A-Za-zÁÉÍÓÚÜÑáéíóúüñ"
PALABRA = re.compile(rf"(?<![{LETRA}_])[{LETRA}]+(?![{LETRA}_])")
CON_TILDE = re.compile(r"[áéí](?:te|me|lo|la|los|las|le|les|nos|selo|sela|selos|selas)?$|[áéí]s$")
PERMITIDAS = set(REGLAS["permitidas"])
PEGADAS = set(REGLAS["pegadas"])
SUELTAS = set(REGLAS["sueltas"])
REGIONALES = [
    (r, re.compile(rf"(?<![{LETRA}_/.\-])" + r.replace(" ", r"\s+") + rf"(?![{LETRA}_/\-])", re.I))
    for r in REGLAS["regionales"]
]


def faltas(texto: str) -> list[str]:
    """Lo que un texto tiene de voseo o de regionalismo (la regla de
    `probar-neutro.mjs`)."""
    malas = []
    for m in PALABRA.finditer(texto):
        p = m.group(0).lower()
        if p in PERMITIDAS:
            continue
        if p in SUELTAS or p in PEGADAS or CON_TILDE.search(p):
            malas.append(m.group(0))
    # Un regionalismo sólo cuenta en una frase: "plata" a secas es una clave.
    if re.search(r"\s", texto):
        for r, patron in REGIONALES:
            if patron.search(texto) and r not in [x.lower() for x in malas]:
                malas.append(r)
    return malas


_DE_SENTENCIA = (tokenize.NEWLINE, tokenize.INDENT, tokenize.DEDENT, tokenize.ENCODING)
_DE_TEXTO = {tokenize.STRING, getattr(tokenize, "FSTRING_MIDDLE", -1)}
_DE_CADENA = _DE_TEXTO | {getattr(tokenize, "FSTRING_START", -1), getattr(tokenize, "FSTRING_END", -1)}


def textos_de(codigo: str):
    """``(línea, texto)`` de cada cadena de un módulo, sin los docstrings (una
    cadena que es una sentencia entera) ni los comentarios."""
    fichas = [
        t for t in tokenize.generate_tokens(io.StringIO(codigo).readline)
        if t.type not in (tokenize.COMMENT, tokenize.NL)
    ]
    for i, t in enumerate(fichas):
        if t.type not in _DE_TEXTO:
            continue
        a = i - 1
        while a >= 0 and fichas[a].type in _DE_CADENA:
            a -= 1
        b = i + 1
        while b < len(fichas) and fichas[b].type in _DE_CADENA:
            b += 1
        antes = fichas[a].type if a >= 0 else tokenize.NEWLINE
        despues = fichas[b].type if b < len(fichas) else tokenize.NEWLINE
        if antes in _DE_SENTENCIA and despues == tokenize.NEWLINE:
            continue  # docstring
        yield t.start[0], t.string


def test_la_regla_distingue_el_voseo_de_lo_que_solo_termina_en_tilde():
    assert faltas("Tocá el espacio y avisale a quien administra.") == ["Tocá", "avisale"]
    assert faltas("Si querés, pedíselo a vos mismo.") == ["querés", "pedíselo", "vos"]
    assert faltas("Toca el espacio y avísale a quien administra. Lo monté así; está más allá.") == []
    assert faltas("Tu trabajo sigue acá y es plata que entra.") == ["acá", "plata"]
    assert faltas("plata") == [], "una clave de una sola palabra no es un texto"


def test_los_docstrings_y_los_comentarios_no_cuentan():
    codigo = '"""Probá esto."""\n# tocá acá\ndef f():\n    """Volvé."""\n    return "Vuelve a intentar"\n'
    assert [t for _, t in textos_de(codigo)] == ['"Vuelve a intentar"']
    codigo = 'x = f"Probá {y} de nuevo"\nraise E("No podés " "hacer eso")\n'
    assert [m for _, t in textos_de(codigo) for m in faltas(t)] == ["Probá", "podés"]


def test_ningun_texto_del_servidor_esta_en_voseo_ni_usa_regionalismos():
    hallazgos = []
    leidos = 0
    for ruta in sorted(APP.rglob("*.py")):
        for linea, texto in textos_de(ruta.read_text(encoding="utf-8")):
            leidos += 1
            malas = faltas(texto)
            if malas:
                hallazgos.append(f"{ruta.relative_to(RAIZ)}:{linea}  {', '.join(dict.fromkeys(malas))}")
    assert leidos > 5000, f"se leyeron muy pocos textos ({leidos}): la prueba no está mirando app/"
    assert not hallazgos, (
        "quedó voseo o un regionalismo en lo que el servidor le dice a una persona. Si la palabra es "
        "legítima, va en `permitidas` de frontend/scripts/casos/neutro.json:\n  " + "\n  ".join(hallazgos)
    )
