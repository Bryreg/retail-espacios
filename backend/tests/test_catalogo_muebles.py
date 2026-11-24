"""El catálogo de muebles: una sola verdad, en dos copias idénticas.

El tipo de mueble estaba escrito a mano en unas veintidós tablas, cinco de este
lado: los prefijos (``renumeracion.py``), lo que nunca se alquila y las frases
de referencia (``layout_lookup.py``) y la clave de tarifa, dos veces
(``bulk_leases.py`` y ``plataforma_metricas.py``). Ahora salen de
``app/catalogo/muebles.json`` (``services/catalogo_muebles.py``), que es una
copia idéntica de ``frontend/src/catalogo/muebles.json``: la imagen de Docker
lleva ``backend/`` y ``frontend/dist``, no una carpeta compartida.

Lo que se vigila acá:

* que las dos copias sean la misma, byte a byte, y que la del servidor viaje en
  la imagen;
* que lo que calcula el servidor sobre el plano sintético sea exactamente lo de
  antes del catálogo (la parte ``python`` de
  ``frontend/scripts/casos/catalogo-antes.json``);
* que las tablas de cada módulo sean las del catálogo y no una copia, y que
  cambien con él (se carga el módulo con un catálogo adulterado);
* que el archivo sea válido para lo que el servidor lee de él.

La parte del navegador la compara ``frontend/scripts/probar-catalogo.mjs``.

Hasta las pruebas que no tocan la API piden ``client``: es el que apunta
``DATABASE_URL`` a una base descartable antes de importar ``app`` (ver
``conftest.py``).
"""
import json
import re
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
COPIA_DEL_FRONTEND = RAIZ / "frontend" / "src" / "catalogo" / "muebles.json"
COPIA_DEL_SERVIDOR = RAIZ / "backend" / "app" / "catalogo" / "muebles.json"
ANTES = RAIZ / "frontend" / "scripts" / "casos" / "catalogo-antes.json"

#: Lo que cambió A PROPÓSITO en la parte ``python`` de ``catalogo-antes.json``:
#: ruta (claves separadas por punto) → (antes, ahora). Todo lo demás tiene que
#: dar igual, carácter por carácter.
#:
#: Los cambios intencionales del catálogo único —el fondo del mostrador de
#: carnes y el alto y el color del servicio al cliente cuando nacen en el 2D, el
#: color de ``nevera_mural``, los nombres de los informes y los rótulos de las
#: tarifas de la isla y la cruz— están escritos en ``CAMBIOS_INTENCIONALES`` de
#: ``frontend/scripts/probar-catalogo.mjs``, y todos son del navegador: ningún
#: prefijo, ninguna clave de tarifa, ninguna referencia ni ninguna regla de qué
#: se alquila cambió con el catálogo.
#:
#: El único de este lado es de la revisión del catálogo, no del catálogo:
#: ``scripts/auditar_desfase.py`` preguntaba sólo por la bandera ``rentable``, y
#: una caja de un plano viejo (``CAJ-02`` del plano sintético, sin la bandera)
#: contaba como espacio ofrecido aunque la aplicación —``espacios_ofrecidos``,
#: acá al lado, y la pantalla— no la ofrece. Ahora pregunta
#: ``es_comercializable``, como todos.
_AUDITORIA_ANTES = [
    "BAT-01", "BEB-01", "CAJ-02", "CAR-01", "CRS-01", "EXH-01", "EXP-01", "FRU-01",
    "GON-01", "GON-01-B", "GON-02", "GON-03", "GON-03-B", "GON-04", "GON-04-B", "GON-05",
    "IMP-01", "ISL-01", "MET-02", "MUE-01", "PUN-01", "RIS-01", "ROB-01", "VEG-01",
]
CAMBIOS_INTENCIONALES: dict[str, tuple] = {
    "plano.caras_del_plano_auditoria.valor": (
        _AUDITORIA_ANTES, [c for c in _AUDITORIA_ANTES if c != "CAJ-02"],
    ),
}

_AUSENTE = object()


def _catalogo() -> dict:
    return json.loads(COPIA_DEL_SERVIDOR.read_text(encoding="utf-8"))


# ─── Las dos copias ───────────────────────────────────────────────────────────

def test_las_dos_copias_son_identicas_byte_a_byte():
    """Separadas, el servidor renumera, cobra y decide qué se vende con otro
    catálogo que el que dibuja la pantalla."""
    assert COPIA_DEL_FRONTEND.read_bytes() == COPIA_DEL_SERVIDOR.read_bytes(), (
        "backend/app/catalogo/muebles.json no es igual a frontend/src/catalogo/muebles.json: "
        "se edita uno y se copia sobre el otro"
    )


def test_la_copia_del_servidor_viaja_en_la_imagen(client):
    """El ``Dockerfile`` copia ``backend/`` entero a la imagen, el servicio lee
    la copia que está adentro de ``app/`` y ningún ``.dockerignore`` la saca."""
    from app.services import catalogo_muebles

    assert catalogo_muebles.RUTA.resolve() == COPIA_DEL_SERVIDOR.resolve()
    dockerfile = (RAIZ / "Dockerfile").read_text(encoding="utf-8")
    assert re.search(r"^COPY backend/ \./backend/\s*$", dockerfile, re.M), (
        "el Dockerfile ya no copia backend/ entero: el catálogo no llegaría a la imagen"
    )
    # Docker sólo lee el .dockerignore de la raíz del contexto, que es el repo.
    ignorar = RAIZ / ".dockerignore"
    if ignorar.exists():
        reglas = [linea.strip() for linea in ignorar.read_text(encoding="utf-8").splitlines()
                  if linea.strip() and not linea.lstrip().startswith("#")]
        sospechosas = [r for r in reglas if re.search(r"json|catalogo|backend/app", r)]
        assert not sospechosas, f".dockerignore podría sacar el catálogo de la imagen: {sospechosas}"


# ─── Lo de antes, igual ───────────────────────────────────────────────────────

def _aplicar(datos: dict, ruta: str, valor) -> None:
    *camino, ultima = ruta.split(".")
    for clave in camino:
        datos = datos[clave]
    if valor is _AUSENTE:
        datos.pop(ultima, None)
    else:
        datos[ultima] = valor


def _leer(datos: dict, ruta: str):
    for clave in ruta.split("."):
        if not isinstance(datos, dict) or clave not in datos:
            return _AUSENTE
        datos = datos[clave]
    return datos


#: Las tablas de la captura y cómo se les saca lo de un tipo NUEVO —uno que la
#: referencia no conoce: la nevera de puertas, el puesto de impulso—. Sin esto,
#: cada tipo que se sumaba al catálogo aparecía en ``PREFIJO_POR_TIPO`` y la
#: comparación lo tomaba por un cambio de lo de antes, aunque ningún plano viejo
#: cambiara. Se saca sólo lo que es de un tipo nuevo —no lo que no estaba en esa
#: tabla—: si la punta pasara a ``NUNCA_ALQUILABLE``, eso tiene que verse. Una
#: tabla que se sume a la captura sin clasificar acá hace fallar la prueba.
_LO_NUEVO_POR_TABLA = {
    "PREFIJO_POR_TIPO": "por_tipo",
    "_REFERENCIAS": "por_tipo",
    "NUNCA_ALQUILABLE": "lista",
    "PREFIJO_DESCONOCIDO": "entera",
}


def _tipos_nuevos(referencia: dict) -> set[str]:
    """Los tipos y alias del catálogo que la referencia no conoce."""
    cat = _catalogo()
    return {t for t in [*cat["tipos"], *cat["alias"]] if t not in set(referencia["tipos"])}


def _solo_lo_de_antes(captura: dict, referencia: dict, nuevos: set[str] | None = None) -> dict:
    """La captura sin lo que es de un tipo nuevo. ``por_tipo`` ya viene sólo con
    los tipos de la referencia (``capturar`` recibe esa lista) y ``por_mueble`` y
    ``plano`` salen del plano viejo; las que dependen del catálogo entero son
    las tablas."""
    nuevos = _tipos_nuevos(referencia) if nuevos is None else nuevos
    out = json.loads(json.dumps(captura))
    for nombre, tabla in out["tablas"].items():
        clase = _LO_NUEVO_POR_TABLA.get(nombre)
        assert clase, f"la tabla `{nombre}` no dice cómo se le saca lo nuevo: sumala a _LO_NUEVO_POR_TABLA"
        if clase == "por_tipo":
            tabla["valor"] = {k: v for k, v in tabla["valor"].items() if k not in nuevos}
        elif clase == "lista":
            tabla["valor"] = [t for t in tabla["valor"] if t not in nuevos]
    out["por_tipo"] = {k: v for k, v in out["por_tipo"].items() if k not in nuevos}
    return out


def test_lo_que_calcula_el_servidor_es_lo_de_antes(client):
    """La promesa del catálogo único: un plano viejo da exactamente lo mismo.

    Se corre la misma captura que anotó el «antes» (``capturar``, de
    ``scripts/capturar_catalogo.py``) sobre el código de hoy y el plano guardado
    en la referencia, y se compara carácter por carácter —con el mismo formato
    que la escribió—: prefijos, lo que nunca se alquila, referencias, la
    respuesta por tipo, los espacios que se ofrecen, las caras que cuenta la
    plataforma, la renumeración, la importación del plano y la auditoría.
    """
    from scripts.capturar_catalogo import a_json, capturar

    referencia = json.loads(ANTES.read_text(encoding="utf-8"))
    esperado = json.loads(json.dumps(referencia["python"]))
    for ruta, (antes, ahora) in CAMBIOS_INTENCIONALES.items():
        assert _leer(esperado, ruta) == antes, f"{ruta}: la referencia no dice {antes!r}"
        _aplicar(esperado, ruta, ahora)

    ahora = _solo_lo_de_antes(
        capturar(referencia["tipos"], referencia["plano"]["sede"], referencia["plano"]["muebles"]),
        referencia,
    )

    if a_json(ahora) != a_json(esperado):
        distintas = [
            f"{seccion}.{clave}"
            for seccion in ("tablas", "por_tipo", "por_mueble", "plano")
            for clave in sorted(set(esperado[seccion]) | set(ahora[seccion]))
            if a_json(esperado[seccion].get(clave)) != a_json(ahora[seccion].get(clave))
        ]
        raise AssertionError(f"el servidor ya no calcula lo de antes en: {distintas}")


def test_la_comparacion_saca_solo_lo_nuevo(client):
    """Que sacar lo nuevo no se convierta en no mirar nada. Sobre la captura de
    hoy se inventa un tipo que aparece en todas las tablas —eso no tiene que
    verse— y después se cambia, de a una, una cosa de un tipo de antes —eso
    sí—."""
    from scripts.capturar_catalogo import a_json, capturar

    referencia = json.loads(ANTES.read_text(encoding="utf-8"))
    base = capturar(referencia["tipos"], referencia["plano"]["sede"], referencia["plano"]["muebles"])
    nuevos = _tipos_nuevos(referencia) | {"tipo_inventado"}
    limpia = a_json(_solo_lo_de_antes(base, referencia, nuevos))

    con_inventado = json.loads(json.dumps(base))
    con_inventado["tablas"]["PREFIJO_POR_TIPO"]["valor"]["tipo_inventado"] = "INV"
    con_inventado["tablas"]["_REFERENCIAS"]["valor"]["tipo_inventado"] = "lo inventado"
    con_inventado["tablas"]["NUNCA_ALQUILABLE"]["valor"].append("tipo_inventado")
    con_inventado["por_tipo"]["tipo_inventado"] = con_inventado["por_tipo"]["punta"]
    assert a_json(_solo_lo_de_antes(con_inventado, referencia, nuevos)) == limpia, (
        "lo de un tipo nuevo se toma por un cambio de lo de antes"
    )

    def cambia_prefijo(x):
        x["tablas"]["PREFIJO_POR_TIPO"]["valor"]["punta"] = "PNX"

    def punta_nunca(x):
        x["tablas"]["NUNCA_ALQUILABLE"]["valor"].append("punta")

    def otra_referencia(x):
        x["tablas"]["_REFERENCIAS"]["valor"]["checkout"] = "la línea de cajas"

    def otra_tarifa(x):
        x["por_tipo"]["isla"]["tipo_de_tarifa_bulk_leases"] = "estiba_media"

    def otro_ofrecido(x):
        x["plano"]["espacios_ofrecidos"]["valor"].append("NAVE-CAJ-01")

    for cambiar in (cambia_prefijo, punta_nunca, otra_referencia, otra_tarifa, otro_ofrecido):
        x = json.loads(json.dumps(con_inventado))
        cambiar(x)
        assert a_json(_solo_lo_de_antes(x, referencia, nuevos)) != limpia, f"no se ve: {cambiar.__name__}"


# ─── Las tablas son las del catálogo ──────────────────────────────────────────

def test_las_tablas_del_servidor_salen_del_catalogo(client, monkeypatch):
    """Una copia escrita a mano que hoy coincide pasa la comparación de arriba;
    ésta no: cada módulo tiene que tener LA tabla del catálogo, y la tarifa
    tiene que seguirlo si cambia."""
    from app import plataforma_metricas
    from app.routers import bulk_leases
    from app.services import catalogo_muebles, layout_lookup, renumeracion

    assert renumeracion.PREFIJO_POR_TIPO is catalogo_muebles.PREFIJO_POR_TIPO
    # `is` y no `==`: un "SPC" escrito a mano en renumeracion.py es otro objeto
    # que el que leyó el catálogo del JSON, aunque diga lo mismo.
    assert renumeracion.PREFIJO_DESCONOCIDO is catalogo_muebles.PREFIJO_DESCONOCIDO
    assert layout_lookup.NUNCA_ALQUILABLE is catalogo_muebles.NUNCA_ALQUILABLE
    assert layout_lookup._REFERENCIAS is catalogo_muebles.REFERENCIAS

    monkeypatch.setitem(catalogo_muebles.TARIFA_POR_TIPO, "punta", "tarifa_adulterada")
    assert bulk_leases._tipo_de_tarifa("punta") == "tarifa_adulterada"
    assert plataforma_metricas._tipo_de_tarifa("punta") == "tarifa_adulterada"
    # Lo que no tiene tarifa contesta su propio tipo, como siempre.
    assert bulk_leases._tipo_de_tarifa("checkout") == "checkout"
    assert plataforma_metricas._tipo_de_tarifa("tipo_que_no_existe") == "tipo_que_no_existe"


def _catalogo_muebles_con(tmp_path, catalogo: dict):
    """Una copia de ``services/catalogo_muebles.py`` que lee ESE catálogo.

    El módulo arma la ruta de su archivo desde ``__file__``
    (``…/services/catalogo_muebles.py`` → ``…/catalogo/muebles.json``), así que
    alcanza con ponerlo al lado de un catálogo adulterado y cargarlo con otro
    nombre: el de la aplicación no se toca.
    """
    import importlib.util

    from app.services import catalogo_muebles

    (tmp_path / "services").mkdir()
    (tmp_path / "catalogo").mkdir()
    copia = tmp_path / "services" / "catalogo_muebles.py"
    copia.write_text(Path(catalogo_muebles.__file__).read_text(encoding="utf-8"), encoding="utf-8")
    (tmp_path / "catalogo" / "muebles.json").write_text(json.dumps(catalogo), encoding="utf-8")
    spec = importlib.util.spec_from_file_location("_catalogo_muebles_adulterado", copia)
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


def test_cada_tabla_del_servidor_cambia_cuando_cambia_el_catalogo(client, tmp_path):
    """Lo que ``probar-catalogo.mjs`` hace con el navegador, de este lado.

    La comparación contra la referencia no ve una tabla escrita a mano en
    ``catalogo_muebles.py`` que HOY coincide: el literal sigue diciendo lo de
    antes. Se nota recién cuando el catálogo cambia y el servidor se queda con
    la copia —el minimapa dice «la línea de cajas» y el correo «las cajas»—.
    Acá se carga el módulo con un catálogo adulterado y cada tabla tiene que
    cambiar con él.
    """
    c = _catalogo()
    c["tipos"]["punta"]["prefijo"] = "PNX"
    c["tipos"]["gondola"]["prefijo"] = "GNX"
    c["tipos"]["gondola"]["tarifa"] = "gondola_adulterada"
    c["tipos"]["metro"]["alquilable"] = "nunca"
    c["tipos"]["isla"]["tarifa"] = "estiba"
    c["tipos"]["checkout"]["referencia"]["frase"] = "la línea de cajas"
    c["tipos"]["punta"]["referencia"] = {"corto": "Puntas", "frase": "las puntas"}
    c["orden"]["minimapa"] = ["punta", *c["orden"]["minimapa"]]
    c["prefijoDesconocido"] = "ZZZ"

    m = _catalogo_muebles_con(tmp_path, c)

    assert m.RUTA == tmp_path / "catalogo" / "muebles.json"
    assert m.PREFIJO_POR_TIPO["punta"] == "PNX", "PREFIJO_POR_TIPO no sale del catálogo"
    assert m.PREFIJO_POR_TIPO["gondola_mural"] == "GNX", "los alias no siguen el prefijo de su tipo"
    assert m.PREFIJO_DESCONOCIDO == "ZZZ", "PREFIJO_DESCONOCIDO no sale del catálogo"
    assert "metro" in m.NUNCA_ALQUILABLE, "NUNCA_ALQUILABLE no sale del catálogo"
    assert m.TARIFA_POR_TIPO["isla"] == "estiba", "TARIFA_POR_TIPO no sale del catálogo"
    assert m.TARIFA_POR_TIPO["gondola_doble"] == "gondola_adulterada", "los alias no siguen la tarifa de su tipo"
    assert m.tipo_de_tarifa("isla") == "estiba"
    assert m.REFERENCIAS["checkout"] == "la línea de cajas", "REFERENCIAS no sale del catálogo"
    assert list(m.REFERENCIAS)[0] == "punta", "REFERENCIAS no sigue `orden.minimapa`"

    # Y con el catálogo de verdad da lo mismo que el módulo de la aplicación:
    # la copia que se adultera es el mismo código.
    from app.services import catalogo_muebles

    (tmp_path / "real").mkdir()
    real = _catalogo_muebles_con(tmp_path / "real", _catalogo())
    for tabla in ("PREFIJO_POR_TIPO", "PREFIJO_DESCONOCIDO", "NUNCA_ALQUILABLE", "TARIFA_POR_TIPO", "REFERENCIAS"):
        assert getattr(real, tabla) == getattr(catalogo_muebles, tabla), tabla


def test_las_caras_del_catalogo_son_las_de_caras_de(client):
    """La regla de la cara B es código (``caras_de``, con sus casos en
    ``caras.json``); el catálogo anota cuántas caras tiene cada variante. Si
    dicen otra cosa, uno de los dos miente."""
    from app.services.layout_lookup import caras_de

    cat = _catalogo()
    for tipo, d in cat["tipos"].items():
        if "variantes" not in d:
            assert caras_de({"type": tipo}) == 1, tipo
            continue
        for variante, forma in d["variantes"].items():
            assert caras_de({"type": tipo, "gondolaType": variante}) == forma["caras"], f"{tipo}:{variante}"
    for alias, a in cat["alias"].items():
        assert caras_de({"type": alias}) == cat["tipos"][a["tipo"]]["variantes"][a["variante"]]["caras"], alias


# ─── El archivo ───────────────────────────────────────────────────────────────

def test_el_catalogo_es_valido_para_lo_que_lee_el_servidor():
    """Lo que el servidor lee: prefijo, si se alquila, tarifa y referencia. La
    validación entera (rótulos, medidas, colores, órdenes) la hace
    ``probar-catalogo.mjs``; acá va lo que rompería al servidor."""
    cat = _catalogo()
    tipos, alias = cat["tipos"], cat["alias"]
    assert re.fullmatch(r"[A-Z]{3}", cat["prefijoDesconocido"])

    prefijos = [d["prefijo"] for d in tipos.values()]
    assert len(prefijos) == len(set(prefijos)), "dos tipos con el mismo prefijo (sólo los alias lo comparten)"
    assert cat["prefijoDesconocido"] not in prefijos
    assert all(re.fullmatch(r"[A-Z]{3}", p) for p in prefijos)

    claves_de_tarifa = [t["clave"] for t in cat["tarifas"]]
    assert len(claves_de_tarifa) == len(set(claves_de_tarifa)), "dos tarifas con la misma clave"
    for tipo, d in tipos.items():
        assert d["alquilable"] in ("si", "no_por_defecto", "nunca"), tipo
        if d["alquilable"] == "nunca":
            assert "tarifa" not in d, f"{tipo} no se vende nunca y tiene tarifa"
        elif not d.get("legado"):
            assert d.get("tarifa") in claves_de_tarifa, f"{tipo} se vende y no tiene tarifa"
        medidas = [d.get("medidas", {})] + [v["medidas"] for v in d.get("variantes", {}).values()]
        for m in medidas:
            assert all(isinstance(x, (int, float)) and x > 0 for x in m.values()), f"{tipo}: medidas no positivas"

    for nombre, a in alias.items():
        assert nombre not in tipos, f"el alias {nombre} ya es un tipo"
        assert a["variante"] in tipos[a["tipo"]].get("variantes", {}), nombre

    con_referencia = {t for t, d in tipos.items() if "referencia" in d}
    assert set(cat["orden"]["minimapa"]) == con_referencia


def test_la_participacion_y_la_superficie_estan_en_el_catalogo():
    """La venta por participación (diseño de participaciones, §4.1 y §7.2):
    la clase ``participacion`` con su token ``PC`` reservado y sin ``campo`` ni
    ``tarifa``; las demás clases siguen con los dos; y la clave ``superficie``
    en los siete tipos del pedido más las dos neveras (fase 2: la de puertas y
    la de bebidas), con una receta que se sabe calcular (las de
    ``RecetaDeSuperficie`` en ``frontend/src/catalogo/catalogo.ts``). Los
    demás alquilables no se venden por participación en esta fase. Sin
    ``client``: lee el archivo y módulos que no tocan la base."""
    from app.services.catalogo_muebles import CLASES_DE_PARTE, DIVISIONES_POR_TIPO, RESERVADOS
    from app.services.partes import CLASE_POR_TOKEN

    cat = _catalogo()
    pc = cat["partes"]["clases"]["participacion"]
    assert pc["token"] == "PC" and pc["es"] == "participacion" and pc["eje"] is None
    assert "campo" not in pc and "tarifa" not in pc
    assert "PC" in cat["partes"]["reservados"] and "PC" in RESERVADOS
    assert CLASE_POR_TOKEN["PC"] == "participacion"
    assert CLASES_DE_PARTE["participacion"]["es"] == "participacion"
    for clase, c in cat["partes"]["clases"].items():
        assert c["es"] in ("division", "pieza", "participacion"), clase
        if c["es"] != "participacion":
            assert c.get("campo") and c.get("tarifa"), f"{clase}: una división o una pieza lleva campo y tarifa"
    # Una participación no es una división física de ninguna familia.
    assert all("participacion" not in d for d in DIVISIONES_POR_TIPO.values())

    recetas = re.search(r"export type RecetaDeSuperficie =([^;]*);",
                        (RAIZ / "frontend" / "src" / "catalogo" / "catalogo.ts").read_text(encoding="utf-8"))
    recetas = set(re.findall(r'"([^"]+)"', recetas.group(1)))
    con_superficie = {t: d["superficie"] for t, d in cat["tipos"].items() if "superficie" in d}
    assert {t: s["receta"] for t, s in con_superficie.items()} == {
        "gondola": "gondola", "punta": "punta", "robatope": "robatope", "ristra": "ristra",
        "cross": "cross", "mueble": "vitrina", "metro": "zona_libre",
        "nevera_puertas": "nevera_puertas", "nevera_refrescos": "nevera_abierta",
    }
    for t, s in con_superficie.items():
        assert set(s) == {"orientacion", "receta"}, t
        assert s["receta"] in recetas, f"{t}: la receta «{s['receta']}» no la calcula nadie"
        assert s["orientacion"] == ("arriba" if s["receta"] == "zona_libre" else "frente"), t
        assert cat["tipos"][t]["alquilable"] != "nunca", t


# ── fase 2 · I3: las neveras por participación y lo que queda fuera ─────────

#: Los tipos que NO se venden por participación, y por qué (diseño de la fase
#: 2 de participaciones, frente C, §2). Está escrito entero a propósito: un
#: tipo nuevo del catálogo tiene que caer de un lado o del otro, y sacar uno
#: de acá es una decisión, no un descuido.
FUERA_DE_LA_PARTICIPACION = {
    "isla": "la estiba: carga de un proveedor; su subdivisión ya son modelos (media, cuarta)",
    "impulsador": "POP de una marca (también el exhibidor de cartón, que es un modelo suyo)",
    "puesto_impulso": "mostrador de promotora de una marca",
    "batea": "canasto de una oferta: se vende entero",
    "isla_fria": "por ahora: pide medir desde arriba a 0,9 m (guarda de acrílico y encuadre)",
    "nevera_vegetales": "fruta a granel del supermercado, en bandejas inclinadas",
    "nevera_carnes": "mostrador atendido, con vidrio curvo",
    "stand_frutas": "granel",
    "checkout": "nunca se alquila: vende sus piezas",
    "servicio_cliente": "nunca se alquila",
    "columna": "nunca se alquila: vende su forro",
    "exhibicion": "legado",
}


def test_cada_tipo_se_vende_por_participacion_o_queda_fuera_por_escrito():
    """Las dos neveras (la de puertas, receta ``nevera_puertas``, y la de
    bebidas abierta, ``nevera_abierta``) se venden por participación, de
    frente, sin dejar de venderse por sus partes físicas; los demás tipos sin
    ``superficie`` están en ``FUERA_DE_LA_PARTICIPACION`` con su razón, y
    ninguno de ésos la tiene. Sin ``client``."""
    from app.services.superficie import tiene_superficie

    cat = _catalogo()
    assert cat["tipos"]["nevera_puertas"]["superficie"] == {"orientacion": "frente", "receta": "nevera_puertas"}
    assert cat["tipos"]["nevera_refrescos"]["superficie"] == {"orientacion": "frente", "receta": "nevera_abierta"}
    # La participación no es una división: las puertas y los tramos siguen ahí.
    assert cat["tipos"]["nevera_puertas"]["partes"]["divisiones"] == ["puertas"]
    assert cat["tipos"]["nevera_refrescos"]["partes"]["divisiones"] == ["tramos"]
    sin_superficie = {t for t, d in cat["tipos"].items() if "superficie" not in d}
    assert sin_superficie == set(FUERA_DE_LA_PARTICIPACION)
    for t in FUERA_DE_LA_PARTICIPACION:
        assert not tiene_superficie(t), t
    assert tiene_superficie("nevera_puertas") and tiene_superficie("nevera_refrescos")


def test_la_frase_de_ubicacion_contrae_el_articulo():
    """«A unos 2 m del mostrador de carnes», no «de el mostrador» (2026-11-24):
    las frases de referencia traen su artículo y se pegaban tal cual."""
    from app.services import catalogo_muebles
    from app.services.layout_lookup import _con

    assert _con("de", "el mostrador de carnes") == "del mostrador de carnes"
    assert _con("a", "el mural de frutas y verduras") == "al mural de frutas y verduras"
    assert _con("de", "las cajas") == "de las cajas"
    assert _con("a", "las neveras") == "a las neveras"
    for frase in catalogo_muebles.REFERENCIAS.values():
        for preposicion in ("a", "de"):
            assert f"{preposicion} el " not in f" {_con(preposicion, frase)} ", frase
