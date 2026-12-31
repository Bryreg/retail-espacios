"""La compuerta del plan gratis, ruta por ruta, y la guarda de que no aparezca
una ruta nueva que escriba contratos sin pasar por ella (2026-11-23).

**Qué se exige.** Toda ruta que crea, renueva, edita, confirma o cancela un
contrato o una reserva declara una de las tres dependencias de ``app/plan.py``:
``exige_plan_pago``, ``exige_plan_pago_salvo_previa`` (sólo Contratos, por su
vista previa) o ``exige_plan_para_dar_de_baja`` (las cancelaciones). En plan
gratis contestan 402 con ``X-Plan: gratis``; con el plan activo, lo de siempre.

**Cómo se sabe qué rutas escriben contratos**, como en
``test_bitacora_en_toda_escritura.py`` (se lee el código de cada ruta, dos
niveles hacia abajo), por TRES caminos, y alcanza con uno:

1. *Por lo que construye*: la función de la ruta —o una del proyecto a la que
   llama— arma un ``SpaceLease``, una ``ReservaDeEspacio`` o una
   ``Participacion``, o llama a una de las funciones que escriben contratos
   (``ESCRITORAS``).
2. *Por dónde vive*: está bajo un prefijo de contratos (``/api/contratos``,
   ``/api/reservas``, ``/api/participaciones``, ``/api/leases``) o su ruta dice
   ``/leases`` o ``/contrato``.
3. *Por lista*: está en ``TAMBIEN_ESCRIBEN``.

La que se detecta y NO lleva compuerta tiene que estar en ``SIN_COMPUERTA``, con
su porqué. Una ruta nueva que escriba contratos hace fallar esto: o lleva la
compuerta, o entra a la lista con una razón que se pueda leer en una revisión.

**Los planogramas** (decisión del dueño, 2026-11-26): toda ruta que GUARDA un
planograma —el borrador, publicar, los destinos, quién publica— declara
``exige_plan_pago_para_planogramas``, con el mismo criterio que los contratos:
se arma y se ve en pantalla, guardarlo es del plan pago; lo que ya había se ve
y sigue corriendo. Se detectan igual (lo que construyen, lo que llaman, dónde
viven) y las que no la llevan están en ``SIN_COMPUERTA_PLANOGRAMAS``.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import ast
import inspect
import re
import textwrap

from plan_ayudas import fundar

METODOS_QUE_ESCRIBEN = {"POST", "PUT", "PATCH", "DELETE"}

#: Lo que, armado, ES un contrato, una reserva o un término de participación.
MODELOS_DE_CONTRATO = {"SpaceLease", "ReservaDeEspacio", "Participacion"}

#: Funciones del proyecto que escriben contratos o reservas: quien las llama,
#: escribe contratos. (Los módulos se llaman distinto en cada router —
#: ``servicio.guardar``, ``editar_contrato.editar``—, así que se miran por el
#: nombre del atributo junto con el módulo de donde sale.)
ESCRITORAS = {
    ("app.services.vender", "guardar"),
    ("app.services.editar_contrato", "editar"),
    ("app.services.reservas", "confirmar"),
    ("app.services.reservas", "cancelar"),
    ("app.services.participaciones", "alta"),
    ("app.services.participaciones", "editar"),
    ("app.services.participaciones", "confirmar_reserva"),
    ("app.services.participaciones", "cancelar_reserva"),
    ("app.services.participaciones", "renovar"),
    ("app.services.precio_sin_forma", "corregir"),
    ("app.services.precio_sin_forma", "deshacer"),
    ("app.services.alta_de_contrato", "escribir_contrato"),
    ("app.services.importar_del_plano", "aplicar_importacion"),
    ("app.routers.bulk_leases", "confirmar_lote"),
    ("app.services.historial", "anotar_baja"),
}

PREFIJOS_DE_CONTRATOS = ("/api/contratos", "/api/reservas", "/api/participaciones", "/api/leases", "/api/ventas")

#: Rutas que tocan un contrato por un camino que la lectura del código no ve
#: (asignan a una fila ya leída, o lo hace un servicio que no está en
#: ``ESCRITORAS``). Están acá para que la decisión quede escrita: cada una tiene
#: que llevar compuerta o su porqué en ``SIN_COMPUERTA``.
TAMBIEN_ESCRIBEN: set[tuple[str, str]] = {
    ("PUT", "/api/spaces/{space_id}/nota"),
    ("POST", "/api/layout/papelera/{papelera_id}/restaurar"),
    ("POST", "/api/cobros/{lease_id}/cortes"),
    ("DELETE", "/api/cobros/{lease_id}/cortes/{periodo_desde}"),
}

#: Detectadas y SIN compuerta, a propósito.
SIN_COMPUERTA = {
    # Etapa 5 B, la ficha del contrato: «Reenviar» manda otra vez el correo de
    # un contrato que ya existe. No crea, cambia ni cancela ninguno.
    ("POST", "/api/ventas/{clave}/reenviar"): "reenvía el correo de un contrato que ya existe; no escribe contratos",
    # El alta siembra la sede de ejemplo (`services/sede_de_ejemplo.py`):
    # contratos inventados, escritos por el servicio una sola vez al fundar. Es
    # la única escritura de contratos que existe en plan gratis.
    ("POST", "/api/clientes/alta"): "siembra la sede de ejemplo al fundar",
    # Revisa la planilla y no escribe nada: en plan gratis se puede armar y ver.
    ("POST", "/api/leases/bulk/validar"): "revisa la planilla y no escribe",
    # La planometría de un contrato que ya existe: es su montaje, no el
    # contrato. En gratis lo que había sigue corriendo (bajar de pago a gratis).
    ("POST", "/api/leases/{lease_id}/planometria"): "el montaje de un contrato que ya existe",
    ("DELETE", "/api/leases/{lease_id}/planometria"): "el montaje de un contrato que ya existe",
    # El dibujo de una cara por participación: no cambia precio, % ni fechas
    # (regla dura) ni crea términos. Es plano, y el plano es gratis.
    ("PUT", "/api/participaciones/distribucion/borrador"): "el dibujo de la cara, no el contrato",
    ("POST", "/api/participaciones/distribucion/confirmar"): "el dibujo de la cara, no el contrato",
    ("POST", "/api/participaciones/distribucion/descartar"): "el dibujo de la cara, no el contrato",
    # La nota: sólo se frena cuando es la de un contrato o una reserva, adentro
    # (`exigir_plan_pago`); la de un espacio sin contrato se guarda en gratis.
    # Lo prueba `test_plan_gratis.py`.
    ("PUT", "/api/spaces/{space_id}/nota"): "frena adentro, sólo si la nota es de un contrato o una reserva",
    # Borrar una sede cierra sus contratos (los archiva) y restaurarla los
    # reabre: es el plano, no hace contratos nuevos. Lo de siempre.
    ("DELETE", "/api/layout/{sede}"): "borrar la sede archiva sus contratos; no crea ninguno",
    ("POST", "/api/layout/papelera/{papelera_id}/restaurar"): "restaura lo que el borrado cerró; no crea contratos",
    # Los cortes de un contrato que se cobra por ventas: la operación de un
    # contrato que ya existe.
    ("POST", "/api/cobros/{lease_id}/cortes"): "carga lo vendido de un contrato que ya existe",
    # Etapa 5 C: el «Deshacer» de «Anotar las ventas» (10 minutos).
    ("DELETE", "/api/cobros/{lease_id}/cortes/{periodo_desde}"): "saca un corte recién cargado de un contrato que ya existe",
}


def _planas(rutas, prefijo=""):
    from fastapi.routing import APIRoute

    for r in rutas:
        original = getattr(r, "original_router", None)
        if original is not None:
            extra = getattr(getattr(r, "include_context", None), "prefix", "") or ""
            yield from _planas(original.routes, prefijo + extra)
        elif isinstance(r, APIRoute):
            yield prefijo + r.path, r


def _dependencias(dependant):
    for d in dependant.dependencies:
        yield d.call
        yield from _dependencias(d)


def _arbol(funcion):
    try:
        return ast.parse(textwrap.dedent(inspect.getsource(funcion)))
    except (OSError, TypeError, SyntaxError):
        return None


def _nombres_de(funcion) -> dict:
    """Los globales de la función más lo que importa ADENTRO (``from app.x
    import f`` o ``from app.services import x`` escritos en el cuerpo)."""
    import importlib

    nombres = dict(getattr(funcion, "__globals__", {}))
    arbol = _arbol(funcion)
    for nodo in ast.walk(arbol) if arbol is not None else ():
        if isinstance(nodo, ast.ImportFrom) and (nodo.module or "").startswith("app"):
            try:
                modulo = importlib.import_module(nodo.module)
            except ImportError:
                continue
            for alias in nodo.names:
                valor = getattr(modulo, alias.name, None)
                if valor is None:
                    try:
                        valor = importlib.import_module(f"{nodo.module}.{alias.name}")
                    except ImportError:
                        continue
                nombres[alias.asname or alias.name] = valor
    return nombres


def _escribe_contratos(funcion, profundidad: int = 2, _vistas=None) -> bool:
    return _escribe(funcion, MODELOS_DE_CONTRATO, ESCRITORAS, profundidad, _vistas)


def _escribe(funcion, modelos, escritoras, profundidad: int = 2, _vistas=None) -> bool:
    _vistas = _vistas if _vistas is not None else set()
    if funcion in _vistas:
        return False
    _vistas.add(funcion)
    arbol = _arbol(funcion)
    if arbol is None:
        return False
    nombres = _nombres_de(funcion)
    llamadas = []
    for nodo in ast.walk(arbol):
        if not isinstance(nodo, ast.Call):
            continue
        f = nodo.func
        if isinstance(f, ast.Name):
            if f.id in modelos:
                return True
            objetivo = nombres.get(f.id)
        elif isinstance(f, ast.Attribute) and isinstance(f.value, ast.Name):
            modulo = nombres.get(f.value.id)
            objetivo = getattr(modulo, f.attr, None) if inspect.ismodule(modulo) else None
        else:
            objetivo = None
        if inspect.isfunction(objetivo) and (objetivo.__module__ or "").startswith("app."):
            if (objetivo.__module__, objetivo.__name__) in escritoras:
                return True
            llamadas.append(objetivo)
    if profundidad <= 0:
        return False
    return any(_escribe(otra, modelos, escritoras, profundidad - 1, _vistas) for otra in llamadas)


def _por_donde_vive(path: str) -> bool:
    return (any(path == p or path.startswith(p + "/") for p in PREFIJOS_DE_CONTRATOS)
            or "/leases" in path or "/contrato" in path)


def _rutas_que_escriben_contratos(app):
    """``{(método, path): (ruta, por_qué)}`` de las que hay que mirar."""
    fuera = {}
    for path, ruta in _planas(app.routes):
        for metodo in sorted(set(ruta.methods or ()) & METODOS_QUE_ESCRIBEN):
            if (metodo, path) in TAMBIEN_ESCRIBEN:
                fuera[(metodo, path)] = (ruta, "lista")
            elif _escribe_contratos(ruta.endpoint):
                fuera[(metodo, path)] = (ruta, "código")
            elif _por_donde_vive(path):
                fuera[(metodo, path)] = (ruta, "ruta")
    return fuera


def _compuertas():
    from app.plan import exige_plan_pago, exige_plan_pago_salvo_previa, exige_plan_para_dar_de_baja

    return {exige_plan_pago, exige_plan_pago_salvo_previa, exige_plan_para_dar_de_baja}


def _con_compuerta(app) -> dict:
    """``{(método, path): la compuerta que lleva}`` de TODAS las rutas."""
    compuertas = _compuertas()
    fuera = {}
    for path, ruta in _planas(app.routes):
        suyas = compuertas & set(_dependencias(ruta.dependant))
        for metodo in sorted(set(ruta.methods or ())):
            if suyas:
                fuera[(metodo, path)] = suyas
    return fuera


# ════════════════════════════════════════════════════════════════════════════
# La guarda
# ════════════════════════════════════════════════════════════════════════════

def test_toda_ruta_que_escribe_contratos_pasa_por_la_compuerta(client):
    from app.main import app

    miradas = _rutas_que_escriben_contratos(app)
    con = _con_compuerta(app)
    assert len(miradas) >= 20, f"sólo se detectaron {len(miradas)} rutas: ¿cambió cómo se registran?"

    faltan = [
        f"{metodo} {path} ({ruta.endpoint.__module__}.{ruta.endpoint.__name__}; detectada por {por})"
        for (metodo, path), (ruta, por) in sorted(miradas.items())
        if (metodo, path) not in con and (metodo, path) not in SIN_COMPUERTA
    ]
    assert not faltan, (
        "escriben contratos o reservas sin la compuerta del plan (`Depends(exige_plan_pago)`), "
        "y no están en SIN_COMPUERTA con su porqué:\n  " + "\n  ".join(faltan)
    )
    # La lista de excusas no guarda rutas que ya no existen ni que ya tienen compuerta.
    todas = {(m, p) for p, r in _planas(app.routes) for m in (r.methods or ())}
    assert sorted(set(SIN_COMPUERTA) - todas) == [], "SIN_COMPUERTA nombra rutas que ya no existen"
    assert sorted(set(SIN_COMPUERTA) & set(con)) == [], "SIN_COMPUERTA nombra rutas que ya llevan compuerta"
    assert sorted(set(SIN_COMPUERTA) - set(miradas)) == [], "SIN_COMPUERTA excusa rutas que nadie acusa"
    assert sorted(TAMBIEN_ESCRIBEN - todas) == []


def test_las_rutas_del_encargo_llevan_compuerta(client):
    """Las que el dueño nombró, escritas una por una: si alguien le saca la
    compuerta a una, falla acá aunque la detección de arriba cambie."""
    from app.main import app
    from app.plan import exige_plan_pago, exige_plan_pago_salvo_previa, exige_plan_para_dar_de_baja

    con = _con_compuerta(app)
    crear = {
        ("POST", "/api/spaces/{space_id}/leases"),                       # la ruta vieja
        ("POST", "/api/leases/bulk/confirmar"),                          # la planilla / carga masiva
        ("POST", "/api/reservas/{reserva_id}/confirmar"),                # reserva → contrato
        ("POST", "/api/participaciones/"),                               # participaciones
        ("PATCH", "/api/participaciones/{participacion_id}"),
        ("POST", "/api/participaciones/{participacion_id}/confirmar"),
        ("POST", "/api/participaciones/{participacion_id}/renovar"),     # renovar
        ("POST", "/api/layout/importacion/aplicar"),                     # importación desde el plano
        ("POST", "/api/layout/{sede}/repisas/{fixture_id}/{slot_id}/contrato"),  # repisas del 3D
        ("POST", "/api/contratos/precio-sin-forma/corregir"),
        ("POST", "/api/contratos/precio-sin-forma/deshacer"),
        ("POST", "/api/ventas/firmar"),                                  # firmar un apartado de varios muebles
    }
    for ruta in sorted(crear):
        assert con.get(ruta) == {exige_plan_pago}, ruta
    # Contratos (Vender, renovar y editar) y la venta de varios muebles (etapa 4,
    # la misma vista previa de Vender): las únicas con vista previa.
    assert con.get(("POST", "/api/contratos/vender")) == {exige_plan_pago_salvo_previa}
    assert con.get(("POST", "/api/ventas")) == {exige_plan_pago_salvo_previa}
    # Editar el contrato entero de un proveedor (2026-12-31): es «Editar
    # contrato» de varios muebles, con la misma vista previa.
    assert con.get(("POST", "/api/ventas/{clave}/editar")) == {exige_plan_pago_salvo_previa}
    assert sorted(r for r, c in con.items() if exige_plan_pago_salvo_previa in c) == [
        ("POST", "/api/contratos/vender"), ("POST", "/api/ventas"), ("POST", "/api/ventas/{clave}/editar")], \
        "`exige_plan_pago_salvo_previa` deja pasar `?validar=1`: en otra ruta sería una llave maestra"
    bajas = {
        ("DELETE", "/api/spaces/{space_id}/leases/{lease_id}"),
        ("DELETE", "/api/reservas/{reserva_id}"),
        ("POST", "/api/participaciones/{participacion_id}/cancelar"),
        ("POST", "/api/planogramas/retirar"),                            # retirar un planograma (2026-11-28)
        ("POST", "/api/ventas/{clave}/terminar"),                        # terminar desde la ficha (etapa 5 B)
        ("POST", "/api/planogramas/panel/corregir/retirar"),            # Datos por corregir (etapa 5 E)
        ("POST", "/api/planogramas/panel/corregir/retirar/deshacer"),   # y su «Deshacer»
    }
    for ruta in sorted(bajas):
        assert con.get(ruta) == {exige_plan_para_dar_de_baja}, ruta
    # Y ninguna lectura lleva compuerta: en gratis todo se ve.
    assert [r for r in con if r[0] in ("GET", "HEAD")] == []


# ════════════════════════════════════════════════════════════════════════════
# Cada ruta, de verdad
# ════════════════════════════════════════════════════════════════════════════

def _url(path: str) -> str:
    """La ruta con valores cualesquiera: la compuerta contesta antes de mirar
    nada del pedido."""
    return re.sub(r"\{[^}]+\}", "1", path)


def test_en_gratis_cada_ruta_con_compuerta_contesta_402_y_con_el_plan_activo_no(gratis, admin):
    from app.main import app
    from app.plan import CONTRATOS_SON_DEL_PLAN_PAGO
    from app.services import plan as plan_srv

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    rutas = sorted(_con_compuerta(app))
    # 15 de contratos y reservas, más «Retirar el planograma publicado»
    # (2026-11-28), que lleva la de las bajas, y la venta de varios muebles
    # con su «firmar» (etapa 4), y «Terminar contrato» de la ficha del
    # contrato (etapa 5 B), que lleva la de las bajas. Etapa 5 C: «Darle 7
    # días más» y su «Deshacer» (la del plan pago) y «Soltarlo ya» (la de las
    # bajas), de los apartados del Panel de ventas. Etapa 5 D, «Datos por
    # corregir»: «Pasarlo a la base» y «Ponerle su %» con su «Deshacer» (la del
    # plan pago) y el «Deshacer» de pasarlo a la base (la de las bajas). Etapa 5 E:
    # «Retirar el planograma» de una cara que ya no está y su «Deshacer» (la de las bajas).
    # 2026-12-31: editar el contrato entero de un proveedor (la de Contratos).
    assert len(rutas) == 29, rutas

    for metodo, path in rutas:
        r = gratis.request(metodo, _url(path), headers=duena)
        assert r.status_code == 402, (metodo, path, r.status_code, r.text)
        assert r.headers.get("x-plan") == "gratis", (metodo, path)
        assert "x-estado-cuenta" not in r.headers
        assert r.json()["detail"] == CONTRATOS_SON_DEL_PLAN_PAGO

        # Galerías (sin fila de plan) no ve nunca ese 402: su pedido sigue hasta
        # la validación de siempre.
        g = gratis.request(metodo, _url(path), headers=admin)
        assert g.status_code != 402 and "x-plan" not in g.headers, (metodo, path, g.status_code)

    # Con el plan activo, las mismas rutas del mismo supermercado dejan de cortar.
    plan_srv.activar_plan("mercadonuevo", origen="operadora", referencia_pago="TRF-1", actor="op@x.example")
    for metodo, path in rutas:
        r = gratis.request(metodo, _url(path), headers=duena)
        assert r.status_code != 402 and "x-plan" not in r.headers, (metodo, path, r.status_code)


def test_la_vista_previa_no_es_una_llave_maestra(gratis):
    """``?validar=1`` deja pasar SÓLO en Contratos y en la venta de varios
    muebles, y ahí no escribe nada. En cualquier otra ruta con compuerta, el
    parámetro no cambia el 402."""
    from app.main import app

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    for metodo, path in sorted(_con_compuerta(app)):
        if path in ("/api/contratos/vender", "/api/ventas", "/api/ventas/{clave}/editar"):
            continue
        for valor in ("1", "true", "on"):
            r = gratis.request(metodo, _url(path), headers=duena, params={"validar": valor})
            assert r.status_code == 402, (metodo, path, valor, r.status_code)
    # En Contratos: lo que FastAPI lee como «no validar» sigue cortando.
    for valor in ("0", "false", "no", ""):
        r = gratis.post("/api/contratos/vender", headers=duena, params={"validar": valor}, json={})
        assert r.status_code in (402, 422), (valor, r.status_code)
        if r.status_code == 422:
            # un valor que FastAPI no entiende como booleano: tampoco escribe
            assert valor == ""
    r = gratis.post("/api/contratos/vender", headers=duena, params={"validar": "0"}, json={})
    assert r.status_code == 402
    # La venta de varios muebles, igual, y editar el contrato entero.
    for valor in ("0", "false", "no"):
        r = gratis.post("/api/ventas", headers=duena, params={"validar": valor}, json={})
        assert r.status_code == 402, (valor, r.status_code)
        r = gratis.post("/api/ventas/c1/editar", headers=duena, params={"validar": valor}, json={})
        assert r.status_code == 402, (valor, r.status_code)


def test_lo_que_no_es_contrato_sigue_andando_en_gratis(gratis):
    """El plano, las tarifas, las temporadas, el equipo y los proveedores no
    llevan compuerta. Los planogramas se LEEN en gratis; guardarlos (aquí, un
    destino) es del plan pago desde el 2026-11-26."""
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    muebles = [{"id": "f-NAVE-GON-01", "code": "GON-01", "sede": "NAVE", "type": "gondola", "gondolaType": "double",
                "label": "Góndola doble", "cx": 3, "cz": 3, "rotY": 0, "w": 2.4, "d": 0.9, "h": 1.8,
                "rentable": False}]
    assert gratis.put("/api/layout/NAVE", headers=duena, json={"fixtures": muebles, "base_updated_at": None}).status_code == 200
    assert gratis.put("/api/layout/rates", headers=duena, json={"default": {"gondola": 450_000}, "by_sede": {}}).status_code == 200
    r = gratis.get("/api/layout/seasons", headers=duena)
    assert r.status_code == 200
    assert gratis.post("/api/suppliers/", headers=duena, json={"name": "Proveedor Nuevo"}).status_code == 201
    r = gratis.post("/api/usuarios/invitar", headers=duena, json={"email": "beto@mercado.example", "rol": "admin"})
    assert r.status_code == 200, r.text
    r = gratis.post("/api/planogramas/destinos", headers=duena,
                    json={"sede": "NAVE", "nombre": "Aceites", "tipo": "categoria", "color": "d1"})
    assert r.status_code == 402 and r.headers.get("x-plan") == "gratis", r.text
    cara = gratis.get("/api/planogramas/cara", headers=duena, params={"sede": "NAVE", "fixture_id": "f-NAVE-GON-01", "cara": "A"})
    assert cara.status_code == 200, cara.text
    # La planilla se puede revisar (no escribe); confirmarla es del plan pago.
    lote = {"sede": "NAVE", "filas": []}
    assert gratis.post("/api/leases/bulk/validar", headers=duena, json=lote).status_code == 200
    assert gratis.post("/api/leases/bulk/confirmar", headers=duena, json=lote).status_code == 402


# ════════════════════════════════════════════════════════════════════════════
# Los planogramas (2026-11-26)
# ════════════════════════════════════════════════════════════════════════════

#: Lo que, armado, ES (parte de) un planograma: el borrador y sus piezas, una
#: versión, un destino, quién publica, el aviso y la revisión del montaje.
MODELOS_DE_PLANOGRAMA = {
    "Planograma", "VersionDePlanograma", "PiezaDePlanograma", "Destino", "AjusteDePlanograma",
    "MontajeDePlanograma", "RevisionDePlanograma", "FotoDeGuia",
}

ESCRITORAS_DE_PLANOGRAMAS = {
    ("app.services.planogramas", "guardar_borrador"),
    ("app.services.planogramas", "descartar_borrador"),
    ("app.services.planogramas", "publicar"),
    ("app.services.planogramas", "crear_destino"),
    ("app.services.planogramas", "cambiar_destino"),
    ("app.services.planogramas", "poner_quien_publica"),
    ("app.services.supervision_planogramas", "avisar"),
    ("app.services.supervision_planogramas", "revisar"),
}

PREFIJOS_DE_PLANOGRAMAS = ("/api/planogramas", "/api/guia")

#: Las que escriben algo de un planograma y NO llevan la compuerta, a
#: propósito: lo que ya había se ve y sigue corriendo (bajar de pago a gratis).
SIN_COMPUERTA_PLANOGRAMAS = {
    ("POST", "/api/planogramas/descartar"):
        "borra un borrador, que nunca fue una instrucción de montaje; no guarda nada nuevo",
    ("POST", "/api/planogramas/guia/enlace"):
        "el enlace de una versión ya publicada: es leer su guía, no guardar un planograma",
    ("POST", "/api/planogramas/guia/enviar"):
        "manda la guía de una versión ya publicada: lo que había sigue corriendo",
    ("POST", "/api/planogramas/supervision/revisar"):
        "revisa el montaje de una versión ya publicada: lo que había sigue corriendo",
    ("POST", "/api/guia/aviso"):
        "quien monta avisa desde el enlace de una versión ya publicada (sin sesión del supermercado)",
    ("POST", "/api/guia/foto"):
        "la foto del montaje, desde el enlace de una versión ya publicada",
    # «Retirar el planograma publicado» (2026-11-28, decisión del dueño): es
    # DAR DE BAJA, no guardar algo nuevo. Lleva la compuerta de las bajas
    # (`exige_plan_para_dar_de_baja`, ver `test_las_rutas_del_encargo…`) y no
    # pide que la sede esté en el plan: quien quiere dejar de pagarla tiene
    # que poder retirarlo.
    ("POST", "/api/planogramas/retirar"):
        "retirar es dar de baja: lleva la compuerta de las bajas, no la de guardar",
    # Etapa 5 E, el Panel de planogramas: lo que no guarda un planograma nuevo.
    ("POST", "/api/planogramas/panel/recordar"):
        "manda otra vez la guía de una versión ya publicada: lo que había sigue corriendo",
    ("POST", "/api/planogramas/panel/rearmar"):
        "revisa el montaje de una versión ya publicada y manda su guía: lo que había sigue corriendo",
    ("POST", "/api/planogramas/panel/deshacer-revision"):
        "deshace una revisión del montaje de una versión ya publicada",
    ("POST", "/api/planogramas/panel/corregir/dejar"):
        "sólo anota en la bitácora que el producto se deja: no guarda nada del planograma",
    ("POST", "/api/planogramas/panel/corregir/dejar/deshacer"):
        "sólo anota en la bitácora: no guarda nada del planograma",
    ("POST", "/api/planogramas/panel/corregir/retirar"):
        "retirar es dar de baja: lleva la compuerta de las bajas, no la de guardar",
    ("POST", "/api/planogramas/panel/corregir/retirar/deshacer"):
        "deshace un retiro de hace 10 minutos: lleva la compuerta de las bajas, como retirar",
    # Ronda 17: «Ahora no» de una sugerencia de reparto. No guarda nada del planograma.
    ("POST", "/api/planogramas/panel/sugerencias/ahora-no"):
        "sólo anota en la bitácora que la sugerencia se deja para el mes que viene: no guarda nada del planograma",
    ("POST", "/api/planogramas/panel/sugerencias/ahora-no/deshacer"):
        "sólo anota en la bitácora: no guarda nada del planograma",
}

#: Las que el dueño nombró como «guardar un planograma», una por una.
GUARDAN_PLANOGRAMAS = {
    ("PUT", "/api/planogramas/borrador"),
    ("POST", "/api/planogramas/publicar"),
    ("POST", "/api/planogramas/destinos"),
    ("PATCH", "/api/planogramas/destinos/{destino_id}"),
    ("PUT", "/api/planogramas/ajustes"),
    # Etapa 5 E: «Quitarlo del borrador» (y su «Deshacer») guarda el borrador.
    ("POST", "/api/planogramas/panel/corregir/quitar"),
    ("POST", "/api/planogramas/panel/corregir/quitar/deshacer"),
}


def _rutas_que_escriben_planogramas(app):
    fuera = {}
    for path, ruta in _planas(app.routes):
        for metodo in sorted(set(ruta.methods or ()) & METODOS_QUE_ESCRIBEN):
            if _escribe(ruta.endpoint, MODELOS_DE_PLANOGRAMA, ESCRITORAS_DE_PLANOGRAMAS):
                fuera[(metodo, path)] = (ruta, "código")
            elif any(path == p or path.startswith(p + "/") for p in PREFIJOS_DE_PLANOGRAMAS):
                fuera[(metodo, path)] = (ruta, "ruta")
    return fuera


def _con_compuerta_de_planogramas(app) -> set:
    from app.plan import exige_plan_pago_para_planogramas

    return {(m, path) for path, r in _planas(app.routes) for m in (r.methods or ())
            if exige_plan_pago_para_planogramas in set(_dependencias(r.dependant))}


def test_toda_ruta_que_guarda_planogramas_pasa_por_la_compuerta(client):
    from app.main import app

    miradas = _rutas_que_escriben_planogramas(app)
    con = _con_compuerta_de_planogramas(app)
    assert len(miradas) >= 11, f"sólo se detectaron {len(miradas)} rutas: ¿cambió cómo se registran?"
    faltan = [
        f"{metodo} {path} ({ruta.endpoint.__module__}.{ruta.endpoint.__name__}; detectada por {por})"
        for (metodo, path), (ruta, por) in sorted(miradas.items())
        if (metodo, path) not in con and (metodo, path) not in SIN_COMPUERTA_PLANOGRAMAS
    ]
    assert not faltan, (
        "guardan un planograma sin la compuerta del plan (`exige_plan_pago_para_planogramas`), "
        "y no están en SIN_COMPUERTA_PLANOGRAMAS con su porqué:\n  " + "\n  ".join(faltan)
    )
    assert sorted(set(SIN_COMPUERTA_PLANOGRAMAS) & con) == [], "excusa rutas que ya llevan compuerta"
    assert sorted(set(SIN_COMPUERTA_PLANOGRAMAS) - set(miradas)) == [], "excusa rutas que nadie acusa"
    # Las del encargo, una por una, y sólo ésas: ninguna lectura la lleva.
    assert con == GUARDAN_PLANOGRAMAS, sorted(con ^ GUARDAN_PLANOGRAMAS)
    # Y ninguna lleva a la vez la de contratos (sería otro texto y otro rol).
    contratos = _con_compuerta(app)
    assert sorted(set(contratos) & con) == []


def test_en_gratis_guardar_un_planograma_contesta_402_y_con_el_plan_activo_no(gratis, admin):
    from app.plan import PLANOGRAMAS_SON_DEL_PLAN_PAGO
    from app.services import plan as plan_srv

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    for metodo, path in sorted(GUARDAN_PLANOGRAMAS):
        r = gratis.request(metodo, _url(path), headers=duena, json={})
        assert r.status_code == 402, (metodo, path, r.status_code, r.text)
        assert r.headers.get("x-plan") == "gratis", (metodo, path)
        assert r.json()["detail"] == PLANOGRAMAS_SON_DEL_PLAN_PAGO
        # Galerías (sin fila de plan): lo de siempre.
        g = gratis.request(metodo, _url(path), headers=admin, json={})
        assert g.status_code != 402 and "x-plan" not in g.headers, (metodo, path, g.status_code)

    plan_srv.activar_plan("mercadonuevo", origen="operadora", referencia_pago="TRF-1", actor="op@x.example")
    for metodo, path in sorted(GUARDAN_PLANOGRAMAS):
        r = gratis.request(metodo, _url(path), headers=duena, json={})
        assert r.status_code != 402 and "x-plan" not in r.headers, (metodo, path, r.status_code)


# ════════════════════════════════════════════════════════════════════════════
# El cobro por sede (2026-11-27): las mismas dependencias marcan la sesión
# ════════════════════════════════════════════════════════════════════════════

def test_con_el_cobro_por_sede_las_compuertas_que_guardan_marcan_la_sesion(client):
    """Las rutas que GUARDAN contratos, reservas o planogramas no tienen que
    saber de dónde sacar la sede: la dependencia que ya declaran marca la
    sesión del pedido (``cobro_por_sede.marcar``) y, al guardar, se mira la
    sede de lo que se escribe. Las de baja NO marcan (cancelar no es guardar
    algo nuevo). Si alguien saca la marca de una, esto falla."""
    from app import plan

    for dep in (plan.exige_plan_pago, plan.exige_plan_pago_salvo_previa, plan.exige_plan_pago_para_planogramas):
        fuente = inspect.getsource(dep)
        assert "_marcar_por_sede(db, cliente)" in fuente, dep.__name__
        assert "Depends(get_db)" in fuente, dep.__name__
    assert "_marcar_por_sede" not in inspect.getsource(plan.exige_plan_para_dar_de_baja)
    # La vista previa vuelve ANTES de marcar: no escribe nada.
    previa = inspect.getsource(plan.exige_plan_pago_salvo_previa)
    assert previa.index("return") < previa.index("_marcar_por_sede")
    # La compuerta directa (la nota del espacio) marca cuando recibe la sesión.
    assert "_marcar_por_sede(db, cliente)" in inspect.getsource(plan.exigir_plan_pago)


def test_con_el_cobro_por_sede_cada_ruta_marcada_frena_una_sede_fuera_del_plan(client, monkeypatch):
    """Con el interruptor encendido y el cliente en la regla, toda ruta con una
    compuerta que guarda deja la marca en la MISMA sesión que recibe la ruta
    (FastAPI da una por pedido): se comprueba con la marca puesta a mano en
    una sesión de esa base, sin depender de cada cuerpo de pedido."""
    from app.clientes import buscar, sesion_de
    from app.services import cobro_por_sede

    monkeypatch.setenv("COBRO_POR_SEDE", "1")
    monkeypatch.setattr(cobro_por_sede, "aplica_a", lambda slug: True)
    monkeypatch.setattr(cobro_por_sede, "nombres_en_el_plan", lambda slug, db=None, dia=None: {"NORTE"})
    duena = fundar(client, "uid-z", "z@mercado.example", "zeta", "Zeta")
    assert duena
    db = sesion_de(buscar("zeta"))
    try:
        from app.models.planogramas import Destino

        cobro_por_sede.marcar(db, buscar("zeta"))
        db.add(Destino(sede="SUR", nombre="X", tipo="categoria", color="d1"))
        try:
            db.flush()
            raise AssertionError("tenía que frenar")
        except cobro_por_sede.SedeFueraDelPlan as e:
            assert e.sedes == ["SUR"]
        db.rollback()
        db.add(Destino(sede="NORTE", nombre="X", tipo="categoria", color="d1"))
        db.flush()
    finally:
        db.rollback()
        db.close()
