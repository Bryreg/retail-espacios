"""El conector Siesa (decisión del dueño, 2026-11-30): RECABRA LEE de Siesa Hub.

Todo contra un Siesa SIMULADO (``tests/siesa_simulado.py``): ninguna prueba
llama a Siesa de verdad. Una prueba (o más) por cada regla del dueño:

1. El interruptor (``CONECTOR_SIESA`` + ``INTEGRACION_ERP``); apagado, como hoy.
2. Un solo camino: Siesa o la API, nunca los dos; lo recibido no se borra.
3. Las credenciales: cifradas, sin ``LLAVE_DE_CREDENCIALES`` no se conecta, nunca
   vuelven enteras, ni a la bitácora, ni a los logs, ni a la base del cliente;
   se borran al desconectar y con el supermercado.
4. Sólo GET a la ruta de lectura; producción sin dirección no está disponible.
5. Sedes: una con un centro, un centro con una sede; sin emparejar no se lee.
6. Productos: el ID es el de Siesa; código de barras de la extensión;
   categoría vacía.
7. La base: bruta − descuentos − devoluciones netas, sin impuestos.
8. Nunca ventas de otro proveedor: compartidos fuera; compras caídas → no se
   propone; decisión, bitácora, vuelta a «por revisar»; un corte guardado no cambia.
9. El corte: la cuenta, los días con datos y los compartidos fuera.
10. Cuándo lee: incremental, reanudable, una vez por noche, con candado; la
    primera vez desde el corte pendiente más antiguo.
11. Errores con palabras de persona; Siesa caído → sigue con lo último.
12. «Probar la conexión» dice cuál consulta falla.
13. Roles. 14. Constancia y aislamiento.

«Hoy» es el 30 de noviembre de 2026 en Colombia (``RELOJ``).
"""
import json
import logging
from datetime import date, timedelta
from pathlib import Path

import pytest

from plan_ayudas import fundar, miembro, operadora, plano
from siesa_simulado import CREDENCIALES, COMPANIA, PRODUCTOS, SiesaSimulado, base_de, escenario

RELOJ = pytest.mark.reloj("2026-11-30T15:00:00+00:00")
HOY = date(2026, 11, 30)
LLAVE = "llave-de-prueba-para-cifrar-credenciales-0123456789"
FORM = {"id_compania": COMPANIA, "client_id": CREDENCIALES["client_id"], "conni_key": CREDENCIALES["ConniKey"],
        "conni_token": CREDENCIALES["ConniToken"], "ambiente": "pruebas"}
SECRETOS = (CREDENCIALES["client_id"], CREDENCIALES["ConniKey"], CREDENCIALES["ConniToken"])


@pytest.fixture()
def encendido(monkeypatch):
    monkeypatch.setenv("INTEGRACION_ERP", "1")
    monkeypatch.setenv("CONECTOR_SIESA", "1")
    monkeypatch.setenv("LLAVE_DE_CREDENCIALES", LLAVE)
    monkeypatch.delenv("SIESA_URL_PRODUCCION", raising=False)


@pytest.fixture()
def sim(monkeypatch, encendido):
    from app.services import siesa

    monkeypatch.setattr(siesa, "EN_HILO", False)
    return SiesaSimulado(escenario(HOY)).instalar(monkeypatch)


@pytest.fixture()
def escena(client, encendido, monkeypatch):
    """La operadora y dos supermercados en plan pago, cada uno con su dueña,
    sedes CENTRO, NORTE y ESTADIO (y el segundo, NAVE)."""
    op = operadora(client, monkeypatch)
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    ana = fundar(client, "uid-a", "ana@laceiba.example", "laceiba", "La Ceiba")
    bea = fundar(client, "uid-b", "bea@otro.example", "otro", "Otro Mercado")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    plano(client, ana, "CENTRO", ("PUN-01", "PUN-02", "PUN-03"))
    plano(client, ana, "NORTE", ("PUN-01",))
    plano(client, ana, "ESTADIO", ("PUN-01",))
    plano(client, bea, "NAVE", ("PUN-01",))
    return op, ana, bea


def _bd(slug):
    from app.clientes import buscar, sesion_de

    return sesion_de(buscar(slug))


def _bitacora(slug):
    from app.models.models import AuditEntry

    db = _bd(slug)
    try:
        return [(a.rol, a.accion, a.detalle or "") for a in db.query(AuditEntry).order_by(AuditEntry.id).all()]
    finally:
        db.close()


def conectar(client, cab, **extra):
    r = client.post("/api/integracion/app/siesa/conectar", headers=cab, json={**FORM, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def emparejar(client, cab, sede, co):
    r = client.put(f"/api/integracion/app/siesa/sedes/{sede}", headers=cab, json={"id_co": co})
    assert r.status_code == 200, r.text
    return r.json()


def leer(slug="laceiba", **topes):
    from app.services import siesa

    return siesa.leer(slug, **topes)


def vender(client, cab, espacio, *, sede="CENTRO", desde="2026-10-01", hasta="2027-02-28", proveedor="Lácteos del Valle",
           porcentaje=8):
    cuerpo = {"sede": sede, "proveedor": proveedor, "marca": "Marca Uno", "tipo": "contrato",
              "desde": desde, "hasta": hasta, "cobro": {"modo": "ventas", "porcentaje": porcentaje, "corte": "mensual"},
              "lineas": [{"espacio": espacio, "valor": 0, "modo_precio": "total", "valor_tecleado": 0}]}
    r = client.post("/api/contratos/vender", headers=cab, json=cuerpo)
    assert r.status_code == 200, r.text
    return r.json()["contratos"][0]["lease_id"]


def poner_nit(client, cab, nombre, nit):
    provs = client.get("/api/integracion/app/proveedores", headers=cab).json()["proveedores"]
    pid = next(p["id"] for p in provs if p["nombre"] == nombre)
    r = client.put(f"/api/integracion/app/proveedores/{pid}/nit", headers=cab, json={"nit": nit})
    assert r.status_code == 200, r.text
    return pid


def propuesta(client, cab, lease, desde="2026-10-01", hasta="2026-10-31"):
    r = client.get("/api/integracion/app/ventas-del-periodo", headers=cab,
                   params={"lease_id": lease, "desde": desde, "hasta": hasta})
    assert r.status_code == 200, r.text
    return r.json()


def _esperado(tablas, ids, co="001", desde=date(2026, 10, 1), hasta=date(2026, 10, 31)):
    ext = {f["f120_id"]: 9000 + i for i, f in enumerate(tablas["API_v2_Items"], start=1)}
    b = d = v = 0.0
    for i in ids:
        x = base_de(tablas["enterprise_vts_acum_ventas_fecha_v1"], co, ext[i], desde, hasta)
        b, d, v = b + x[0], d + x[1], v + x[2]
    return round(b), round(d), round(v)


@pytest.fixture()
def lista(client, escena, sim):
    """La Ceiba conectada, CENTRO y NORTE emparejadas (ESTADIO no), Lácteos del
    Valle con un contrato por % en CENTRO desde el 1 de octubre y su NIT, y
    una lectura completa."""
    op, ana, bea = escena
    lease = vender(client, ana, "PUN-01")
    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    conectar(client, ana)
    leer()  # la primera: trae los centros (todavía sin sedes emparejadas)
    emparejar(client, ana, "CENTRO", "001")
    emparejar(client, ana, "NORTE", "002")
    _forzar_otra_vuelta("laceiba")
    assert leer()["terminada"] is True
    return op, ana, bea, lease


def _forzar_otra_vuelta(slug):
    from app.models.siesa import LecturaSiesa

    db = _bd(slug)
    try:
        for f in db.query(LecturaSiesa).all():
            f.ultimo_dia_nocturno = None
        db.commit()
    finally:
        db.close()


# ════════════════════════════════════════════════════════════════════════════
# 1. El interruptor: apagado, como hoy
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
@pytest.mark.parametrize("apagar", ["CONECTOR_SIESA", "INTEGRACION_ERP"])
def test_apagado_sus_rutas_no_existen_y_nada_cambia(client, escena, monkeypatch, apagar):
    _op, ana, _bea = escena
    monkeypatch.delenv(apagar)
    admin = miembro(client, "laceiba", "beto@laceiba.example", "admin")
    trabajador = miembro(client, "laceiba", "tito@laceiba.example", "worker")
    for cab in (ana, admin, trabajador):
        for metodo, ruta in (("get", ""), ("post", "/probar"), ("post", "/conectar"), ("delete", ""),
                             ("post", "/leer"), ("get", "/sedes"), ("put", "/sedes/CENTRO"), ("get", "/compartidos"),
                             ("put", "/compartidos/1"), ("get", "/contratos")):
            r = getattr(client, metodo)(f"/api/integracion/app/siesa{ruta}", headers=cab,
                                        **({"json": FORM} if metodo in ("post", "put") else {}))
            assert r.status_code == 404, (apagar, ruta, r.status_code)
    assert client.get("/api/integracion/app/siesa").status_code == 401
    if apagar == "CONECTOR_SIESA":
        d = client.get("/api/integracion/app/disponible", headers=ana).json()
        assert "siesa" not in d, "apagado, la pantalla no se entera"
        # La integración por API sigue como siempre.
        assert client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "ERP"}).status_code == 200


@pytest.mark.parametrize("valor,prendido", [("1", True), ("sí", True), (" on ", True), ("0", False), ("", False)])
def test_los_valores_que_lo_encienden(client, monkeypatch, valor, prendido):
    from app.services import siesa

    monkeypatch.setenv("INTEGRACION_ERP", "1")
    monkeypatch.setenv("CONECTOR_SIESA", valor)
    assert siesa.encendido() is prendido
    monkeypatch.delenv("INTEGRACION_ERP")
    assert siesa.encendido() is False, "vive detrás de la integración"


@RELOJ
def test_con_una_conexion_guardada_y_el_interruptor_apagado_todo_es_como_hoy(client, lista, monkeypatch):
    _op, ana, _bea, lease = lista
    monkeypatch.delenv("CONECTOR_SIESA")
    r = propuesta(client, ana, lease)
    assert r.get("fuente") is None and r["motivo"] == "sin_ventas", "la propuesta de la API, sin lo de Siesa"
    # La API vuelve a dejar generar llaves y el buscador busca en lo de la API.
    assert client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "ERP"}).status_code == 200
    assert client.get("/api/integracion/app/productos", headers=ana, params={"buscar": "leche"}).json()["total"] == 0
    from app.services import siesa

    assert siesa.leer_los_que_toquen() == 0


# ════════════════════════════════════════════════════════════════════════════
# 3. Las credenciales
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_sin_llave_de_credenciales_no_se_conecta_y_nada_queda_en_claro(client, escena, sim, monkeypatch):
    from app.clientes import sesion_registro
    from app.models.siesa import ConexionSiesa

    _op, ana, _bea = escena
    monkeypatch.delenv("LLAVE_DE_CREDENCIALES")
    r = client.post("/api/integracion/app/siesa/conectar", headers=ana, json=FORM)
    assert r.status_code == 503
    assert "falta la llave de cifrado" in r.json()["detail"] and "no se guardaron" in r.json()["detail"]
    reg = sesion_registro()
    try:
        assert reg.query(ConexionSiesa).count() == 0
    finally:
        reg.close()
    assert client.get("/api/integracion/app/siesa", headers=ana).json()["llave_lista"] is False
    monkeypatch.setenv("LLAVE_DE_CREDENCIALES", "corta")
    assert client.post("/api/integracion/app/siesa/conectar", headers=ana, json=FORM).status_code == 503


def _todo_el_texto_de(sesion, menos: tuple = ()) -> str:
    from sqlalchemy import inspect, text

    trozos = []
    for tabla in inspect(sesion.get_bind()).get_table_names():
        for fila in sesion.execute(text(f'SELECT * FROM "{tabla}"')).mappings():
            for k, v in fila.items():
                if (tabla, k) not in menos:
                    trozos.append(str(v))
    return "\n".join(trozos)


@RELOJ
def test_las_credenciales_se_guardan_cifradas_y_nunca_vuelven_enteras(client, lista, caplog):
    from app.clientes import sesion_registro
    from app.models.siesa import ConexionSiesa
    from app.services import siesa

    caplog.set_level(logging.DEBUG)
    _op, ana, _bea, _lease = lista
    admin = miembro(client, "laceiba", "beto@laceiba.example", "admin")
    reg = sesion_registro()
    try:
        fila = reg.query(ConexionSiesa).filter(ConexionSiesa.cliente_slug == "laceiba").one()
        assert all(s not in fila.credenciales for s in SECRETOS)
        assert siesa.descifrar(fila.credenciales) == {"client_id": SECRETOS[0], "conni_key": SECRETOS[1],
                                                       "conni_token": SECRETOS[2]}
        # En el registro, fuera de la columna cifrada, ni rastro.
        texto = _todo_el_texto_de(reg, menos=(("conexiones_siesa", "credenciales"),))
        assert all(s not in texto for s in SECRETOS)
    finally:
        reg.close()
    # Ni en la base del cliente (la que sale en la copia de seguridad).
    db = _bd("laceiba")
    try:
        assert all(s not in _todo_el_texto_de(db) for s in SECRETOS)
    finally:
        db.close()
    # El dueño ve sólo los últimos 4; el administrador, nada.
    yo = client.get("/api/integracion/app/siesa", headers=ana)
    assert yo.json()["conexion"]["conni_key"] == "••••7Q2c" and yo.json()["conexion"]["id_compania"] == COMPANIA
    el = client.get("/api/integracion/app/siesa", headers=admin).json()
    assert "conni_key" not in el["conexion"] and "id_compania" not in el["conexion"] and el["duenio"] == "ana@laceiba.example"
    for r in (yo, client.get("/api/integracion/app/siesa", headers=admin),
              client.get("/api/integracion/app/siesa/compartidos", headers=ana),
              client.get("/api/integracion/app/siesa/sedes", headers=ana)):
        assert all(s not in r.text for s in SECRETOS)
    assert all(s not in caplog.text for s in SECRETOS), "ni en el log"
    assert all(s not in d for s in SECRETOS for _r, _a, d in _bitacora("laceiba"))
    # La copia de seguridad que descarga el dueño, tampoco.
    copia = client.get("/api/clientes/mi-copia", headers=ana)
    assert copia.status_code == 200, copia.text
    import io
    import zipfile

    with zipfile.ZipFile(io.BytesIO(copia.content)) as z:
        nombres = z.namelist()
        todo = b"".join(z.read(n) for n in nombres)
    assert any("siesa_compras" in n for n in nombres), "lo leído de Siesa sí viaja en la copia"
    assert all(s.encode() not in todo for s in SECRETOS)


@RELOJ
def test_un_error_de_siesa_no_lleva_credenciales_y_sentry_las_tapa(client, escena, sim, caplog):
    from app.services import siesa

    caplog.set_level(logging.DEBUG)
    _op, ana, _bea = escena
    sim.fallas["enterprise_vts_acum_ventas_fecha_v1"] = "base"
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json=FORM)
    assert all(s not in r.text for s in SECRETOS) and all(s not in caplog.text for s in SECRETOS)
    assert "SQL Server" not in r.text, "el detalle técnico no va a la pantalla"
    assert "HTTP 500" in caplog.text, "va al log del servidor"
    with siesa.ClienteSiesa("https://x.example", COMPANIA, *SECRETOS) as c:
        assert siesa.tapar(f"algo {SECRETOS[1]} y {SECRETOS[2]}") == "algo [credencial] y [credencial]"
        assert SECRETOS[1] not in repr(c) and SECRETOS[1] not in repr(c._conni_key)
    assert siesa.tapar(SECRETOS[1]) == SECRETOS[1], "cerrado, ya no está vivo"


@RELOJ
def test_solo_el_duenio_conecta_cambia_y_desconecta_y_el_trabajador_no_ve_nada(client, lista):
    _op, ana, _bea, _lease = lista
    admin = miembro(client, "laceiba", "beto@laceiba.example", "admin")
    trabajador = miembro(client, "laceiba", "tito@laceiba.example", "worker")
    for cab, esperado in ((admin, 403), (trabajador, 403)):
        assert client.post("/api/integracion/app/siesa/probar", headers=cab, json=FORM).status_code == esperado
        assert client.post("/api/integracion/app/siesa/conectar", headers=cab, json=FORM).status_code == esperado
        assert client.delete("/api/integracion/app/siesa", headers=cab).status_code == esperado
    for metodo, ruta in (("get", ""), ("get", "/sedes"), ("get", "/compartidos"), ("post", "/leer"),
                         ("get", "/contratos"), ("put", "/sedes/CENTRO"), ("put", "/compartidos/1001234")):
        r = getattr(client, metodo)(f"/api/integracion/app/siesa{ruta}", headers=trabajador,
                                    **({"json": {}} if metodo == "put" else {}))
        assert r.status_code == 403, ruta
    assert "siesa" not in client.get("/api/integracion/app/disponible", headers=trabajador).json()
    # El administrador sí: ve el estado, empareja, decide y lee.
    assert client.get("/api/integracion/app/siesa", headers=admin).json()["conectado"] is True
    assert client.put("/api/integracion/app/siesa/sedes/ESTADIO", headers=admin, json={"id_co": "004"}).status_code == 200
    assert client.post("/api/integracion/app/siesa/leer", headers=admin).status_code == 200


@RELOJ
def test_cambiar_credenciales_y_desconectar_quedan_en_la_bitacora_y_borran_las_credenciales(client, lista):
    from app.clientes import sesion_registro
    from app.models.integracion import ProductoDelErp
    from app.models.siesa import ConexionSiesa

    _op, ana, _bea, _lease = lista
    # Cambiar a producción sin dirección: no está disponible.
    r = client.post("/api/integracion/app/siesa/conectar", headers=ana, json={**FORM, "ambiente": "produccion"})
    assert r.status_code == 422 and "producción" in r.json()["detail"]["mensaje"]
    # Cambiar con una credencial vacía deja la guardada.
    r = conectar(client, ana, conni_token="")
    assert r["nueva"] is False and r["conexion"]["conni_token"] == "••••a91F"
    assert client.delete("/api/integracion/app/siesa", headers=ana).status_code == 200
    reg = sesion_registro()
    try:
        assert reg.query(ConexionSiesa).count() == 0
    finally:
        reg.close()
    acciones = [a for _r, a, _d in _bitacora("laceiba")]
    assert {"siesa.conectado", "siesa.credenciales", "siesa.desconectado", "siesa.sede"} <= set(acciones)
    # Lo leído se queda (no se borra nada sin confirmación) y deja de usarse.
    db = _bd("laceiba")
    try:
        assert db.query(ProductoDelErp).filter(ProductoDelErp.origen == "siesa").count() == len(PRODUCTOS)
    finally:
        db.close()
    assert client.get("/api/integracion/app/siesa", headers=ana).json()["conectado"] is False
    assert client.get("/api/integracion/app/productos", headers=ana, params={"buscar": "leche"}).json()["total"] == 0


@RELOJ
def test_borrar_el_cliente_borra_su_conexion_y_quien_funda_de_nuevo_no_la_hereda(client, lista, monkeypatch):
    from app.clientes import sesion_registro
    from app.models.siesa import ConexionSiesa

    op, ana, bea, _lease = lista
    conectar(client, bea)
    assert client.post("/api/plataforma/clientes/laceiba/archivar", headers=op, json={"motivo": "prueba"}).status_code == 200
    r = client.post("/api/plataforma/clientes/laceiba/borrar", headers=op, json={"confirmacion": "laceiba"})
    assert r.status_code == 200, r.text
    reg = sesion_registro()
    try:
        assert [f.cliente_slug for f in reg.query(ConexionSiesa).all()] == ["otro"]
    finally:
        reg.close()
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    nueva = fundar(client, "uid-c", "carla@nuevo.example", "laceiba", "La Ceiba")
    assert client.get("/api/integracion/app/siesa", headers=nueva).json()["conectado"] is False


# ════════════════════════════════════════════════════════════════════════════
# 2. Un solo camino
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_un_solo_camino_siesa_o_la_api_y_lo_recibido_no_se_borra(client, escena, sim):
    from app.models.integracion import ProductoDelErp
    from app.services import siesa

    _op, ana, _bea = escena
    llave = client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "ERP"}).json()["llave"]
    con = {"Authorization": f"Bearer {llave}"}
    assert client.put("/api/integracion/v1/productos", headers=con,
                      json=[{"id_externo": "1001234", "nombre": "Leche de la API"},
                            {"id_externo": "API-9", "nombre": "Arroz de la API"}]).status_code == 200
    # Con llaves vivas, conectar pide revocarlas expresamente.
    r = client.post("/api/integracion/app/siesa/conectar", headers=ana, json=FORM)
    assert r.status_code == 409 and "un solo camino" in r.json()["detail"] and "se revocan" in r.json()["detail"]
    r = conectar(client, ana, revocar_llaves=True)
    assert r["llaves_revocadas"] == 1
    assert client.get("/api/integracion/v1/estado", headers=con).status_code == 401
    # Con Siesa conectado no se generan llaves.
    r = client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "Otra"})
    assert r.status_code == 409 and "desconecta Siesa" in r.json()["detail"]
    leer()
    db = _bd("laceiba")
    try:
        api = db.query(ProductoDelErp).filter(ProductoDelErp.id_externo == "API-9").one()
        assert api.origen is None, "lo que mandó la API se queda"
    finally:
        db.close()
    # El buscador busca sólo en lo de Siesa (el producto de la API no sale).
    vistos = client.get("/api/integracion/app/productos", headers=ana, params={"buscar": "de la api"}).json()
    assert vistos["total"] == 0
    assert client.get("/api/integracion/app/productos", headers=ana, params={"buscar": "1001234"}).json()["productos"][0][
        "nombre"] == "LECHE ENTERA 1 L BOLSA"
    assert client.get("/api/integracion/app/disponible", headers=ana).json()["siesa"] == {"conectado": True}
    # Y si quedara una llave viva (otra fundación, una carrera), la API no escribe.
    from app.clientes import sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    reg = sesion_registro()
    try:
        reg.query(LlaveDeIntegracion).update({LlaveDeIntegracion.revocada_en: None})
        reg.commit()
    finally:
        reg.close()
    for metodo, ruta, cuerpo in (("put", "/productos", [{"id_externo": "X", "nombre": "X"}]),
                                 ("put", "/ventas", [{"fecha": "2026-11-01", "sede": "CENTRO",
                                                      "nit_proveedor": "900000001", "valor_cop": 1}]),
                                 ("delete", "/productos/API-9", None)):
        r = getattr(client, metodo)(f"/api/integracion/v1{ruta}", headers=con, **({"json": cuerpo} if cuerpo else {}))
        assert r.status_code == 409 and "Siesa" in r.json()["detail"], ruta
    assert siesa.conectado("laceiba") is True


@RELOJ
def test_las_ventas_de_la_api_no_se_mezclan_con_las_de_siesa(client, lista):
    from app.models.integracion import VentaDelErp

    _op, ana, _bea, lease = lista
    antes = propuesta(client, ana, lease)["propuesta"]["valor"]
    db = _bd("laceiba")
    try:
        db.add(VentaDelErp(sede="CENTRO", fecha=date(2026, 10, 5), nit_proveedor="900000001",
                           nit_normalizado="900000001", id_producto="", valor_cop=9_999_999.0))
        db.commit()
    finally:
        db.close()
    assert propuesta(client, ana, lease)["propuesta"]["valor"] == antes


# ════════════════════════════════════════════════════════════════════════════
# 4 y 12. Sólo GET, producción y «Probar la conexión»
# ════════════════════════════════════════════════════════════════════════════

def test_no_existe_codigo_que_escriba_en_siesa():
    raiz = Path(__file__).resolve().parents[1] / "app"
    for archivo in list((raiz / "services").glob("siesa*.py")) + list((raiz / "routers").glob("siesa*.py")):
        texto = archivo.read_text(encoding="utf-8")
        assert "conector/v3" not in texto and "/conector" not in texto, archivo
        assert 'method="POST"' not in texto and "method='POST'" not in texto, archivo
        assert "urlopen(" not in texto, "se pide con el abridor que no sigue redirecciones"
        assert texto.count("urllib.request.Request(") == texto.count('urllib.request.Request(url, method="GET")'), archivo


@RELOJ
def test_probar_la_conexion_bien_con_la_razon_social_y_solo_get(client, escena, sim):
    _op, ana, _bea = escena
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json=FORM).json()
    assert r["ok"] is True and r["razon_social"] == "Supermercado La Ceiba S.A.S." and r["centros"] == 5
    assert [c["consulta"] for c in r["consultas"]] == [
        "API_v2_CentrosOperacion", "API_v2_Terceros", "API_v2_Items", "enterprise_mc_items_extensiones_v1",
        "enterprise_c_acum_compras_v1", "enterprise_vts_acum_ventas_fecha_v1"]
    assert r["desde"] == "2026-11-29", "sin cortes pendientes, la primera lectura es la de ayer"
    assert {p["metodo"] for p in sim.pedidos} == {"GET"}
    assert {p["ruta"] for p in sim.pedidos} == {"/siesahub/siesa/estandar/consulta/v3"}
    assert all(p["cabeceras"] == ["ConniKey", "ConniToken", "client_id"] for p in sim.pedidos)
    assert all(p["paginacion"] == "numPag=1|tamPag=100" for p in sim.pedidos)
    ventas = sim.de("enterprise_vts_acum_ventas_fecha_v1")[0]["parametros"]
    assert ventas == "idFecha >= ''2026-11-29'' AND idFecha < ''2026-11-30''"


@RELOJ
@pytest.mark.parametrize("falla,tipo,titulo", [
    ("permiso", "permiso", "El usuario de Siesa no tiene permiso para la consulta de ventas."),
    ("base", "base", "Siesa no pudo abrir su base de datos."),
    ("inhabilitada", "inhabilitada", "Siesa dice que la consulta de ventas no existe o está inhabilitada."),
    ("tiempo", "tiempo", "Siesa no contestó a tiempo."),
    ("basura", "respuesta", "Siesa contestó algo que RECABRA no entiende."),
])
def test_probar_dice_cual_consulta_falla_con_palabras_de_persona(client, escena, sim, falla, tipo, titulo):
    _op, ana, _bea = escena
    sim.fallas["enterprise_vts_acum_ventas_fecha_v1"] = falla
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json=FORM).json()
    assert r["ok"] is False and r["error"]["tipo"] == tipo and r["error"]["titulo"] == titulo
    malas = [c["consulta"] for c in r["consultas"] if not c["ok"]]
    assert malas == ["enterprise_vts_acum_ventas_fecha_v1"]
    if tipo == "permiso":
        assert "Permisos servicios" in r["error"]["que_hacer"] and "enterprise_vts_acum_ventas_fecha_v1" in r["error"]["que_hacer"]
    if tipo == "base":
        assert "asesor de Siesa" in r["error"]["que_hacer"] and "ambiente de pruebas" in r["error"]["que_hacer"]
    # Y conectar con esa falla no guarda nada.
    c = client.post("/api/integracion/app/siesa/conectar", headers=ana, json=FORM)
    assert c.status_code == 422 and c.json()["detail"]["prueba"]["error"]["tipo"] == tipo
    assert client.get("/api/integracion/app/siesa", headers=ana).json()["conectado"] is False


@RELOJ
def test_credenciales_malas_son_credenciales_y_no_un_permiso(client, escena, sim):
    _op, ana, _bea = escena
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json={**FORM, "conni_key": "otra"}).json()
    assert r["error"]["tipo"] == "credenciales" and r["error"]["titulo"] == "Siesa no aceptó las credenciales."


@RELOJ
def test_produccion_sale_del_servidor_y_sin_direccion_no_esta_disponible(client, escena, sim, monkeypatch):
    _op, ana, _bea = escena
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json={**FORM, "ambiente": "produccion"}).json()
    assert r["error"]["tipo"] == "sin_produccion" and sim.pedidos == []
    assert client.get("/api/integracion/app/siesa", headers=ana).json()["produccion_disponible"] is False
    monkeypatch.setenv("SIESA_URL_PRODUCCION", "https://produccion.siesa.example")
    r = client.post("/api/integracion/app/siesa/probar", headers=ana, json={**FORM, "ambiente": "produccion"}).json()
    assert r["ok"] is True
    assert client.get("/api/integracion/app/siesa", headers=ana).json()["produccion_disponible"] is True


def test_la_direccion_de_pruebas_por_defecto(monkeypatch):
    from app.services import siesa

    monkeypatch.delenv("SIESA_URL_PRUEBAS", raising=False)
    assert siesa.url_de("pruebas") == "https://apiqa.siesacloud.com"
    assert siesa.url_de("otra") is None
    c = siesa.ClienteSiesa("https://apiqa.siesacloud.com", COMPANIA, "a", "b", "c")
    try:
        url = c.url("ventas", 3, "idCo = ''001''")
        assert url.startswith("https://apiqa.siesacloud.com/siesahub/siesa/estandar/consulta/v3?idCompania=900000000"
                              "&descripcion=enterprise_vts_acum_ventas_fecha_v1&paginacion=numPag=3|tamPag=100"
                              "&metadatosPaginacion=true&parametros=")
    finally:
        c.cerrar()


def test_las_credenciales_solo_viajan_por_https(monkeypatch):
    """Una dirección mal cargada en el servidor cuenta como «no hay»: nada se
    manda por ``http`` (salvo a la propia máquina, que es como corren las
    pruebas), ni a una dirección con usuario y contraseña pegados."""
    from app.services import siesa

    for mala in ("http://apiqa.siesacloud.com", "ftp://apiqa.siesacloud.com", "apiqa.siesacloud.com",
                 "https://alguien:clave@apiqa.siesacloud.com", "https://"):
        monkeypatch.setenv("SIESA_URL_PRUEBAS", mala)
        monkeypatch.setenv("SIESA_URL_PRODUCCION", mala)
        assert siesa.url_de("pruebas") is None and siesa.url_de("produccion") is None, mala
    monkeypatch.setenv("SIESA_URL_PRODUCCION", "https://produccion.siesa.example/")
    assert siesa.url_de("produccion") == "https://produccion.siesa.example"
    monkeypatch.setenv("SIESA_URL_PRUEBAS", "http://127.0.0.1:8123")
    assert siesa.url_de("pruebas") == "http://127.0.0.1:8123"


def test_una_redireccion_de_siesa_no_se_sigue():
    """``urllib`` llevaría las cabeceras (las credenciales) a la dirección
    nueva. No se sigue: el 3xx vuelve tal cual y el otro servidor no ve nada."""
    import threading
    from http.server import BaseHTTPRequestHandler, HTTPServer

    from app.services import siesa

    vistos: list[tuple[str, dict]] = []

    class Destino(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            vistos.append(("destino", dict(self.headers)))
            self.send_response(200)
            self.end_headers()
            self.wfile.write(b"{}")

        def log_message(self, *_):
            pass

    destino = HTTPServer(("127.0.0.1", 0), Destino)

    class Origen(BaseHTTPRequestHandler):
        def do_GET(self):  # noqa: N802
            vistos.append(("origen", dict(self.headers)))
            self.send_response(302)
            self.send_header("Location", f"http://127.0.0.1:{destino.server_port}/otra")
            self.end_headers()

        def log_message(self, *_):
            pass

    origen = HTTPServer(("127.0.0.1", 0), Origen)
    hilos = [threading.Thread(target=s.serve_forever, daemon=True) for s in (origen, destino)]
    for h in hilos:
        h.start()
    try:
        status, _cuerpo = siesa._pedir(f"http://127.0.0.1:{origen.server_port}/x",
                                       (("ConniKey", siesa.Secreto(SECRETOS[1])),), 5)
    finally:
        origen.shutdown()
        destino.shutdown()
        origen.server_close()
        destino.server_close()
    assert status == 302
    assert [quien for quien, _ in vistos] == ["origen"], "el destino de la redirección no recibe nada"


def test_el_detalle_tecnico_de_un_error_no_repite_una_credencial():
    """Si Siesa devolviera una credencial dentro de su mensaje de error, el
    detalle que va al log la lleva tapada."""
    from app.services import siesa

    with siesa.ClienteSiesa("https://x.example", COMPANIA, *SECRETOS):
        e = siesa.ErrorDeSiesa("respuesta", "ventas", 400, f"HTTP 400 mensaje='token {SECRETOS[2]} inválido'")
    assert SECRETOS[2] not in e.tecnico and "[credencial]" in e.tecnico


def test_los_errores_de_siesa_se_traducen():
    from app.services.siesa import ErrorDeSiesa, _clasificar
    from siesa_simulado import NO_AUTORIZADO, SQL_CAIDO

    def tipo(status, datos):
        r = _clasificar(status, datos, "ventas")
        return r.tipo if isinstance(r, ErrorDeSiesa) else r

    assert tipo(500, {"codigo": 10, "mensaje": "Excepción", "detalle": SQL_CAIDO}) == "base"
    assert tipo(401, {"mensaje": NO_AUTORIZADO}) == "permiso"
    assert tipo(400, {"codigo": 1, "mensaje": "La consulta no existe o está inhabilitada"}) == "inhabilitada"
    assert tipo(400, {"codigo": 1, "mensaje": "Por favor verifique los filtros enviados."}) == "filtros"
    assert tipo(200, {"codigo": 1, "mensaje": "Sin registros."}) == "vacio"
    assert tipo(200, {"codigo": 0, "mensaje": "Transacción Exitosa", "detalle": {"Table": []}}) is None
    assert tipo(503, {"mensaje": "Service Unavailable"}) == "no_disponible"


# ════════════════════════════════════════════════════════════════════════════
# 5. Sedes
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_emparejar_una_sede_con_un_centro_y_sin_emparejar_no_se_leen_sus_ventas(client, lista):
    from app.models.integracion import VentaDelErp

    _op, ana, _bea, _lease = lista
    r = client.put("/api/integracion/app/siesa/sedes/ESTADIO", headers=ana, json={"id_co": "001"})
    assert r.status_code == 409 and "ya es de CENTRO" in r.json()["detail"]
    assert client.put("/api/integracion/app/siesa/sedes/ESTADIO", headers=ana, json={"id_co": "777"}).status_code == 422
    assert client.put("/api/integracion/app/siesa/sedes/NOEXISTE", headers=ana, json={"id_co": "004"}).status_code == 422
    s = client.get("/api/integracion/app/siesa/sedes", headers=ana).json()
    assert {x["sede"]: x["id_co"] for x in s["sedes"]} == {"CENTRO": "001", "ESTADIO": None, "NORTE": "002"}
    assert next(c for c in s["centros"] if c["id_co"] == "001")["de"] == "CENTRO"
    e = client.get("/api/integracion/app/siesa", headers=ana).json()
    assert e["sedes"] == {"total": 3, "emparejadas": 2, "sin_emparejar": ["ESTADIO"]}
    db = _bd("laceiba")
    try:
        sedes = {v for (v,) in db.query(VentaDelErp.sede).filter(VentaDelErp.origen == "siesa").distinct()}
        assert sedes == {"CENTRO", "NORTE"}, "ESTADIO no se lee; el centro 003 tampoco"
    finally:
        db.close()
    # La propuesta de un contrato en ESTADIO dice por qué no hay.
    lease = vender(client, ana, "PUN-01", sede="ESTADIO")
    assert propuesta(client, ana, lease)["motivo"] == "sede_sin_emparejar"
    assert "ESTADIO con el centro" not in str(_bitacora("laceiba"))
    assert any(a == "siesa.sede" and "CENTRO con el centro de operación 001 · Principal" in d
               for _r, a, d in _bitacora("laceiba"))


# ════════════════════════════════════════════════════════════════════════════
# 6, 7, 8 y 9. Productos, la base, los compartidos y el corte
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_los_productos_de_siesa_con_su_id_su_codigo_de_barras_y_sin_categoria(client, lista):
    _op, ana, _bea, _lease = lista
    p = client.get("/api/integracion/app/productos", headers=ana, params={"id": "1001234"}).json()["productos"][0]
    assert p == {**p, "id_externo": "1001234", "nombre": "LECHE ENTERA 1 L BOLSA", "codigo_barras": "7700001001234",
                 "categoria": None, "nit_proveedor": "900000001"}
    assert client.get("/api/integracion/app/disponible", headers=ana).json()["catalogo"] == len(PRODUCTOS)


@RELOJ
def test_la_base_de_la_venta_sin_impuestos_y_los_compartidos_fuera(client, lista, sim):
    _op, ana, _bea, lease = lista
    r = propuesta(client, ana, lease)
    assert r["fuente"] == "siesa" and r["motivo"] is None
    p = r["propuesta"]
    # De Lácteos del Valle, sólo los de UN proveedor: kumis y mantequilla.
    bruta, dscto, dev = _esperado(sim.tablas, [1001310, 1001320])
    assert (p["venta_bruta"], p["descuentos"], p["devoluciones"]) == (bruta, dscto, dev)
    assert p["valor"] == bruta - dscto - dev
    assert p["dias_con_datos"] == 31 and p["dias_del_periodo"] == 31 and p["dias_sin_datos"] == []
    assert (p["id_co"], p["centro"]) == ("001", "Principal")
    # Los compartidos que se le compraron también a otro quedan fuera y se dicen.
    fb, fd, fv = _esperado(sim.tablas, [1001234, 1001240, 1001302])
    assert p["compartidos_fuera"] == {"cantidad": 3, "valor": fb - fd - fv}
    assert p["base_si_cuentan"] == p["valor"] + fb - fd - fv
    # Sin impuestos: el IVA del simulado no aparece en ninguna cifra.
    assert p["valor"] < bruta
    # Nada se carga solo.
    assert [c["lease_id"] for c in client.get("/api/cobros/pendientes", headers=ana).json()] == [lease]


@RELOJ
def test_un_producto_sin_proveedor_no_cuenta_para_nadie(client, lista):
    from app.services import siesa

    db = _bd("laceiba")
    try:
        assert siesa.clasificar(db, {"5009001"})["5009001"].estado == "sin_proveedor"
        assert siesa.clasificar(db, {"1001310"})["1001310"].atribuido == "900000001"
    finally:
        db.close()


@RELOJ
def test_si_la_consulta_de_compras_falla_el_corte_no_se_propone(client, escena, sim):
    _op, ana, _bea = escena
    lease = vender(client, ana, "PUN-01")
    poner_nit(client, ana, "Lácteos del Valle", "900000001")
    conectar(client, ana)
    sim.fallas["enterprise_c_acum_compras_v1"] = "permiso"
    leer()
    emparejar(client, ana, "CENTRO", "001")
    _forzar_otra_vuelta("laceiba")
    r = leer()
    assert r["terminada"] is True, "las ventas se leen igual"
    p = propuesta(client, ana, lease)
    assert p["propuesta"] is None and p["motivo"] == "compras_sin_leer"
    assert p["explicacion"]["titulo"] == "El usuario de Siesa no tiene permiso para la consulta de compras."
    e = client.get("/api/integracion/app/siesa", headers=ana).json()["lectura"]
    assert e["compras_ok"] is False and e["compras_error"]["consulta"] == "enterprise_c_acum_compras_v1"
    # Cuando vuelve, se propone.
    del sim.fallas["enterprise_c_acum_compras_v1"]
    _forzar_otra_vuelta("laceiba")
    leer()
    assert propuesta(client, ana, lease)["propuesta"] is not None


@RELOJ
def test_decidir_un_compartido_vale_para_cortes_no_guardados_y_vuelve_a_por_revisar(client, lista, sim):
    _op, ana, _bea, lease = lista
    admin = miembro(client, "laceiba", "beto@laceiba.example", "admin")
    c = client.get("/api/integracion/app/siesa/compartidos", headers=ana).json()
    assert c["mes"] == "octubre"
    ids = {x["id"] for x in c["por_revisar"]}
    assert ids == {"1001234", "1001240", "1001302", "2003311"}
    leche = next(x for x in c["por_revisar"] if x["id"] == "1001234")
    assert leche["habitual"]["nombre"] == "Lácteos del Valle"
    assert [o["nombre"] for o in leche["otros"]] == ["Lácteos La Pradera S.A.S."]
    assert leche["vendio_el_mes_pasado"] > 0
    antes = propuesta(client, ana, lease)["propuesta"]
    # Un proveedor que no se le compró no se puede elegir.
    r = client.put("/api/integracion/app/siesa/compartidos/1001234", headers=admin,
                   json={"decision": "cuenta", "nit": "900000002"})
    assert r.status_code == 422
    r = client.put("/api/integracion/app/siesa/compartidos/1001234", headers=admin,
                   json={"decision": "cuenta", "nit": "900.000.001-1"})
    assert r.status_code == 200 and r.json()["proveedor"] == "Lácteos del Valle"
    despues = propuesta(client, ana, lease)["propuesta"]
    lb, ld, lv = _esperado(sim.tablas, [1001234])
    assert despues["valor"] == antes["valor"] + lb - ld - lv
    assert despues["compartidos_fuera"]["cantidad"] == 2
    assert any(a == "siesa.compartido" and "LECHE ENTERA 1 L BOLSA (ID 1001234 en Siesa): cuenta para Lácteos del Valle" in d
               for _r, a, d in _bitacora("laceiba"))
    # «No cuenta» para otro.
    assert client.put("/api/integracion/app/siesa/compartidos/1001240", headers=ana,
                      json={"decision": "no_cuenta"}).status_code == 200
    c = client.get("/api/integracion/app/siesa/compartidos", headers=ana).json()
    assert {x["id"] for x in c["decididos"]} == {"1001234", "1001240"}
    # Se guarda el corte de octubre: después, otra decisión no lo cambia.
    r = client.post(f"/api/cobros/{lease}/cortes", headers=ana,
                    json={"periodo_desde": "2026-10-01", "periodo_hasta": "2026-10-31", "ventas": despues["valor"]})
    assert r.status_code == 201, r.text
    monto = r.json()["monto"]
    client.put("/api/integracion/app/siesa/compartidos/1001302", headers=ana,
               json={"decision": "cuenta", "nit": "900000001"})
    cortes = client.get("/api/cobros", headers=ana).json()
    assert any(k["monto"] == monto for x in cortes for k in x.get("cortes", [])), "el corte guardado no cambió"
    # Se le compra la leche a un proveedor NUEVO: vuelve a «por revisar».
    ext = 9000 + list(PRODUCTOS).index(1001234) + 1
    nueva = dict(sim.tablas["enterprise_c_acum_compras_v1"][0], rowidTerceroProv=16, rowidItemExt=ext, rowid=99_999,
                 fechaCubo="2026-11-01T00:00:00")
    sim.tablas["enterprise_c_acum_compras_v1"].append(nueva)
    _forzar_otra_vuelta("laceiba")
    leer()
    c = client.get("/api/integracion/app/siesa/compartidos", headers=ana).json()
    assert "1001234" in {x["id"] for x in c["por_revisar"]}
    assert propuesta(client, ana, lease, "2026-11-01", "2026-11-29")["propuesta"]["compartidos_fuera"]["cantidad"] == 1, "la leche vuelve a quedar fuera"


# ════════════════════════════════════════════════════════════════════════════
# El NIT (dibujo 7)
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_el_nit_sin_digito_de_verificacion_falta_o_no_existe_en_siesa(client, lista):
    _op, ana, _bea, lease = lista
    otro = vender(client, ana, "PUN-02", proveedor="Galletas del Norte", porcentaje=6)
    tercero = vender(client, ana, "PUN-03", proveedor="Panadería San Roque", porcentaje=5)
    poner_nit(client, ana, "Panadería San Roque", "900.000.009-9")
    assert propuesta(client, ana, otro)["motivo"] == "sin_nit"
    assert propuesta(client, ana, tercero)["motivo"] == "nit_no_existe"
    col = {c["lease_id"]: c for c in client.get("/api/integracion/app/siesa/contratos", headers=ana,
                                                 params={"sede": "CENTRO"}).json()["contratos"]}
    assert col[lease]["estado"] == "ok" and col[lease]["hasta"] == "2026-11-29"
    assert col[otro]["estado"] == "sin_nit" and col[tercero]["estado"] == "nit_no_existe"
    poner_nit(client, ana, "Galletas del Norte", "900000002-2")
    assert propuesta(client, ana, otro)["motivo"] is None


# ════════════════════════════════════════════════════════════════════════════
# 10. Cuándo lee
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_la_primera_lectura_empieza_en_el_corte_pendiente_mas_antiguo(client, escena, sim):
    _op, ana, _bea = escena
    vender(client, ana, "PUN-01", desde="2026-10-01")
    poner_nit(client, ana, "Lácteos del Valle", "900000001")
    conectar(client, ana)
    leer()
    emparejar(client, ana, "CENTRO", "001")
    _forzar_otra_vuelta("laceiba")
    sim.pedidos.clear()
    leer()
    filtros = [p["parametros"] for p in sim.de("enterprise_vts_acum_ventas_fecha_v1")]
    assert filtros[0].startswith("idCo = ''001'' AND idFecha >= ''2026-10-01''"), filtros[0]
    assert not any("2026-09" in f for f in filtros), "no lee años de historia"


@RELOJ
def test_paginada_con_topes_y_reanudable_da_lo_mismo_que_de_una_vez(client, escena, sim, monkeypatch):
    from sqlalchemy import func

    from app.models.integracion import VentaDelErp

    _op, ana, bea = escena
    # Un contrato por % desde el 1 de octubre en cada uno: la primera lectura
    # trae dos meses de ventas (varias páginas de 100).
    vender(client, ana, "PUN-01")
    vender(client, bea, "PUN-01", sede="NAVE")
    for slug, cab in (("laceiba", ana), ("otro", bea)):
        conectar(client, cab)
    leer("laceiba")
    leer("otro")
    emparejar(client, ana, "CENTRO", "001")
    client.put("/api/integracion/app/siesa/sedes/NAVE", headers=bea, json={"id_co": "001"})
    for slug in ("laceiba", "otro"):
        _forzar_otra_vuelta(slug)
    # La Ceiba, de a 3 páginas por vuelta; Otro, de una vez.
    vueltas = 0
    while True:
        vueltas += 1
        r = leer("laceiba", paginas=3)
        if r["terminada"]:
            break
        e = client.get("/api/integracion/app/siesa", headers=ana).json()["lectura"]
        assert e["a_medias"] is True
        assert vueltas < 50
    assert vueltas > 2
    assert leer("otro")["terminada"] is True
    totales = []
    for slug, sede in (("laceiba", "CENTRO"), ("otro", "NAVE")):
        db = _bd(slug)
        try:
            totales.append(db.query(func.count(VentaDelErp.id), func.sum(VentaDelErp.valor_cop))
                           .filter(VentaDelErp.origen == "siesa", VentaDelErp.sede == sede).one())
        finally:
            db.close()
    assert totales[0] == totales[1] and totales[0][0] > 0
    paginas = [p["paginacion"] for p in sim.de("enterprise_vts_acum_ventas_fecha_v1")]
    assert "numPag=2|tamPag=100" in paginas, "pagina de a 100"


@RELOJ
def test_una_vez_por_noche_incremental_y_con_candado(client, lista, sim, monkeypatch):
    from app.services import siesa
    from app.services.lider import ser_lider

    _op, ana, _bea, _lease = lista
    sim.pedidos.clear()
    assert siesa.leer_los_que_toquen() == 0, "hoy ya se leyó"
    assert sim.pedidos == []
    _forzar_otra_vuelta("laceiba")
    assert siesa.leer_los_que_toquen() == 1
    # Incremental: los productos por fecha de actualización; las ventas, lo
    # que falta y el repaso de los últimos días.
    items = sim.de("API_v2_Items")[0]["parametros"]
    assert items.startswith("(f120_fecha_actualizacion >= ''2026-11-29''")
    ventas = [p["parametros"] for p in sim.de("enterprise_vts_acum_ventas_fecha_v1")]
    assert all("idFecha >= ''2026-11-27''" in v for v in ventas), ventas
    # Con el candado tomado (otra lectura en curso), no se lee dos veces.
    _forzar_otra_vuelta("laceiba")
    with ser_lider("siesa:laceiba") as soy:
        assert soy
        assert siesa.leer("laceiba") == {"leyo": False, "motivo": "ya_leyendo"}
    with siesa._leyendo_candado:
        siesa._leyendo.add("laceiba")
    try:
        r = client.post("/api/integracion/app/siesa/leer", headers=ana)
        assert r.status_code == 409 and "en curso" in r.json()["detail"]
    finally:
        siesa._leyendo.discard("laceiba")
    # En plan gratis no lee.
    from app.plan import es_gratis

    monkeypatch.setattr("app.plan.es_gratis", lambda slug: True)
    _forzar_otra_vuelta("laceiba")
    assert siesa.leer_los_que_toquen() == 0
    assert es_gratis  # noqa: B018


@RELOJ
def test_si_siesa_falla_sigue_con_lo_ultimo_que_leyo_y_lo_dice(client, lista, sim):
    _op, ana, _bea, lease = lista
    antes = propuesta(client, ana, lease)["propuesta"]
    sim.fallas["API_v2_Items"] = "base"
    _forzar_otra_vuelta("laceiba")
    r = client.post("/api/integracion/app/siesa/leer", headers=ana)
    assert r.status_code == 200
    e = client.get("/api/integracion/app/siesa", headers=ana).json()
    assert e["lectura"]["error"]["titulo"] == "Siesa no pudo abrir su base de datos."
    assert e["lectura"]["terminada_en"] and e["lectura"]["a_medias"] is True
    assert e["productos"]["leidos"] == len(PRODUCTOS)
    assert propuesta(client, ana, lease)["propuesta"]["valor"] == antes["valor"]
    # Cuando Siesa vuelve, sigue donde quedó.
    del sim.fallas["API_v2_Items"]
    assert client.post("/api/integracion/app/siesa/leer", headers=ana).status_code == 200
    e = client.get("/api/integracion/app/siesa", headers=ana).json()["lectura"]
    assert e["error"] is None and e["a_medias"] is False


# ════════════════════════════════════════════════════════════════════════════
# 14. Aislamiento entre clientes
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_lo_leido_de_siesa_de_un_supermercado_no_lo_ve_otro(client, lista):
    from app.models.integracion import ProductoDelErp, VentaDelErp

    _op, _ana, bea, _lease = lista
    assert client.get("/api/integracion/app/siesa", headers=bea).json()["conectado"] is False
    db = _bd("otro")
    try:
        assert db.query(ProductoDelErp).count() == 0 and db.query(VentaDelErp).count() == 0
    finally:
        db.close()
    assert client.get("/api/integracion/app/siesa/compartidos", headers=bea).json()["por_revisar"] == []
    assert client.get("/api/integracion/app/siesa/sedes", headers=bea).json()["centros"] == []
    assert client.get("/api/integracion/app/productos", headers=bea, params={"buscar": "leche"}).json()["total"] == 0
    # Un dueño no lee la conexión del otro: cada pedido va con su supermercado.
    assert client.post("/api/integracion/app/siesa/leer", headers=bea).status_code == 404


def test_las_tablas_del_conector_estan_clasificadas(client):
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    assert "conexiones_siesa" in TABLAS_DEL_REGISTRO and "conexiones_siesa" not in TABLAS_DEL_CLIENTE
    negocio = {"siesa_centros", "siesa_sedes", "siesa_terceros", "siesa_items", "siesa_extensiones",
               "siesa_compras", "productos_compartidos", "siesa_dias_leidos", "siesa_lectura"}
    assert negocio <= TABLAS_DEL_CLIENTE and not (negocio & TABLAS_DEL_REGISTRO)
    assert negocio | {"conexiones_siesa"} <= set(Base.metadata.tables)


@RELOJ
def test_renombrar_la_sede_muda_su_centro_de_operacion(client, lista):
    _op, ana, _bea, _lease = lista
    from app.services import renombre_sede

    db = _bd("laceiba")
    try:
        renombre_sede.renombrar(db, "NORTE", "NORTE2")
        db.commit()
        from app.models.siesa import SedeSiesa

        assert db.query(SedeSiesa).filter(SedeSiesa.sede == "NORTE2").one().id_co == "002"
    finally:
        db.close()
