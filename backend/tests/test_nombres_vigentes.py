"""Los nombres de los muebles, unificados con Tarifas y Contratos (2026-11-24).

El mismo mueble se llamaba distinto según la pantalla: el catálogo del plano
decía «Nevera Refrescos» y «Punta Góndola»; Tarifas y Contratos, «Nevera de
bebidas» y «Punta de góndola». El dueño decidió que el catálogo diga lo que
dicen Tarifas y Contratos, y que lo ya dibujado se vea con el nombre nuevo, en
todos los supermercados.

El nombre del catálogo queda GUARDADO: en el mueble (``label``, en el JSON del
plano) y en la fila de ``spaces`` que nace con su primer contrato (``name``,
a veces con la parte o la participación detrás). **No se reescribe ninguna
base**: lo guardado se traduce al leer (``catalogo_muebles.nombre_vigente``), y
sólo si es EXACTAMENTE un nombre de antes del catálogo. Lo que se vigila:

* la regla, con los casos que también corre el navegador
  (``frontend/scripts/casos/nombres-vigentes.json``): nombre de antes exacto →
  el de hoy; nombre escrito a mano, intacto; la segunda pasada no cambia nada;
* un plano dibujado antes del cambio: la planilla, Caras, la ficha de la
  distribución, el enlace de quien monta, la renumeración y los correos lo
  nombran con el de hoy, y la fila de ``spaces`` nace con el de hoy;
* una fila de ``spaces`` que ya existía con el nombre de antes: se lee con el
  de hoy y la fila queda como estaba;
* que nadie en ``app/`` lea un ``label`` o un ``spaces.name`` para mostrarlo
  sin pasar por ``nombre_vigente``. La descarga de datos del supermercado
  (``routers/derechos.py``) y la copia de respaldo entregan lo guardado tal
  cual, a propósito: son los datos, no una pantalla.

El nombre propio que cada supermercado le da a una familia (``catalog_labels``)
vive en otro lado y sigue mandando en sus pantallas: ``test_nombres_propios.py``
y, del lado del navegador, ``probar-nombres.mjs``.

Todo ``import app.*`` va ADENTRO de las funciones, y hasta las pruebas que no
tocan la API piden ``client``: es el que apunta ``DATABASE_URL`` a una base
descartable antes de importar ``app`` (ver ``conftest.py``).
"""
import json
import re
from datetime import timedelta
from pathlib import Path

from app.fechas import hoy as hoy_en_colombia  # el «hoy» del negocio: Colombia
from tests import sin_planilla  # las partes: la revisión común, sin las reglas de la planilla

HOY = hoy_en_colombia()
RAIZ = Path(__file__).resolve().parents[2]
CASOS = json.loads((RAIZ / "frontend/scripts/casos/nombres-vigentes.json").read_text(encoding="utf-8"))
CATALOGO = json.loads((RAIZ / "backend/app/catalogo/muebles.json").read_text(encoding="utf-8"))
APP = RAIZ / "backend" / "app"


def _mueble(code, tipo, label, cx, **extra):
    return {
        "id": f"f-{code}", "code": code, "sede": "NAVE", "type": tipo, "label": label,
        "cx": cx, "cz": 2, "rotY": 0, "w": 0.9, "d": 0.4, "h": 1.8, "color": "#6366f1", **extra,
    }


#: Un plano dibujado ANTES del cambio: cada mueble con el nombre que le estampó
#: el catálogo de entonces. Y dos que alguien nombró a mano.
PUNTA = _mueble("PUN-04", "punta", "Punta Góndola", 2)
BEBIDAS = _mueble("BEB-01", "nevera_refrescos", "Nevera Refrescos", 4, w=1.2, d=0.75)
NEVERA = _mueble("NEV-03", "nevera_puertas", "Nevera de Puertas", 7, w=2.07, d=0.7, h=2.1,
                 partes={"puertas": 3, "division": "puertas"})
GONDOLA = _mueble("GON-01", "gondola", "Góndola Doble", 10, w=0.9, d=0.9, gondolaType="double",
                  partes={"division": "participacion"})
ZONA = _mueble("MET-01", "metro", "Zona Libre", 13, w=1, d=1, h=0.05, rentable=True)
A_MANO = _mueble("PUN-09", "punta", "Punta Góndola del fondo", 16)
DE_LA_CASA = _mueble("GON-09", "gondola", "Góndola de la casa", 19, w=0.9, d=0.9, gondolaType="double")
PLANO_VIEJO = [PUNTA, BEBIDAS, NEVERA, GONDOLA, ZONA, A_MANO, DE_LA_CASA]


def _plano(client, admin, fixtures=PLANO_VIEJO):
    r = client.put("/api/layout/NAVE", json={"fixtures": fixtures, "base_updated_at": None}, headers=admin)
    assert r.status_code == 200, r.text


def _fila(espacio, n=2, **kw):
    return {"fila": n, "espacio": espacio, "proveedor": "Nutresa", "valor": 1_800_000,
            "desde": (HOY + timedelta(days=10)).isoformat(), "hasta": (HOY + timedelta(days=40)).isoformat(), **kw}


def _validar(client, admin, filas):
    r = client.post("/api/leases/bulk/validar", json={"sede": "NAVE", "filas": filas}, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()["filas"]


def _confirmar(client, admin, filas):
    r = client.post("/api/leases/bulk/confirmar", json={"sede": "NAVE", "filas": filas}, headers=admin)
    assert r.status_code == 200, r.text
    return r.json()


def _nombres_en_la_base(codigos=None) -> dict[str, str]:
    """``spaces.name`` tal como está escrito, sin pasar por la API."""
    from app.database import SessionLocal
    from app.models.models import Space

    db = SessionLocal()
    try:
        q = db.query(Space.code, Space.name)
        if codigos is not None:
            q = q.filter(Space.code.in_(codigos))
        return {code: name for code, name in q.all()}
    finally:
        db.close()


def _sembrar(filas: dict[str, str]) -> None:
    """Filas de ``spaces`` como las dejó la aplicación de ANTES del cambio."""
    from app.database import SessionLocal
    from app.models.models import Space, SpaceStatus

    db = SessionLocal()
    try:
        for code, name in filas.items():
            db.add(Space(code=code, svg_id=code, name=name, zone="punta", sede="NAVE", area_m2=1.0,
                         status=SpaceStatus.free))
        db.commit()
    finally:
        db.close()


# ─── La regla ─────────────────────────────────────────────────────────────────

def test_los_casos_compartidos_con_el_navegador(client):
    from app.services.catalogo_muebles import nombre_vigente

    mal = []
    for c in CASOS["casos"]:
        sale = nombre_vigente(c["entra"])
        if sale != c["sale"]:
            mal.append(f"{c['por']}: «{c['entra']}» dio «{sale}», se esperaba «{c['sale']}»")
        # La segunda pasada no cambia nada.
        if nombre_vigente(sale) != sale:
            mal.append(f"{c['por']}: la segunda pasada cambió «{sale}»")
    assert not mal, "\n".join(mal)
    assert len(CASOS["casos"]) >= 20, "la prueba no está corriendo los casos"


def test_cada_nombre_de_antes_da_el_de_hoy_y_el_de_hoy_no_cambia(client):
    from app.services.catalogo_muebles import NOMBRE_DE_HOY, nombre_vigente

    assert NOMBRE_DE_HOY == {r["antes"]: r["ahora"] for r in CASOS["renombres"]}
    for r in CASOS["renombres"]:
        assert nombre_vigente(r["antes"]) == r["ahora"]
        assert nombre_vigente(r["ahora"]) == r["ahora"]
        # Lo que la aplicación le agregaba al guardarlo en `spaces.name`.
        assert nombre_vigente(f"{r['antes']} · Tramo 2") == f"{r['ahora']} · Tramo 2"
        assert nombre_vigente(f"{r['antes']} · Participación 7 · cara B") == f"{r['ahora']} · Participación 7 · cara B"
    for s in CASOS["sin_cambio"]:
        assert nombre_vigente(s["nombre"]) == s["nombre"]
    # Ningún nombre de hoy es un nombre de antes: la traducción no encadena.
    assert not set(NOMBRE_DE_HOY) & set(NOMBRE_DE_HOY.values())


def test_lo_que_no_es_un_texto_sale_como_entro(client):
    """``label`` viene de un JSON sin tipar: puede faltar o ser cualquier cosa."""
    from app.services.catalogo_muebles import nombre_vigente

    for x in (None, 7, 0, ["Punta Góndola"], {"label": "Punta Góndola"}, True):
        assert nombre_vigente(x) is x


def test_el_catalogo_nombra_cada_mueble_como_tarifas_y_no_mueve_ninguna_clave(client):
    """El mismo texto que la fila de Tarifas, donde la tiene. La góndola no:
    «Góndola, por cara» nombra lo que se vende, no el mueble. Y ni los tipos,
    ni los prefijos, ni las claves de tarifa, ni los rótulos de Tarifas se
    movieron."""
    rotulo_de_tarifa = {t["clave"]: t["rotulo"] for t in CATALOGO["tarifas"]}
    for r in CASOS["renombres"]:
        tipo = CATALOGO["tipos"][r["tipo"]]
        forma = tipo["variantes"][r["variante"]] if r.get("variante") else tipo
        assert forma["rotuloEditor"] == r["ahora"]
        assert forma["rotulosDeAntes"] == [r["antes"]]
        if r["tipo"] != "gondola" and tipo.get("tarifa"):
            assert r["ahora"] == rotulo_de_tarifa[tipo["tarifa"]], r["tipo"]
    for s in CASOS["sin_cambio"]:
        assert CATALOGO["tipos"][s["tipo"]]["rotuloEditor"] == s["nombre"]
        assert "rotulosDeAntes" not in CATALOGO["tipos"][s["tipo"]]
    assert rotulo_de_tarifa["gondola"] == "Góndola, por cara"
    assert rotulo_de_tarifa["isla"] == "Estiba (exhibición de piso)"
    assert (CATALOGO["tipos"]["punta"]["prefijo"], CATALOGO["tipos"]["punta"]["tarifa"]) == ("PUN", "punta")
    assert (CATALOGO["tipos"]["nevera_refrescos"]["prefijo"], CATALOGO["tipos"]["nevera_refrescos"]["tarifa"]) == (
        "BEB", "nevera_refrescos")


# ─── Un plano dibujado antes del cambio ───────────────────────────────────────

def test_la_planilla_nombra_el_mueble_viejo_con_el_nombre_de_hoy(client, admin):
    _plano(client, admin)
    filas = _validar(client, admin, [_fila("PUN-04", 2), _fila("BEB-01", 3), _fila("MET-01", 4), _fila("PUN-09", 5)])
    assert [f["estado"] for f in filas] == ["ok"] * 4, filas
    assert [f["nombre"] for f in filas] == [
        "Punta de góndola", "Nevera de bebidas", "Zona libre",
        # Escrito a mano: aunque empiece como un nombre de antes, no se toca.
        "Punta Góndola del fondo",
    ]
    # Una parte (la revisión común de Vender): el nombre del mueble y la parte.
    r = sin_planilla.post("/api/leases/bulk/validar", json={"sede": "NAVE", "filas": [_fila("NEV-03-PU2", 2)]})
    assert [(f["estado"], f["nombre"]) for f in r.json()["filas"]] == [("ok", "Nevera de puertas · Puerta 2")]
    # La segunda pasada dice lo mismo.
    assert [f["nombre"] for f in _validar(client, admin, [_fila("PUN-04", 2)])] == ["Punta de góndola"]


def test_la_fila_de_spaces_nace_con_el_nombre_de_hoy_y_el_plano_no_se_reescribe(client, admin):
    _plano(client, admin)
    hecho = _confirmar(client, admin, [_fila("PUN-04", 2), _fila("PUN-09", 3)])
    assert hecho["creados"] == 2, hecho
    r = sin_planilla.post("/api/leases/bulk/confirmar", json={"sede": "NAVE", "filas": [_fila("NEV-03-PU2", 2)]})
    assert r.json()["creados"] == 1, r.text
    assert _nombres_en_la_base(["NAVE-PUN-04", "NAVE-NEV-03-PU2", "NAVE-PUN-09"]) == {
        "NAVE-PUN-04": "Punta de góndola",
        "NAVE-NEV-03-PU2": "Nevera de puertas · Puerta 2",
        "NAVE-PUN-09": "Punta Góndola del fondo",
    }
    # El diseño: lo guardado en el plano queda como estaba (lo traduce quien lo
    # muestra). El plano sólo cambia cuando alguien lo guarda.
    plano = client.get("/api/layout/NAVE", headers=admin).json()["fixtures"]
    assert {f["code"]: f["label"] for f in plano} == {f["code"]: f["label"] for f in PLANO_VIEJO}


def test_una_pestana_con_la_aplicacion_de_antes_no_deja_una_fila_con_el_nombre_viejo(client, admin):
    """``find-or-create`` recibe el nombre que le manda el navegador."""
    r = client.post("/api/spaces/find-or-create", headers=admin,
                    json={"code": "NAVE-BEB-07", "sede": "NAVE", "name": "Nevera Refrescos", "zone": "nevera_refrescos"})
    assert r.status_code == 200, r.text
    assert r.json()["name"] == "Nevera de bebidas"
    r = client.post("/api/spaces/find-or-create", headers=admin,
                    json={"code": "NAVE-BEB-08", "sede": "NAVE", "name": "La nevera de la entrada"})
    assert r.json()["name"] == "La nevera de la entrada"
    assert _nombres_en_la_base(["NAVE-BEB-07", "NAVE-BEB-08"]) == {
        "NAVE-BEB-07": "Nevera de bebidas", "NAVE-BEB-08": "La nevera de la entrada",
    }


def test_caras_y_la_ficha_de_la_distribucion_dicen_el_nombre_de_hoy(client, admin):
    _plano(client, admin)
    r = client.get("/api/planogramas/caras", headers=admin, params={"sede": "NAVE"})
    assert r.status_code == 200, r.text
    nombres = {c["codigo"]: c["nombre"] for c in r.json()["caras"]}
    assert nombres["PUN-04"] == "Punta de góndola"
    assert nombres["GON-01"] == nombres["GON-01-B"] == "Góndola doble"
    assert nombres["BEB-01"] == "Nevera de bebidas"
    assert nombres["MET-01"] == "Zona libre"
    assert nombres["PUN-09"] == "Punta Góndola del fondo"
    assert nombres["GON-09"] == "Góndola de la casa"

    r = client.get("/api/participaciones/cara", headers=admin, params={"sede": "NAVE", "espacio": "GON-01"})
    assert r.status_code == 200, r.text
    assert r.json()["fixture"]["label"] == "Góndola doble"
    # La ficha del planograma de una cara, y la de un mueble nombrado a mano.
    for fixture_id, nombre in (("f-BEB-01", "Nevera de bebidas"), ("f-GON-09", "Góndola de la casa")):
        r = client.get("/api/planogramas/cara", headers=admin, params={"sede": "NAVE", "fixture_id": fixture_id, "cara": "A"})
        assert r.status_code == 200, r.text
        assert r.json()["fixture"]["label"] == nombre


def test_la_participacion_de_una_gondola_vieja_nace_con_el_nombre_de_hoy(client, admin):
    _plano(client, admin)
    r = client.post("/api/participaciones/", headers=admin, json={
        "sede": "NAVE", "espacio": "GON-01-B", "tipo": "contrato", "proveedor": "Postobón", "marca": "Hit",
        "puntos_basicos": 2500, "desde": (HOY + timedelta(days=10)).isoformat(),
        "hasta": (HOY + timedelta(days=100)).isoformat(), "valor_mensual": 1_200_000,
    })
    assert r.status_code == 201, r.text
    nombres = {code: name for code, name in _nombres_en_la_base().items() if code.startswith("NAVE-GON-01")}
    assert nombres == {
        "NAVE-GON-01-B": "Góndola doble",
        "NAVE-GON-01-B-PC1": "Góndola doble · Participación 1 · cara B",
    }


def test_el_enlace_de_quien_monta_dice_el_nombre_de_hoy_tambien_en_los_vecinos(client, admin):
    from app.auth import create_mount_token

    _plano(client, admin)
    assert _confirmar(client, admin, [_fila("BEB-01", 2)])["creados"] == 1
    r = client.get("/api/montaje/mi-espacio", headers={"Authorization": f"Bearer {create_mount_token('NAVE-BEB-01', days=30)}"})
    assert r.status_code == 200, r.text
    b = r.json()
    assert b["label"] == "Nevera de bebidas"
    vecinos = {v["code"]: v["label"] for v in b["vecinos"]}
    assert vecinos["PUN-04"] == "Punta de góndola"
    assert vecinos["GON-01"] == "Góndola doble"
    assert vecinos["PUN-09"] == "Punta Góndola del fondo"
    assert vecinos["GON-09"] == "Góndola de la casa"


def test_solo_geometria_traduce_el_nombre_y_nada_mas(client):
    from app.routers.montaje import _solo_geometria

    fuera = _solo_geometria({**PUNTA, "supplierName": "Nutresa"})
    assert fuera["label"] == "Punta de góndola"
    assert {k: v for k, v in fuera.items() if k != "label"} == {
        k: v for k, v in PUNTA.items() if k != "label"
    }
    assert "label" not in _solo_geometria({"id": "x", "code": "PUN-01", "type": "punta"})


def test_la_renumeracion_y_el_guardado_del_plano_nombran_con_el_de_hoy(client, admin):
    _plano(client, admin)
    r = client.post("/api/layout/renumeracion/previo", json={"sedes": None}, headers=admin)
    assert r.status_code == 200, r.text
    sede = [s for s in r.json()["sedes"] if s["sede"] == "NAVE"][0]
    etiquetas = {f["id"]: f["etiqueta"] for f in sede["filas"]}
    assert etiquetas["f-PUN-04"] == "Punta de góndola"
    assert etiquetas["f-BEB-01"] == "Nevera de bebidas"
    assert etiquetas["f-PUN-09"] == "Punta Góndola del fondo"
    assert etiquetas["f-GON-09"] == "Góndola de la casa"

    # El 409 de dos muebles con el mismo nombre los señala con su rótulo.
    revision = client.get("/api/layout/NAVE", headers=admin).json()["updated_at"]
    roto = [dict(f) for f in PLANO_VIEJO]
    roto[5]["code"] = roto[0]["code"]  # la punta nombrada a mano pasa a llamarse PUN-04
    r = client.put("/api/layout/NAVE", json={"fixtures": roto, "base_updated_at": revision}, headers=admin)
    assert r.status_code == 409, r.text
    mensaje = " ".join(r.json()["detail"]["choques"])
    assert "el que hoy se llama «PUN-04» (Punta de góndola)" in mensaje
    assert "el que hoy se llama «PUN-09» (Punta Góndola del fondo)" in mensaje


# ─── Una fila de `spaces` que ya existía ──────────────────────────────────────

#: Como las dejó la aplicación de antes: el nombre del catálogo, con la parte o
#: la participación detrás, y dos que alguien escribió.
FILAS_VIEJAS = {
    "NAVE-PUN-04": "Punta Góndola",
    "NAVE-NEV-03-PU2": "Nevera de Puertas · Puerta 2",
    "NAVE-GON-01-PC1": "Góndola Doble · Participación 1 · cara A",
    "NAVE-PUN-09": "Punta Góndola del fondo",
    "NAVE-ISL-01": "Isla Helados/Cong. · la del pasillo",
}
DE_HOY = {
    "NAVE-PUN-04": "Punta de góndola",
    "NAVE-NEV-03-PU2": "Nevera de puertas · Puerta 2",
    "NAVE-GON-01-PC1": "Góndola doble · Participación 1 · cara A",
    "NAVE-PUN-09": "Punta Góndola del fondo",
    "NAVE-ISL-01": "Isla Helados/Cong. · la del pasillo",
}


def test_una_fila_vieja_se_lee_con_el_nombre_de_hoy_y_no_se_reescribe(client, admin):
    _sembrar(FILAS_VIEJAS)
    for _pasada in (1, 2):  # la segunda pasada no cambia nada
        r = client.get("/api/spaces/", headers=admin)
        assert r.status_code == 200, r.text
        assert {s["code"]: s["name"] for s in r.json() if s["code"] in FILAS_VIEJAS} == DE_HOY
        assert client.get("/api/spaces/by-code/NAVE-PUN-04", headers=admin).json()["name"] == "Punta de góndola"
    # La base queda como estaba: nada se reescribió al leer.
    assert _nombres_en_la_base(list(FILAS_VIEJAS)) == FILAS_VIEJAS
    # Lo sembrado de siempre (los pasillos de la base de demostración) tampoco.
    semilla = {s["code"]: s["name"] for s in client.get("/api/spaces/", headers=admin).json()
               if not s["code"].startswith("NAVE-")}
    assert semilla == {c: n for c, n in _nombres_en_la_base().items() if not c.startswith("NAVE-")}


def test_el_correo_de_un_contrato_nuevo_nombra_el_espacio_viejo_con_el_de_hoy(client, admin, monkeypatch):
    import app.routers.spaces as spaces
    from conftest import esperar_mantenimiento

    esperar_mantenimiento()
    _sembrar({"NAVE-PUN-04": "Punta Góndola", "NAVE-PUN-09": "Punta Góndola del fondo"})
    monkeypatch.setattr(spaces, "correo_configurado", lambda: True)
    monkeypatch.setattr(spaces, "recipients_for", lambda db, sede: {"comercial": ["gerente@super.co"], "montaje": []},
                        raising=False)
    enviados = []
    monkeypatch.setattr(spaces, "send_mail_to_bg", lambda to, asunto, html: enviados.append(html))
    proveedor = client.post("/api/suppliers/", json={"name": "Alpina", "email": "ventas@alpina.co"}, headers=admin).json()
    for codigo in ("NAVE-PUN-04", "NAVE-PUN-09"):
        espacio = client.get(f"/api/spaces/by-code/{codigo}", headers=admin).json()
        r = client.post(f"/api/spaces/{espacio['id']}/leases", headers=admin, json={
            "supplier_id": proveedor["id"], "start_date": str(HOY), "end_date": str(HOY + timedelta(days=30)),
            "monthly_rent": 100_000,
        })
        assert r.status_code in (200, 201), r.text
    todo = "\n".join(enviados)
    assert len(enviados) == 4, len(enviados)  # comercial y proveedor, por contrato
    assert todo.count("NAVE-PUN-04 — Punta de góndola") == 2
    assert "NAVE-PUN-04 — Punta Góndola" not in todo
    # El que alguien escribió a mano sale como lo escribió.
    assert todo.count("NAVE-PUN-09 — Punta Góndola del fondo") == 2


def test_el_recordatorio_de_vencimiento_nombra_el_espacio_con_el_de_hoy(client, admin, monkeypatch):
    from conftest import esperar_mantenimiento
    from app.database import SessionLocal
    from app.services import reminders

    esperar_mantenimiento()
    _sembrar({"NAVE-BEB-01": "Nevera Refrescos"})
    proveedor = client.post("/api/suppliers/", json={"name": "Postobón"}, headers=admin).json()
    espacio = client.get("/api/spaces/by-code/NAVE-BEB-01", headers=admin).json()
    r = client.post(f"/api/spaces/{espacio['id']}/leases", headers=admin, json={
        "supplier_id": proveedor["id"], "start_date": str(HOY - timedelta(days=20)),
        "end_date": str(HOY + timedelta(days=3)), "monthly_rent": 100_000,
    })
    assert r.status_code in (200, 201), r.text
    enviados = []
    monkeypatch.setattr(reminders, "recipients_for", lambda db, sede: {"comercial": ["gerente@super.co"], "montaje": []})
    monkeypatch.setattr(reminders, "send_mail_to", lambda to, asunto, html, *a, **kw: enviados.append(html) or True)
    db = SessionLocal()
    try:
        reminders.check_expiring_leases(db)
    finally:
        db.close()
    assert enviados, "no salió el recordatorio: la prueba no mira nada"
    assert all("NAVE-BEB-01 — Nevera de bebidas" in html for html in enviados)


# ─── Que nadie lo muestre sin traducir ────────────────────────────────────────

#: Lecturas de ``label`` o de ``spaces.name`` que NO pasan por ``nombre_vigente``,
#: con su porqué. Lo que no esté en esta lista ni traduzca en la misma línea,
#: falla.
SIN_TRADUCIR = {
    # Compara el nombre con el CÓDIGO del espacio y, si es el código, lo muda:
    # no lo muestra.
    ("services/renumeracion.py", "nombre = normalizar(space.name)"),
    ("services/renumeracion.py", "space.name = e.ahora"),
    ("services/renumeracion.py", "space.name = _corto(e.ahora, sede_nueva)"),
    # Arma el mueble de la sede de ejemplo: ESCRIBE el rótulo, con los nombres de hoy.
    ("services/sede_de_ejemplo.py",
     'return {"id": f"{PREFIJO_DE_ID}{code}", "code": code, "sede": SEDE, "type": tipo, "label": label,'),
}

_LEE_EL_ROTULO = re.compile(r"""\.get\(\s*["']label["']|\[\s*["']label["']\s*\]|["']label["']\s*:""")
_LEE_EL_NOMBRE = re.compile(r"\b(?:space|pc|espacio|cara_space)\.name\b")


def test_todo_lo_que_muestra_un_nombre_guardado_pasa_por_nombre_vigente(client):
    """Lo guardado no se reescribe, así que quien lo MUESTRA tiene que
    traducirlo. Una lectura nueva del ``label`` de un mueble o del ``name`` de
    un espacio sin ``nombre_vigente`` volvería a mostrar «Punta Góndola» en los
    supermercados que ya existían."""
    mal, vistas = [], 0
    for ruta in sorted(APP.rglob("*.py")):
        rel = ruta.relative_to(APP).as_posix()
        if rel == "services/catalogo_muebles.py":
            continue
        lineas = ruta.read_text(encoding="utf-8").splitlines()
        for n, linea in enumerate(lineas, 1):
            if linea.lstrip().startswith("#"):
                continue
            if not (_LEE_EL_ROTULO.search(linea) or _LEE_EL_NOMBRE.search(linea)):
                continue
            vistas += 1
            if "nombre_vigente(" in linea or (rel, linea.strip()) in SIN_TRADUCIR:
                continue
            mal.append(f"{rel}:{n}: {linea.strip()}")
    assert not mal, "leen un nombre guardado sin `nombre_vigente`:\n" + "\n".join(mal)
    assert vistas >= 15, f"se esperaban las lecturas de la planilla, Caras, la guía, el montaje y los correos; hay {vistas}"
