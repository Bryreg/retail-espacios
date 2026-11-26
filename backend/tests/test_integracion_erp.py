"""La API de integración con el ERP del supermercado (decisión del dueño, 2026-11-26).

RECABRA no se conecta a ningún ERP: ofrece su API (``/api/integracion/v1``) con
una llave por supermercado. Lo que estas pruebas fijan:

* **El interruptor** (``INTEGRACION_ERP``): apagada, 404 con sesión o llave
  válida; sin credencial, 401.
* **Las llaves**: sólo el dueño; se muestra una vez, se guarda el SHA-256; tope
  de 5 vivas; revocar corta; quien funda de nuevo el mismo código no hereda.
* **La API**: sin llave, llave revocada o de otro cliente; estados de cuenta;
  aislamiento; lotes con el detalle por renglón; ventas idempotentes; la suma
  del período por NIT y sede; el ciclo de un cobro fijo y de uno por ventas;
  el proveedor sin NIT; el freno; el borrado con el cliente.
* **La colección de Postman** servida es la misma del repositorio.

«Hoy» es el 17 de noviembre de 2026 en Colombia (``RELOJ``). Todo ``import
app.*`` va adentro de las funciones (ver ``conftest.py``).
"""
import hashlib
import json
from pathlib import Path

import pytest

from plan_ayudas import fundar, miembro, operadora, plano

RELOJ = pytest.mark.reloj("2026-11-17T15:00:00+00:00")
RAIZ = Path(__file__).resolve().parents[2]


@pytest.fixture()
def erp(monkeypatch):
    monkeypatch.setenv("INTEGRACION_ERP", "1")


@pytest.fixture()
def escena(client, erp, monkeypatch):
    """La operadora y dos supermercados en plan pago, cada uno con su dueña y
    una sede NAVE con dos puntas."""
    op = operadora(client, monkeypatch)
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    ana = fundar(client, "uid-a", "ana@mercado.example", "mercadouno", "Mercado Uno")
    bea = fundar(client, "uid-b", "bea@otro.example", "mercadodos", "Mercado Dos")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    plano(client, ana, "NAVE", ("PUN-01", "PUN-02"))
    plano(client, bea, "NAVE", ("PUN-01",))
    return op, ana, bea


def generar(client, cab, nombre="ERP"):
    r = client.post("/api/integracion/app/llaves", headers=cab, json={"nombre": nombre})
    assert r.status_code == 200, r.text
    return r.json()


def con(llave: str) -> dict:
    return {"Authorization": f"Bearer {llave}"}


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


def vender(client, cab, espacio, *, desde, hasta, valor=900_000, proveedor="Lácteos del Valle", cobro=None):
    cuerpo = {"sede": "NAVE", "proveedor": proveedor, "marca": "Marca Uno", "tipo": "contrato",
              "desde": desde, "hasta": hasta,
              "lineas": [{"espacio": espacio, "valor": valor, "modo_precio": "total", "valor_tecleado": valor}]}
    if cobro:
        cuerpo["cobro"] = cobro
    r = client.post("/api/contratos/vender", headers=cab, json=cuerpo)
    assert r.status_code == 200, r.text
    return r.json()["contratos"][0]["lease_id"]


def _proveedor_id(client, cab, nombre):
    provs = client.get("/api/integracion/app/proveedores", headers=cab).json()["proveedores"]
    return next(p["id"] for p in provs if p["nombre"] == nombre)


def poner_nit(client, cab, nombre, nit):
    r = client.put(f"/api/integracion/app/proveedores/{_proveedor_id(client, cab, nombre)}/nit", headers=cab,
                   json={"nit": nit})
    assert r.status_code == 200, r.text
    return r.json()


# ════════════════════════════════════════════════════════════════════════════
# El interruptor
# ════════════════════════════════════════════════════════════════════════════

def test_apagada_todo_404_con_credencial_valida_y_401_sin_ella(client, escena, monkeypatch):
    _op, ana, _bea = escena
    llave = generar(client, ana)["llave"]
    monkeypatch.delenv("INTEGRACION_ERP", raising=False)
    admin = miembro(client, "mercadouno", "beto@mercado.example", "admin")
    trabajador = miembro(client, "mercadouno", "tito@mercado.example", "worker")
    for cab in (ana, admin, trabajador):
        for metodo, ruta in (("get", "/api/integracion/app/disponible"), ("get", "/api/integracion/app/tarjeta"),
                             ("post", "/api/integracion/app/llaves"), ("get", "/api/integracion/app/productos"),
                             ("get", "/api/integracion/app/cobros"), ("get", "/api/integracion/app/coleccion")):
            assert getattr(client, metodo)(ruta, headers=cab).status_code == 404, (ruta, cab)
    for metodo, ruta in (("get", "/estado"), ("get", "/sedes"), ("put", "/productos"), ("put", "/ventas"),
                         ("get", "/cobros"), ("post", "/cobros/1-202611/resultado")):
        assert getattr(client, metodo)(f"/api/integracion/v1{ruta}", headers=con(llave)).status_code == 404, ruta
    # Sin credencial (o con una que no es), el 401 de siempre.
    assert client.get("/api/integracion/v1/estado").status_code == 401
    assert client.get("/api/integracion/v1/estado", headers=con("rcb_inventada")).status_code == 401
    assert client.get("/api/integracion/app/tarjeta").status_code == 401


@pytest.mark.parametrize("valor,prendido", [
    ("1", True), ("true", True), ("si", True), ("sí", True), (" ON ", True), ("0", False), ("", False), ("yes", False),
])
def test_los_valores_que_la_encienden(client, monkeypatch, valor, prendido):
    from app.services import integracion_erp

    monkeypatch.setenv("INTEGRACION_ERP", valor)
    assert integracion_erp.encendido() is prendido


# ════════════════════════════════════════════════════════════════════════════
# Las llaves
# ════════════════════════════════════════════════════════════════════════════

def test_la_llave_se_muestra_una_vez_y_se_guarda_su_hash(client, escena):
    from app.clientes import sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    _op, ana, _bea = escena
    r = generar(client, ana, "Pruebas en Postman")
    secreto = r["llave"]
    assert secreto.startswith("rcb_") and len(secreto) >= 40
    assert r["pista"] == f"{secreto[:10]}…{secreto[-4:]}"
    reg = sesion_registro()
    try:
        fila = reg.query(LlaveDeIntegracion).one()
        assert fila.hash == hashlib.sha256(secreto.encode()).hexdigest()
        assert secreto not in json.dumps({c.name: str(getattr(fila, c.name)) for c in fila.__table__.columns})
    finally:
        reg.close()
    tarjeta = client.get("/api/integracion/app/tarjeta", headers=ana)
    assert tarjeta.status_code == 200
    assert secreto not in tarjeta.text
    (una,) = tarjeta.json()["llaves"]
    assert (una["nombre"], una["ultimo_uso_en"]) == ("Pruebas en Postman", None)
    assert tarjeta.json()["api"].endswith("/api/integracion/v1")
    # La llave anda y deja el último uso.
    estado = client.get("/api/integracion/v1/estado", headers=con(secreto))
    assert estado.status_code == 200, estado.text
    assert estado.json()["supermercado"] == "Mercado Uno" and estado.json()["llave"] == "Pruebas en Postman"
    assert client.get("/api/integracion/app/tarjeta", headers=ana).json()["llaves"][0]["ultimo_uso_en"]
    # En la bitácora del supermercado, sin el secreto.
    lineas = _bitacora("mercadouno")
    assert any(a == "integracion.llave_alta" and "Pruebas en Postman" in d for _r, a, d in lineas)
    assert all(secreto not in d for _r, _a, d in lineas)


def test_tope_de_llaves_y_revocar(client, escena):
    _op, ana, _bea = escena
    llaves = [generar(client, ana, f"Llave {i}") for i in range(5)]
    r = client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "Sexta"})
    assert r.status_code == 409 and "revoca" in r.json()["detail"]
    assert client.post("/api/integracion/app/llaves", headers=ana, json={"nombre": "  "}).status_code == 422
    primera = llaves[0]
    assert client.get("/api/integracion/v1/estado", headers=con(primera["llave"])).status_code == 200
    assert client.delete(f"/api/integracion/app/llaves/{primera['id']}", headers=ana).status_code == 200
    r = client.get("/api/integracion/v1/estado", headers=con(primera["llave"]))
    assert r.status_code == 401 and "revocada" in r.json()["detail"]
    assert client.delete(f"/api/integracion/app/llaves/{primera['id']}", headers=ana).status_code == 404
    assert len(client.get("/api/integracion/app/tarjeta", headers=ana).json()["llaves"]) == 4
    assert generar(client, ana, "Otra")["llave"]
    assert any(a == "integracion.llave_baja" for _r, a, _d in _bitacora("mercadouno"))


def test_solo_el_duenio_maneja_las_llaves(client, escena):
    _op, ana, bea = escena
    llave = generar(client, ana)
    admin = miembro(client, "mercadouno", "beto@mercado.example", "admin")
    trabajador = miembro(client, "mercadouno", "tito@mercado.example", "worker")
    for cab in (admin, trabajador):
        assert client.get("/api/integracion/app/tarjeta", headers=cab).status_code == 403
        assert client.post("/api/integracion/app/llaves", headers=cab, json={"nombre": "X"}).status_code == 403
        assert client.delete(f"/api/integracion/app/llaves/{llave['id']}", headers=cab).status_code == 403
        assert client.get("/api/integracion/app/coleccion", headers=cab).status_code == 403
    # La dueña de otro supermercado no revoca una llave ajena.
    assert client.delete(f"/api/integracion/app/llaves/{llave['id']}", headers=bea).status_code == 404
    assert client.get("/api/integracion/v1/estado", headers=con(llave["llave"])).status_code == 200
    # El trabajador ni ve la plata de la app: la columna y el corte son de administración.
    assert client.get("/api/integracion/app/cobros", headers=trabajador).status_code == 403
    assert client.get("/api/integracion/app/proveedores", headers=trabajador).status_code == 403
    # Pero el buscador del planograma sí (no es plata).
    assert client.get("/api/integracion/app/productos?buscar=yo", headers=trabajador).status_code == 200


def test_borrar_el_cliente_borra_sus_llaves_y_quien_funda_de_nuevo_no_hereda(client, escena, monkeypatch):
    from app.clientes import sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    op, ana, bea = escena
    llave = generar(client, ana)["llave"]
    otra = generar(client, bea)["llave"]
    assert client.post("/api/plataforma/clientes/mercadouno/archivar", headers=op, json={"motivo": "prueba"}).status_code == 200
    assert client.get("/api/integracion/v1/estado", headers=con(llave)).status_code == 401, "archivado: nada"
    r = client.post("/api/plataforma/clientes/mercadouno/borrar", headers=op, json={"confirmacion": "mercadouno"})
    assert r.status_code == 200, r.text
    reg = sesion_registro()
    try:
        assert reg.query(LlaveDeIntegracion).filter(LlaveDeIntegracion.cliente_slug == "mercadouno").count() == 0
        assert reg.query(LlaveDeIntegracion).filter(LlaveDeIntegracion.cliente_slug == "mercadodos").count() == 1
    finally:
        reg.close()
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    nueva = fundar(client, "uid-c", "carla@nuevo.example", "mercadouno", "Mercado Uno")
    assert client.get("/api/integracion/app/tarjeta", headers=nueva).json()["llaves"] == []
    assert client.get("/api/integracion/v1/estado", headers=con(llave)).status_code == 401
    assert client.get("/api/integracion/v1/estado", headers=con(otra)).status_code == 200


def test_una_llave_de_otra_fundacion_no_abre_ni_se_lista(client, escena):
    """Aunque una fila hubiera quedado (un borrado a medias), la llave cuelga
    de la fundación: quien funda el mismo código no la ve ni la usa."""
    from datetime import datetime, timezone

    from app.clientes import sesion_registro
    from app.models.integracion import LlaveDeIntegracion

    _op, ana, _bea = escena
    secreto = "rcb_de_otra_fundacion_xxxxxxxxxxxxxxxxxxxxxxxxxx"
    reg = sesion_registro()
    try:
        reg.add(LlaveDeIntegracion(cliente_slug="mercadouno", cliente_creado=datetime(2020, 1, 1, tzinfo=timezone.utc),
                                   nombre="Vieja", hash=hashlib.sha256(secreto.encode()).hexdigest(),
                                   prefijo="rcb_de_otr", ultimos="xxxx"))
        reg.commit()
    finally:
        reg.close()
    assert client.get("/api/integracion/v1/estado", headers=con(secreto)).status_code == 401
    assert client.get("/api/integracion/app/tarjeta", headers=ana).json()["llaves"] == []


# ════════════════════════════════════════════════════════════════════════════
# La API: llaves, estados de cuenta, aislamiento, freno
# ════════════════════════════════════════════════════════════════════════════

def test_sin_llave_o_con_una_que_no_es(client, escena):
    _op, ana, _bea = escena
    generar(client, ana)
    r = client.get("/api/integracion/v1/estado")
    assert r.status_code == 401 and "Authorization" in r.json()["detail"]
    for mala in ("rcb_", "rcb_" + "x" * 43, "eyJhbGciOi.token.de.sesion", "x" * 500):
        assert client.get("/api/integracion/v1/estado", headers=con(mala)).status_code == 401, mala
    # La sesión de la dueña no es una llave.
    assert client.get("/api/integracion/v1/estado", headers=ana).status_code == 401


@pytest.mark.parametrize("estado", ["solo_lectura", "suspendido"])
def test_el_estado_de_la_cuenta_con_la_regla_de_las_sesiones(client, escena, estado):
    op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    r = client.patch("/api/plataforma/clientes/mercadouno", headers=op, json={"estado": estado, "motivo": "Pago vencido"})
    assert r.status_code == 200, r.text
    lee = client.get("/api/integracion/v1/estado", headers=llave)
    escribe = client.put("/api/integracion/v1/productos", headers=llave,
                         json={"productos": [{"id_externo": "1", "nombre": "Arroz 500 g"}]})
    assert escribe.status_code == 402 and escribe.headers.get("X-Estado-Cuenta") == estado
    assert lee.status_code == (200 if estado == "solo_lectura" else 402)


def test_aislamiento_entre_supermercados(client, escena):
    _op, ana, bea = escena
    la = con(generar(client, ana)["llave"])
    lb = con(generar(client, bea)["llave"])
    client.put("/api/integracion/v1/productos", headers=la, json={"productos": [{"id_externo": "A1", "nombre": "Café de Ana"}]})
    client.put("/api/integracion/v1/productos", headers=lb, json={"productos": [{"id_externo": "B1", "nombre": "Café de Bea"}]})
    assert [p["id_externo"] for p in client.get("/api/integracion/v1/productos", headers=la).json()["productos"]] == ["A1"]
    assert [p["id_externo"] for p in client.get("/api/integracion/v1/productos", headers=lb).json()["productos"]] == ["B1"]
    assert client.delete("/api/integracion/v1/productos/A1", headers=lb).status_code == 404
    assert client.get("/api/integracion/v1/estado", headers=lb).json()["supermercado"] == "Mercado Dos"
    # La app de Bea tampoco ve lo de Ana.
    assert client.get("/api/integracion/app/productos?buscar=café", headers=bea).json()["total"] == 1


def test_el_freno_por_llave(client, escena, monkeypatch):
    from app.services import integracion_erp

    _op, ana, _bea = escena
    monkeypatch.setattr(integracion_erp, "PEDIDOS_POR_MINUTO", 3)
    llave = con(generar(client, ana)["llave"])
    otra = con(generar(client, ana, "Otra")["llave"])
    for _ in range(3):
        assert client.get("/api/integracion/v1/sedes", headers=llave).status_code == 200
    r = client.get("/api/integracion/v1/sedes", headers=llave)
    assert r.status_code == 429 and int(r.headers["Retry-After"]) >= 1
    assert client.get("/api/integracion/v1/sedes", headers=otra).status_code == 200, "cada llave tiene su freno"


def test_sedes_y_proveedores(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    assert {"codigo": "NAVE", "nombre": "NAVE"} in client.get("/api/integracion/v1/sedes", headers=llave).json()["sedes"]
    vender(client, ana, "PUN-01", desde="2026-11-01", hasta="2027-01-31")
    (p,) = client.get("/api/integracion/v1/proveedores", headers=llave).json()["proveedores"]
    assert p == {"nombre": "Lácteos del Valle", "nit": None, "nit_normalizado": None}
    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    (p,) = client.get("/api/integracion/v1/proveedores", headers=llave).json()["proveedores"]
    assert p == {"nombre": "Lácteos del Valle", "nit": "900.000.001-1", "nit_normalizado": "900000001"}


# ════════════════════════════════════════════════════════════════════════════
# Productos
# ════════════════════════════════════════════════════════════════════════════

def test_productos_por_lote_con_el_detalle_por_renglon(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    lote = {"productos": [
        {"id_externo": "0012345", "nombre": "Yogur griego natural 150 g", "codigo_barras": "7700000000017",
         "categoria": "Lácteos", "nit_proveedor": "900.000.001-1"},
        {"id_externo": "0012346", "nombre": "Yogur griego con miel 4 × 100 g"},
        {"nombre": "Sin ID"},
        {"id_externo": "0012347"},
        {"id_externo": "0012348", "nombre": "X", "activo": "sí"},
        "no soy un objeto",
    ]}
    r = client.put("/api/integracion/v1/productos", headers=llave, json=lote)
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert (cuerpo["recibidos"], cuerpo["creados"], cuerpo["actualizados"]) == (6, 2, 0)
    assert [x["renglon"] for x in cuerpo["rechazados"]] == [3, 4, 5, 6]
    assert "id_externo" in cuerpo["rechazados"][0]["motivo"]
    assert cuerpo["rechazados"][1]["id_externo"] == "0012347" and "nombre" in cuerpo["rechazados"][1]["motivo"]
    # Otra vez el mismo ID: actualiza, no duplica (y conserva los ceros).
    r = client.put("/api/integracion/v1/productos", headers=llave,
                   json=[{"id_externo": "0012345", "nombre": "Yogur griego natural 150 g (nuevo)"}])
    assert (r.json()["creados"], r.json()["actualizados"]) == (0, 1)
    todos = client.get("/api/integracion/v1/productos", headers=llave).json()
    assert todos["total"] == 2
    buscados = client.get("/api/integracion/v1/productos?buscar=7700000000017", headers=llave).json()["productos"]
    assert [p["id_externo"] for p in buscados] == ["0012345"]
    # Dar de baja: queda inactivo; el buscador del planograma ya no lo ofrece.
    assert client.delete("/api/integracion/v1/productos/0012346", headers=llave).json()["activo"] is False
    app = client.get("/api/integracion/app/productos?buscar=yogur", headers=ana).json()
    assert [p["id_externo"] for p in app["productos"]] == ["0012345"]
    assert client.get("/api/integracion/app/productos?id=0012346", headers=ana).json()["total"] == 1
    assert client.get("/api/integracion/app/disponible", headers=ana).json() == {"catalogo": 1, "llaves": True}
    assert any(r_ == "integracion" and "Integración · ERP" in d for r_, _a, d in _bitacora("mercadouno"))


def test_los_topes_y_los_cuerpos_que_no_son(client, escena, monkeypatch):
    from app.services import integracion_erp

    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    monkeypatch.setattr(integracion_erp, "PRODUCTOS_POR_PEDIDO", 2)
    muchos = [{"id_externo": str(i), "nombre": f"P{i}"} for i in range(3)]
    r = client.put("/api/integracion/v1/productos", headers=llave, json=muchos)
    assert r.status_code == 422 and "A lo sumo 2" in r.json()["detail"]
    r = client.put("/api/integracion/v1/productos", headers={**llave, "Content-Type": "application/json"}, content=b"{no")
    assert r.status_code == 422 and r.json()["detail"] == "El cuerpo del pedido no es un JSON válido."
    assert client.put("/api/integracion/v1/productos", headers=llave, json={"productos": []}).status_code == 422
    assert client.put("/api/integracion/v1/ventas", headers=llave, json={"otra": 1}).status_code == 422


# ════════════════════════════════════════════════════════════════════════════
# Ventas
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_ventas_idempotentes_y_rechazos(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    lote = {"ventas": [
        {"fecha": "2026-11-01", "sede": "nave", "nit_proveedor": "900.000.001-1", "valor_cop": 100_000},
        {"fecha": "2026-11-01", "sede": "NAVE", "nit_proveedor": "900000001", "id_producto": "0012345", "valor_cop": 40_000, "unidades": 10},
        {"fecha": "2026-11-30", "sede": "NAVE", "nit_proveedor": "900000001", "valor_cop": 1},
        {"fecha": "2026-11-02", "sede": "LUNA", "nit_proveedor": "900000001", "valor_cop": 1},
        {"fecha": "02/11/2026", "sede": "NAVE", "nit_proveedor": "900000001", "valor_cop": 1},
        {"fecha": "2026-11-02", "sede": "NAVE", "nit_proveedor": "sin dígitos", "valor_cop": 1},
        {"fecha": "2026-11-02", "sede": "NAVE", "nit_proveedor": "900000001", "valor_cop": -5},
    ]}
    r = client.put("/api/integracion/v1/ventas", headers=llave, json=lote)
    assert r.status_code == 200, r.text
    c = r.json()
    assert (c["creados"], c["reemplazados"]) == (2, 0)
    motivos = {x["renglon"]: x["motivo"] for x in c["rechazados"]}
    assert set(motivos) == {3, 4, 5, 6, 7}
    assert "todavía no llega" in motivos[3] and "GET /sedes" in motivos[4] and "AAAA-MM-DD" in motivos[5]
    # El mismo renglón otra vez: reemplaza, no suma.
    r = client.put("/api/integracion/v1/ventas", headers=llave, json=[
        {"fecha": "2026-11-01", "sede": "NAVE", "nit_proveedor": "900.000.001-1", "valor_cop": 120_000}])
    assert (r.json()["creados"], r.json()["reemplazados"]) == (0, 1)
    vistas = client.get("/api/integracion/v1/ventas?desde=2026-11-01&hasta=2026-11-30&nit_proveedor=900.000.001-9",
                        headers=llave).json()
    assert vistas["total"] == 2
    assert sorted(v["valor_cop"] for v in vistas["ventas"]) == [40_000, 120_000]
    assert client.get("/api/integracion/v1/ventas?desde=ayer", headers=llave).status_code == 422


@RELOJ
def test_la_suma_del_periodo_por_nit_y_sede_y_la_propuesta_del_corte(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    lease = vender(client, ana, "PUN-02", desde="2026-10-01", hasta="2026-12-31", valor=0,
                   cobro={"modo": "ventas", "porcentaje": 8, "corte": "mensual"})
    client.put("/api/integracion/v1/ventas", headers=llave, json=[
        # Día 1: el total (sin producto) manda; el detalle del mismo día no se suma encima.
        {"fecha": "2026-10-01", "sede": "NAVE", "nit_proveedor": "900000001", "valor_cop": 100_000},
        {"fecha": "2026-10-01", "sede": "NAVE", "nit_proveedor": "900000001", "id_producto": "P1", "valor_cop": 60_000},
        # Día 2: sólo productos: se suman.
        {"fecha": "2026-10-02", "sede": "NAVE", "nit_proveedor": "900000001", "id_producto": "P1", "valor_cop": 30_000},
        {"fecha": "2026-10-02", "sede": "NAVE", "nit_proveedor": "900000001", "id_producto": "P2", "valor_cop": 20_000},
        # Otro proveedor y otro mes: no cuentan.
        {"fecha": "2026-10-03", "sede": "NAVE", "nit_proveedor": "800000002", "valor_cop": 999_999},
        {"fecha": "2026-11-01", "sede": "NAVE", "nit_proveedor": "900000001", "valor_cop": 999_999},
    ])
    params = {"lease_id": lease, "desde": "2026-10-01", "hasta": "2026-10-31"}
    r = client.get("/api/integracion/app/ventas-del-periodo", params=params, headers=ana).json()
    assert r["propuesta"] is None and r["motivo"] == "sin_nit", "sin NIT no se propone nada"
    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    p = client.get("/api/integracion/app/ventas-del-periodo", params=params, headers=ana).json()["propuesta"]
    assert (p["valor"], p["dias_con_ventas"], p["dias_del_periodo"]) == (150_000, 2, 31)
    assert len(p["dias_sin_ventas"]) == 29 and p["recibidas_en"]
    # Nada se carga solo: el corte sigue pendiente.
    assert [c["lease_id"] for c in client.get("/api/cobros/pendientes", headers=ana).json()] == [lease]


# ════════════════════════════════════════════════════════════════════════════
# Cobros
# ════════════════════════════════════════════════════════════════════════════

@RELOJ
def test_ciclo_de_un_cobro_fijo(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    lease = vender(client, ana, "PUN-01", desde="2026-11-01", hasta="2027-01-31", valor=900_000)
    # Sin NIT: no se le ofrece al ERP; la app dice que falta.
    r = client.get("/api/integracion/v1/cobros?periodo=2026-11", headers=llave).json()
    assert (r["cobros"], r["sin_nit"]) == ([], 1)
    (fila,) = client.get("/api/integracion/app/cobros", headers=ana).json()["cobros"]
    assert (fila["lease_id"], fila["falta_nit"], fila["estado"]) == (lease, True, "pendiente")
    assert client.post(f"/api/integracion/v1/cobros/{lease}-202611/resultado", headers=llave,
                       json={"estado": "registrado", "documento": "FV-1"}).status_code == 404

    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    (c,) = client.get("/api/integracion/v1/cobros", headers=llave).json()["cobros"]
    # El valor es el canon del mes de la app: $ 900.000 en tres meses → $ 300.000.
    assert (c["id"], c["periodo"], c["contrato"], c["sede"], c["valor"], c["estado"]) == \
        (f"{lease}-202611", "2026-11", "NAVE-PUN-01", "NAVE", 300_000, "pendiente")
    assert c["proveedor"] == {"nombre": "Lácteos del Valle", "nit": "900.000.001-1", "nit_normalizado": "900000001"}
    assert "Arriendo del espacio NAVE-PUN-01" in c["concepto"]
    serie = client.get("/api/dashboard/serie?meses=1", headers=ana).json()
    assert serie["sedes"]["NAVE"]["canon"][-1] == c["valor"], "la misma cuenta del canon"
    # Un mes que no corre, nada; uno futuro del contrato, tampoco antes de su mes (no es el periodo pedido).
    assert client.get("/api/integracion/v1/cobros?periodo=2026-10", headers=llave).json()["cobros"] == []
    assert client.get("/api/integracion/v1/cobros?periodo=2026-13", headers=llave).status_code == 422

    url = f"/api/integracion/v1/cobros/{c['id']}/resultado"
    assert client.post(url, headers=llave, json={"estado": "registrado"}).status_code == 422
    r = client.post(url, headers=llave, json={"estado": "registrado", "documento": "FV-000123"})
    assert r.status_code == 200 and r.json()["estado"] == "registrado"
    assert client.post(url, headers=llave, json={"estado": "registrado", "documento": "FV-000123"}).status_code == 200
    otro = client.post(url, headers=llave, json={"estado": "registrado", "documento": "FV-999"})
    assert otro.status_code == 409 and "FV-000123" in otro.json()["detail"]
    assert client.post(url, headers=llave, json={"estado": "rechazado", "motivo": "x"}).status_code == 409
    assert client.get("/api/integracion/v1/cobros?estado=pendiente", headers=llave).json()["cobros"] == []
    (reg,) = client.get("/api/integracion/v1/cobros?estado=registrado", headers=llave).json()["cobros"]
    assert reg["documento"] == "FV-000123"
    (fila,) = client.get("/api/integracion/app/cobros", headers=ana).json()["cobros"]
    assert (fila["estado"], fila["documento"], fila["revisar"]) == ("registrado", "FV-000123", False)
    assert sum(1 for _r, a, d in _bitacora("mercadouno") if a == "integracion.cobro" and "FV-000123" in d) == 1

    # Si el valor cambia después de registrado, no se cambia en silencio: «revisar».
    from app.models.models import SpaceLease

    db = _bd("mercadouno")
    try:
        db.get(SpaceLease, lease).monthly_rent = 1_200_000
        db.commit()
    finally:
        db.close()
    (reg,) = client.get("/api/integracion/v1/cobros", headers=llave).json()["cobros"]
    assert (reg["estado"], reg["valor"], reg["valor_registrado"], reg["revisar"]) == ("registrado", 400_000, 300_000, True)
    assert client.get("/api/integracion/app/cobros", headers=ana).json()["cobros"][0]["revisar"] is True


@RELOJ
def test_ciclo_de_un_cobro_por_ventas_rechazado_y_vuelto_a_ofrecer(client, escena):
    _op, ana, _bea = escena
    llave = con(generar(client, ana)["llave"])
    lease = vender(client, ana, "PUN-02", desde="2026-10-01", hasta="2026-12-31", valor=0,
                   cobro={"modo": "ventas", "porcentaje": 8, "corte": "mensual"})
    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    # Sin corte cargado no hay cobro que ofrecer.
    assert client.get("/api/integracion/v1/cobros?periodo=2026-10", headers=llave).json()["cobros"] == []
    r = client.post(f"/api/cobros/{lease}/cortes", headers=ana,
                    json={"periodo_desde": "2026-10-01", "periodo_hasta": "2026-10-31", "ventas": 4_512_300})
    assert r.status_code == 201, r.text
    (c,) = client.get("/api/integracion/v1/cobros?periodo=2026-10", headers=llave).json()["cobros"]
    assert (c["valor"], c["ventas"], c["porcentaje"], c["tipo"]) == (360_984, 4_512_300, 8.0, "ventas")
    assert "8 % de las ventas" in c["concepto"]
    url = f"/api/integracion/v1/cobros/{c['id']}/resultado"
    assert client.post(url, headers=llave, json={"estado": "rechazado"}).status_code == 422
    r = client.post(url, headers=llave, json={"estado": "rechazado", "motivo": "El proveedor no existe en el ERP"})
    assert r.status_code == 200 and r.json()["motivo"] == "El proveedor no existe en el ERP"
    (fila,) = client.get("/api/integracion/app/cobros", headers=ana).json()["cobros"]
    assert (fila["id"], fila["estado"], fila["motivo"]) == (c["id"], "rechazado", "El proveedor no existe en el ERP")
    # «Volver a ofrecer» lo regresa a pendiente (sólo administración, y queda en la bitácora).
    trabajador = miembro(client, "mercadouno", "tito@mercado.example", "worker")
    assert client.post(f"/api/integracion/app/cobros/{c['id']}/volver-a-ofrecer", headers=trabajador).status_code == 403
    assert client.post(f"/api/integracion/app/cobros/{c['id']}/volver-a-ofrecer", headers=ana).json()["estado"] == "pendiente"
    assert client.post(f"/api/integracion/app/cobros/{c['id']}/volver-a-ofrecer", headers=ana).status_code == 409
    (c,) = client.get("/api/integracion/v1/cobros?periodo=2026-10", headers=llave).json()["cobros"]
    assert c["estado"] == "pendiente"
    assert client.post(url, headers=llave, json={"estado": "registrado", "documento": "FV-7"}).json()["estado"] == "registrado"
    assert any(a == "integracion.cobro_reofrecido" for _r, a, _d in _bitacora("mercadouno"))


@RELOJ
def test_un_cobro_de_otro_supermercado_no_existe(client, escena):
    _op, ana, bea = escena
    la = con(generar(client, ana)["llave"])
    lb = con(generar(client, bea)["llave"])
    lease = vender(client, ana, "PUN-01", desde="2026-11-01", hasta="2027-01-31")
    poner_nit(client, ana, "Lácteos del Valle", "900.000.001-1")
    assert len(client.get("/api/integracion/v1/cobros", headers=la).json()["cobros"]) == 1
    assert client.get("/api/integracion/v1/cobros", headers=lb).json()["cobros"] == []
    r = client.post(f"/api/integracion/v1/cobros/{lease}-202611/resultado", headers=lb,
                    json={"estado": "registrado", "documento": "FV-1"})
    assert r.status_code == 404
    assert client.post("/api/integracion/v1/cobros/raro/resultado", headers=la,
                       json={"estado": "registrado", "documento": "FV-1"}).status_code == 404


# ════════════════════════════════════════════════════════════════════════════
# El NIT
# ════════════════════════════════════════════════════════════════════════════

def test_el_nit_se_normaliza_y_se_valida_suave(client, escena):
    from app.services.integracion_erp import nit_normalizado

    assert nit_normalizado("900.123.456-7") == "900123456"
    assert nit_normalizado("900123456") == "900123456"
    assert nit_normalizado("9001234567") == "9001234567", "sin guion no se adivina el dígito de verificación"
    _op, ana, _bea = escena
    vender(client, ana, "PUN-01", desde="2026-11-01", hasta="2027-01-31")
    pid = _proveedor_id(client, ana, "Lácteos del Valle")
    for malo in ("NIT 900", "900-12", "12.3", "900.123.456-7-8", "1" * 20):
        r = client.put(f"/api/integracion/app/proveedores/{pid}/nit", headers=ana, json={"nit": malo})
        assert r.status_code == 422, malo
    assert poner_nit(client, ana, "Lácteos del Valle", " 900.123.456-7 ")["nit"] == "900.123.456-7"
    assert poner_nit(client, ana, "Lácteos del Valle", "")["nit"] is None
    assert any(a == "proveedor.nit" for _r, a, _d in _bitacora("mercadouno"))
    # Quien administra lo ve en la lista de proveedores; el trabajador, no.
    poner_nit(client, ana, "Lácteos del Valle", "900123456")
    trabajador = miembro(client, "mercadouno", "tito@mercado.example", "worker")
    assert client.get("/api/suppliers/", headers=ana).json()[0]["nit"] == "900123456"
    assert "nit" not in client.get("/api/suppliers/", headers=trabajador).json()[0]


# ════════════════════════════════════════════════════════════════════════════
# La colección de Postman, las tablas
# ════════════════════════════════════════════════════════════════════════════

def test_la_coleccion_servida_es_la_del_repositorio(client, escena):
    _op, ana, _bea = escena
    r = client.get("/api/integracion/app/coleccion", headers=ana)
    assert r.status_code == 200 and "attachment" in r.headers["content-disposition"]
    repo = (RAIZ / "docs" / "integracion" / "recabra.postman_collection.json").read_bytes()
    assert r.content == repo, "la colección de backend/app/integracion/ y la de docs/integracion/ difieren"
    col = json.loads(repo)
    assert col["info"]["schema"].endswith("/v2.1.0/collection.json")
    assert {v["key"] for v in col["variable"]} >= {"base", "llave"}
    assert col["auth"]["bearer"][0]["value"] == "{{llave}}"
    rutas = set()
    for grupo in col["item"]:
        for it in grupo["item"]:
            rutas.add((it["request"]["method"], "/" + "/".join(it["request"]["url"]["path"])))
    for esperada in (("GET", "/estado"), ("GET", "/sedes"), ("GET", "/proveedores"), ("PUT", "/productos"),
                     ("GET", "/productos"), ("DELETE", "/productos/0020001"), ("PUT", "/ventas"), ("GET", "/ventas"),
                     ("GET", "/cobros"), ("POST", "/cobros/{{cobro}}/resultado")):
        assert esperada in rutas, esperada


def test_las_tablas_estan_clasificadas(client):
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    assert "llaves_de_integracion" in Base.metadata.tables
    assert "llaves_de_integracion" in TABLAS_DEL_REGISTRO and "llaves_de_integracion" not in TABLAS_DEL_CLIENTE
    negocio = {"productos_del_erp", "ventas_del_erp", "cobros_al_erp"}
    assert negocio <= TABLAS_DEL_CLIENTE and not (negocio & TABLAS_DEL_REGISTRO)
