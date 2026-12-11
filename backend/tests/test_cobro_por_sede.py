"""El cobro por sede (decisión del dueño, 2026-11-27).

Lo que estas pruebas fijan, regla por regla (``services/cobro_por_sede.py``):

1. Mes calendario: una sede está en el plan del mes si entró en la cuenta del
   mes o se agregó durante el mes; el día 1 sigue la del mes anterior hasta
   que se cuente (los primeros días); el cambio de mes.
2. Una sede fuera del plan no guarda contratos, reservas ni planogramas (402
   ``X-Plan: sede``); ``?validar=1`` sigue; dibujarla sigue libre.
3. Día 15: el mes completo; día 16: la mitad. Lo mismo al activar.
4. Lo pagado no se devuelve (borrar la sede no toca lo pagado).
5. En uso por contrato, por reserva y por planograma; sin ninguna, $ 0.
6. La cuenta PROPUESTA y su constancia (bitácora + reporte de transparencia).
7. 6 sedes en uso: 20 %; la 11.ª, cotizar (sin pago en línea).
8. Renombrar, papelera y restaurar; una sede nueva con el mismo nombre paga.
9. Sin fila de plan y con suscripción de precio acordado: como hoy.
10. Al encender: lo que está en uso queda en el plan y no se cobra hacia atrás.
11. La planilla con una sede fuera del plan no guarda nada y dice cuál.
12. Quién ve qué: el trabajador ningún monto, el administrador a quién pedírselo.
Además: apagado = como hoy, el pago en línea de una sede (idempotente, monto
distinto), aislamiento entre clientes.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import json
from datetime import date, timedelta
from urllib.parse import parse_qs, urlparse

import pytest

from plan_ayudas import OPERADORA, fundar, hoy, miembro, operadora, pedido, plano

PRECIOS = {
    "PLAN_PRECIO_COP": "490000", "PLAN_PRECIO_UNIDAD": "sede_mes",
    "PLAN_DESCUENTO_DESDE_SEDE": "6", "PLAN_DESCUENTO_PCT": "20", "PLAN_COTIZAR_MAS_DE_SEDES": "10",
}
#: La suscripción que registra la operadora al activar: por sede, al precio de lista.
SUSCRIPCION = {"modo": "manual", "valor_cop": 490_000, "unidad": "sede_mes", "cantidad": 1}
WOMPI = {
    "WOMPI_PUBLIC_KEY": "pub_test_LLAVE", "WOMPI_INTEGRITY_SECRET": "test_integrity_X",
    "WOMPI_EVENTS_SECRET": "test_events_X", "PLAN_PRECIO_EN_LINEA_COP": "507000",
    "WOMPI_PUBLIC_KEY_": "", "WOMPI_PRUEBAS_PARA": "mercado,otro",
}


@pytest.fixture()
def encendido(gratis, monkeypatch):
    for k, v in PRECIOS.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setenv("COBRO_POR_SEDE", "1")
    monkeypatch.setenv("SEDE_DE_EJEMPLO", "0")
    return gratis


@pytest.fixture()
def wompi(monkeypatch):
    for k, v in WOMPI.items():
        monkeypatch.setenv(k, v)


@pytest.fixture()
def correos(monkeypatch):
    from app.services import mailer

    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to_bg", lambda a, asunto, html: enviados.append((list(a), asunto)) or True)
    monkeypatch.setattr(mailer, "send_mail_to", lambda a, asunto, html: enviados.append((list(a), asunto)) or True)
    return enviados


def poner_dia(monkeypatch, dia: date) -> None:
    """El reloj del cobro por sede (sólo el suyo: los contratos siguen con el
    día de verdad)."""
    from app.services import cobro_por_sede

    monkeypatch.setattr(cobro_por_sede, "hoy", lambda: dia)


def _reg():
    from app.clientes import sesion_registro

    return sesion_registro()


def _activo(client, monkeypatch, *, slug="mercado", sedes=("NORTE", "SUR"), activar_con="NORTE"):
    """Funda un supermercado en gratis con sus sedes dibujadas y lo activa
    desde la consola agregando ``activar_con``. Devuelve (dueña, operadora)."""
    op = operadora(client, monkeypatch)
    duena = fundar(client, f"uid-{slug}", f"ana@{slug}.example", slug, slug.title())
    # En gratis se dibujan hasta 3 sedes: el resto, ya con el plan activo.
    for s in sedes[:3]:
        plano(client, duena, s)
    if activar_con:
        r = client.post(f"/api/plataforma/clientes/{slug}/plan/activar", headers=op,
                        json={"referencia_pago": "TRF-1", "sede": activar_con, "suscripcion": SUSCRIPCION})
        assert r.status_code == 200, r.text
        assert r.json()["sede"] == activar_con
    for s in sedes[3:]:
        plano(client, duena, s)
    return duena, op


def vender(client, cab, sede, codigo="PUN-01", **kw):
    return client.post("/api/contratos/vender", headers=cab, json=pedido(sede, f"{sede}-{codigo}", **kw))


# ════════════════════════════════════════════════════════════════════════════
# Regla 2: la compuerta por sede
# ════════════════════════════════════════════════════════════════════════════

def test_la_sede_del_plan_guarda_y_la_otra_no(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    assert vender(encendido, duena, "NORTE").status_code == 200
    r = vender(encendido, duena, "SUR")
    assert r.status_code == 402, r.text
    assert r.headers["x-plan"] == "sede" and r.headers["x-plan-sede"] == "SUR"
    assert "SUR" in r.json()["detail"] and "$" not in r.json()["detail"]
    # Armar y ver el total sigue (validar), y dibujar la sede sigue libre.
    assert encendido.post("/api/contratos/vender?validar=1", headers=duena,
                          json=pedido("SUR", "SUR-PUN-01")).status_code == 200
    plano(encendido, duena, "SUR", codigos=("PUN-01", "PUN-02", "PUN-03"))
    # Nada quedó guardado en SUR.
    from app.services import cobro_por_sede

    from app.clientes import buscar, sesion_de

    db = sesion_de(buscar("mercado"))
    try:
        assert "SUR" not in cobro_por_sede.en_uso(db)
        assert cobro_por_sede.en_uso(db)["NORTE"]["contratos"] == 1
    finally:
        db.close()


def test_reserva_en_una_sede_fuera_del_plan_no_se_guarda(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    r = vender(encendido, duena, "SUR", tipo="reserva")
    assert r.status_code == 402 and r.headers["x-plan"] == "sede"
    assert vender(encendido, duena, "NORTE", tipo="reserva").status_code == 200


def test_planograma_en_una_sede_fuera_del_plan_no_se_guarda(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    destino = {"nombre": "Lácteos", "tipo": "categoria", "color": "d1"}
    r = encendido.post("/api/planogramas/destinos", headers=duena, json={"sede": "SUR", **destino})
    assert r.status_code == 402 and r.headers["x-plan"] == "sede", r.text
    r = encendido.post("/api/planogramas/destinos", headers=duena, json={"sede": "NORTE", **destino})
    assert r.status_code == 201, r.text
    r = encendido.put("/api/planogramas/borrador", headers=duena, json={
        "sede": "SUR", "fixture_id": "f-SUR-PUN-01", "cara": "A", "version": 0, "piezas": []})
    assert r.status_code == 402 and r.headers["x-plan-sede"] == "SUR", r.text


# ════════════════════════════════════════════════════════════════════════════
# Regla 11: la planilla
# ════════════════════════════════════════════════════════════════════════════

def test_la_planilla_con_una_sede_fuera_del_plan_no_guarda_nada_y_dice_cual(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    d = hoy() + timedelta(days=3)
    filas = [
        {"fila": 2, "espacio": "PUN-01", "sede": "NORTE", "proveedor": "Uno", "valor": 500_000,
         "desde": d.isoformat(), "hasta": (d + timedelta(days=29)).isoformat()},
        {"fila": 3, "espacio": "PUN-02", "sede": "SUR", "proveedor": "Dos", "valor": 500_000,
         "desde": d.isoformat(), "hasta": (d + timedelta(days=29)).isoformat()},
    ]
    r = encendido.post("/api/leases/bulk/confirmar", headers=duena, json={"sede": "NORTE", "filas": filas})
    assert r.status_code == 402, r.text
    assert "SUR" in r.json()["detail"] and r.json()["sedes"] == ["SUR"]
    from app.clientes import buscar, sesion_de
    from app.services import cobro_por_sede

    db = sesion_de(buscar("mercado"))
    try:
        assert cobro_por_sede.en_uso(db) == {}  # tampoco la fila de NORTE
    finally:
        db.close()
    r = encendido.post("/api/leases/bulk/confirmar", headers=duena, json={"sede": "NORTE", "filas": filas[:1]})
    assert r.status_code == 200, r.text


# ════════════════════════════════════════════════════════════════════════════
# Regla 3: el día 15 y el 16; también al activar
# ════════════════════════════════════════════════════════════════════════════

def test_hasta_el_15_el_mes_completo_y_desde_el_16_la_mitad(encendido, wompi, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    from app.services import cobro_por_sede

    quince = cobro_por_sede.precio_de_agregar("mercado", date(2026, 12, 15), 1)
    assert (quince["mitad"], quince["transferencia_cop"], quince["en_linea_cop"]) == (False, 490_000, 507_000)
    dieciseis = cobro_por_sede.precio_de_agregar("mercado", date(2026, 12, 16), 1)
    assert (dieciseis["mitad"], dieciseis["transferencia_cop"], dieciseis["en_linea_cop"]) == (True, 245_000, 253_500)
    # Lo que ve el dueño en la pantalla, con el día de hoy escrito.
    poner_dia(monkeypatch, date(2026, 12, 20))
    cuerpo = encendido.get("/api/clientes/mi-plan/sedes", headers=duena).json()
    assert cuerpo["hoy"] == "2026-12-20" and cuerpo["fin_de_mes"] == "2026-12-31"
    assert cuerpo["agregar"]["transferencia_cop"] == 245_000 and cuerpo["agregar"]["mitad"] is True


def test_activar_en_linea_es_agregar_una_sede_con_la_regla_del_15(encendido, wompi, monkeypatch):
    operadora(encendido, monkeypatch)
    duena = fundar(encendido, "uid-m", "ana@mercado.example", "mercado", "Mercado")
    for s in ("NORTE", "SUR", "ESTE"):
        plano(encendido, duena, s)
    poner_dia(monkeypatch, date(2026, 11, 27))
    # El camino de antes (todas las sedes dibujadas) ya no activa.
    assert encendido.post("/api/clientes/mi-plan/pago-en-linea", headers=duena).status_code == 409
    r = encendido.post("/api/clientes/mi-plan/sedes/pago-en-linea", headers=duena, json={"sede": "NORTE"})
    assert r.status_code == 200, r.text
    assert r.json()["monto_cop"] == 253_500  # el 27: la mitad de UNA sede
    ref = r.json()["referencia"]
    assert mandar(encendido, evento(ref, 253_500)).status_code == 200
    from app.plan import plan_de

    assert plan_de("mercado") == "pago"
    assert vender(encendido, duena, "NORTE").status_code == 200
    assert vender(encendido, duena, "SUR").status_code == 402
    sus = encendido.get("/api/clientes/mi-suscripcion", headers=duena).json()["suscripcion"]
    assert (sus["unidad"], sus["cantidad"], sus["valor_cop"]) == ("sede_mes", 1, 507_000)


# ════════════════════════════════════════════════════════════════════════════
# El pago en línea de una sede: idempotente, monto distinto, la vuelta
# ════════════════════════════════════════════════════════════════════════════

def evento(referencia, monto_cop, *, estado="APPROVED", tx="tx-1", centavos=None, ambiente="test"):
    import hashlib

    trans = {"id": tx, "amount_in_cents": centavos if centavos is not None else monto_cop * 100,
             "reference": referencia, "currency": "COP", "payment_method_type": "CARD", "status": estado}
    props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"]
    ts = 1530291411
    cadena = "".join(str(trans[p.split(".")[1]]) for p in props) + str(ts) + WOMPI["WOMPI_EVENTS_SECRET"]
    return {"event": "transaction.updated", "data": {"transaction": trans}, "environment": ambiente,
            "signature": {"properties": props, "checksum": hashlib.sha256(cadena.encode()).hexdigest()},
            "timestamp": ts}


def mandar(client, cuerpo):
    return client.post("/api/pagos/wompi/eventos", content=json.dumps(cuerpo),
                       headers={"Content-Type": "application/json"})


def _filas_de(slug, sede=None):
    from app.models.sedes_del_plan import SedeDelPlan

    reg = _reg()
    try:
        q = reg.query(SedeDelPlan).filter(SedeDelPlan.cliente_slug == slug)
        if sede:
            q = q.filter(SedeDelPlan.nombre_sede == sede)
        return [(f.nombre_sede, f.periodo, f.origen, f.medio, f.mitad, f.monto_cop) for f in q.all()]
    finally:
        reg.close()


def test_agregar_una_sede_en_linea_es_idempotente_y_queda_al_instante(encendido, wompi, monkeypatch, correos):
    duena, op = _activo(encendido, monkeypatch)
    poner_dia(monkeypatch, date(2026, 12, 10))
    r = encendido.post("/api/clientes/mi-plan/sedes/pago-en-linea", headers=duena, json={"sede": "SUR"})
    assert r.status_code == 200, r.text
    ref, monto = r.json()["referencia"], r.json()["monto_cop"]
    assert monto == 507_000
    url = parse_qs(urlparse(r.json()["url"]).query)
    assert url["amount-in-cents"] == ["50700000"] and url["reference"] == [ref]
    assert vender(encendido, duena, "SUR").status_code == 402  # todavía no
    assert mandar(encendido, evento(ref, monto)).status_code == 200
    assert mandar(encendido, evento(ref, monto)).status_code == 200  # repetido
    assert _filas_de("mercado", "SUR") == [("SUR", "2026-12", "agregada", "en_linea", False, 507_000)]
    assert vender(encendido, duena, "SUR").status_code == 200
    estado = encendido.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=duena).json()
    assert estado["aplicado"] is True and estado["sede"] == "SUR" and estado["concepto"] == "sede"
    # La operadora anota el número de la cuenta de cobro de ese pago.
    pagos = encendido.get("/api/plataforma/cobros", headers=op).json()["pagos_en_linea"]["pagos"]
    mio = next(p for p in pagos if p["referencia"] == ref)
    assert mio["pendiente_operadora"] is True and mio["resultado"] == "sede_agregada", mio
    r = encendido.post(f"/api/plataforma/pagos-en-linea/{mio['id']}/cuenta-de-cobro", headers=op,
                       json={"numero": "CC-0103"})
    assert r.status_code == 200, r.text
    assert r.json()["pendiente_operadora"] is False
    # Otra transacción aprobada para el mismo intento: no agrega dos veces.
    assert mandar(encendido, evento(ref, monto, tx="tx-otra")).status_code == 200
    assert len(_filas_de("mercado", "SUR")) == 1


def test_evento_con_monto_distinto_no_agrega_la_sede(encendido, wompi, monkeypatch, correos):
    duena, _op = _activo(encendido, monkeypatch)
    poner_dia(monkeypatch, date(2026, 12, 20))
    r = encendido.post("/api/clientes/mi-plan/sedes/pago-en-linea", headers=duena, json={"sede": "SUR"})
    ref = r.json()["referencia"]
    assert r.json()["monto_cop"] == 253_500
    assert mandar(encendido, evento(ref, 253_500, centavos=100)).status_code == 200
    assert _filas_de("mercado", "SUR") == []
    assert vender(encendido, duena, "SUR").status_code == 402


def test_por_transferencia_se_pide_y_queda_cuando_la_operadora_registra_el_pago(encendido, monkeypatch, correos):
    duena, op = _activo(encendido, monkeypatch)
    poner_dia(monkeypatch, date(2026, 12, 16))
    r = encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=duena, json={"sede": "SUR"})
    assert r.status_code == 200, r.text
    assert r.json()["pendientes"][0]["monto_cop"] == 245_000
    assert any("agregar una sede" in a for _d, a in correos)
    assert vender(encendido, duena, "SUR").status_code == 402  # pedirla no la habilita
    det = encendido.get("/api/plataforma/clientes/mercado/sedes-del-plan", headers=op).json()
    assert [s["sede"] for s in det["solicitudes"]] == ["SUR"]
    r = encendido.post("/api/plataforma/clientes/mercado/sedes-del-plan", headers=op,
                       json={"sede": "SUR", "referencia": "TRF-SUR", "monto_cop": 245_000})
    assert r.status_code == 200, r.text
    assert vender(encendido, duena, "SUR").status_code == 200
    det = encendido.get("/api/plataforma/clientes/mercado/sedes-del-plan", headers=op).json()
    assert det["solicitudes"] == []
    sur = next(s for s in det["sedes"] if s["sede"] == "SUR")
    assert sur["en_plan"] and sur["filas"][0]["mitad"] is True and sur["filas"][0]["monto_cop"] == 245_000


# ════════════════════════════════════════════════════════════════════════════
# Reglas 1, 5, 6, 7: el mes, el uso, la cuenta propuesta y su constancia
# ════════════════════════════════════════════════════════════════════════════

def test_fin_de_mes_y_cambio_de_mes(encendido, monkeypatch):
    poner_dia(monkeypatch, date(2026, 11, 30))
    duena, op = _activo(encendido, monkeypatch)
    assert vender(encendido, duena, "NORTE").status_code == 200
    from app.services import cobro_por_sede

    # El 1.º, mientras no se contó: sigue la del mes anterior.
    poner_dia(monkeypatch, date(2026, 12, 1))
    assert cobro_por_sede.nombres_en_el_plan("mercado") == {"NORTE"}
    # Sin fecha tope: el 20, todavía sin contar (una falla nuestra), NORTE sigue
    # guardando. El sistema nunca corta solo.
    poner_dia(monkeypatch, date(2026, 12, 20))
    assert cobro_por_sede.nombres_en_el_plan("mercado") == {"NORTE"}
    assert vender(encendido, duena, "NORTE", codigo="PUN-02").status_code == 200
    assert vender(encendido, duena, "SUR").status_code == 402  # la que nunca se pagó, no
    # Cuando por fin se cuenta, el mes queda con lo contado ese día.
    prop = cobro_por_sede.contar("mercado")
    assert prop["periodo"] == "2026-12" and prop["sedes_en_uso"] == 1 and prop["estado"] == "propuesta"
    assert cobro_por_sede.nombres_en_el_plan("mercado") == {"NORTE"}
    assert cobro_por_sede.contar("mercado") is None  # un mes se cuenta una vez


def test_si_no_se_puede_contar_se_reintenta_y_se_avisa_una_sola_vez(encendido, monkeypatch, correos):
    poner_dia(monkeypatch, date(2026, 11, 30))
    duena, op = _activo(encendido, monkeypatch)
    assert vender(encendido, duena, "NORTE").status_code == 200
    from app import clientes
    from app.services import cobro_por_sede

    real = clientes.sesion_de_paso

    def rota(c):
        raise RuntimeError("la base no responde")

    monkeypatch.setattr(clientes, "sesion_de_paso", rota)
    # El 1.º falla: queda anotado, sin aviso todavía (el aviso es desde el día 2).
    poner_dia(monkeypatch, date(2026, 12, 1))
    assert cobro_por_sede.contar_los_que_falten() == 0
    assert not any("contar las sedes" in a for _d, a in correos)
    # El 3, dos vueltas que fallan: UN correo a quienes operan y la marca en la consola.
    poner_dia(monkeypatch, date(2026, 12, 3))
    cobro_por_sede.contar_los_que_falten()
    cobro_por_sede.contar_los_que_falten()
    avisos = [d for d, a in correos if "no se pudo contar las sedes" in a]
    assert avisos == [["op@plataforma.co"]], correos
    fila = next(c for c in encendido.get("/api/plataforma/cobros", headers=op).json()["clientes"] if c["slug"] == "mercado")
    marca = fila["cobro_por_sede"]["sin_contar"]
    assert marca["texto"] == "No se pudo contar las sedes de diciembre: siguen valiendo las de noviembre."
    assert marca["error"] == "RuntimeError: la base no responde" and marca["intentos"] == 3 and marca["avisado"]
    # Mientras tanto, NORTE sigue guardando.
    assert vender(encendido, duena, "NORTE", codigo="PUN-02").status_code == 200
    # La base vuelve: la vuelta siguiente cuenta, la marca se va y no hay otro correo.
    monkeypatch.setattr(clientes, "sesion_de_paso", real)
    poner_dia(monkeypatch, date(2026, 12, 4))
    assert cobro_por_sede.contar_los_que_falten() == 1
    fila = next(c for c in encendido.get("/api/plataforma/cobros", headers=op).json()["clientes"] if c["slug"] == "mercado")
    assert fila["cobro_por_sede"]["sin_contar"] is None
    assert fila["cobro_por_sede"]["propuesta"]["sedes_en_uso"] == 1
    assert len([a for _d, a in correos if "no se pudo contar las sedes" in a]) == 1


def test_el_dia_2_sin_contar_se_marca_aunque_no_haya_error(encendido, monkeypatch, correos):
    """Si la vuelta ni siquiera corrió, la consola lo marca igual desde el día 2."""
    poner_dia(monkeypatch, date(2026, 11, 30))
    _activo(encendido, monkeypatch)
    from app.clientes import sesion_registro
    from app.services import cobro_por_sede

    poner_dia(monkeypatch, date(2026, 12, 1))
    reg = sesion_registro()
    try:
        assert cobro_por_sede.sin_contar(reg, "mercado") is None
        poner_dia(monkeypatch, date(2026, 12, 2))
        marca = cobro_por_sede.sin_contar(reg, "mercado")
    finally:
        reg.close()
    assert marca["periodo"] == "2026-12" and marca["error"] is None
    assert cobro_por_sede.avisar_si_sigue_sin_contar("mercado") is True
    assert cobro_por_sede.avisar_si_sigue_sin_contar("mercado") is False


def test_en_uso_por_contrato_por_reserva_y_por_planograma(encendido, monkeypatch):
    _activo(encendido, monkeypatch, sedes=("NORTE", "SUR", "ESTE", "OESTE"))
    from app.clientes import buscar, sesion_de
    from app.models.models import Space
    from app.models.planogramas import Planograma, VersionDePlanograma
    from app.models.vender import ReservaDeEspacio
    from app.services import cobro_por_sede

    dia = hoy()
    db = sesion_de(buscar("mercado"))
    try:
        sur = db.query(Space).filter(Space.code == "SUR-PUN-01").first()
        if sur is None:
            sur = Space(code="SUR-PUN-01", svg_id="SUR-PUN-01", zone="SUR", sede="SUR", name="Punta", area_m2=1.0)
            db.add(sur)
            db.flush()
        from app.models.models import Supplier

        prov = Supplier(name="Prov")
        db.add(prov)
        db.flush()
        db.add(ReservaDeEspacio(space_id=sur.id, supplier_id=prov.id, desde=dia, hasta=dia + timedelta(days=30),
                                caduca=dia + timedelta(days=3), estado="viva"))
        # Una reserva caducada no cuenta.
        db.add(ReservaDeEspacio(space_id=sur.id, supplier_id=prov.id, desde=dia, hasta=dia + timedelta(days=30),
                                caduca=dia - timedelta(days=1), estado="viva"))
        pl = Planograma(sede="ESTE", fixture_id="f-ESTE-PUN-01", cara="A", version=1)
        db.add(pl)
        db.flush()
        db.add(VersionDePlanograma(planograma_id=pl.id, numero=1, rige_desde=dia - timedelta(days=90),
                                   hasta=dia - timedelta(days=60)))
        # Un planograma sin publicar (borrador) no cuenta.
        db.add(Planograma(sede="OESTE", fixture_id="f-OESTE-PUN-01", cara="A", version=1, borrador_en=None))
        db.commit()
        uso = cobro_por_sede.en_uso(db)
    finally:
        db.close()
    assert uso == {"SUR": {"contratos": 0, "reservas": 1, "planogramas": 0},
                   "ESTE": {"contratos": 0, "reservas": 0, "planogramas": 1}}


def test_sin_sedes_en_uso_la_cuenta_sale_en_cero(encendido, monkeypatch):
    poner_dia(monkeypatch, date(2026, 11, 20))
    _activo(encendido, monkeypatch)
    from app.services import cobro_por_sede

    poner_dia(monkeypatch, date(2026, 12, 1))
    prop = cobro_por_sede.contar("mercado")
    assert (prop["estado"], prop["total_cop"], prop["sedes_en_uso"]) == ("sin_cobro", 0, 0)
    assert cobro_por_sede.nombres_en_el_plan("mercado") == set()


def test_la_cuenta_propuesta_tiene_su_constancia_y_se_emite(encendido, wompi, monkeypatch):
    poner_dia(monkeypatch, date(2026, 11, 20))
    duena, op = _activo(encendido, monkeypatch)
    encendido.post("/api/plataforma/clientes/mercado/sedes-del-plan", headers=op,
                   json={"sede": "SUR", "referencia": "TRF-SUR", "monto_cop": 490_000})
    assert vender(encendido, duena, "NORTE").status_code == 200
    assert vender(encendido, duena, "SUR").status_code == 200
    poner_dia(monkeypatch, date(2026, 12, 1))
    r = encendido.post("/api/plataforma/clientes/mercado/cuenta-propuesta/contar", headers=op)
    assert r.status_code == 200, r.text
    prop = r.json()
    assert (prop["sedes_en_uso"], prop["total_cop"], prop["descuento_transferencia_cop"]) == (2, 1_014_000, 34_000)
    assert [d["sede"] for d in prop["detalle"]] == ["NORTE", "SUR"]
    from app.models.plataforma import BitacoraPlataforma

    reg = _reg()
    try:
        acciones = {(b.accion, b.periodo) for b in reg.query(BitacoraPlataforma).all()}
    finally:
        reg.close()
    assert ("sedes_contadas", "mercado:2026-12") in acciones
    reporte = encendido.get("/api/clientes/mi-reporte-plataforma", headers=duena).json()
    assert any(l["accion"] == "sedes_contadas" for l in reporte["accesos"]["lineas"])
    # La operadora la emite: la cuenta de cobro con el total y el descuento por transferencia.
    # La emisión lleva la fecha de verdad (no el reloj falso del cobro por sede): el
    # vencimiento se cuenta desde hoy, o el día que pase la fecha la prueba se rompe.
    r = encendido.post(f"/api/plataforma/cuentas-propuestas/{prop['id']}/emitir", headers=op,
                       json={"numero": "CC-0104", "vence_el": (hoy() + timedelta(days=10)).isoformat()})
    assert r.status_code == 200, r.text
    assert r.json()["factura"]["total_cop"] == 1_014_000
    sus = encendido.get("/api/clientes/mi-suscripcion", headers=duena).json()
    detalle = sus["proxima_factura"]["por_sede"]
    assert [d["sede"] for d in detalle["detalle"]] == ["NORTE", "SUR"] and sus["cobro_por_sede"] is True


def test_seis_sedes_en_uso_el_veinte_por_ciento_y_la_once_se_cotiza(encendido, wompi, monkeypatch):
    _activo(encendido, monkeypatch)
    from app.services import cobro_por_sede

    cinco, seis = cobro_por_sede.cuenta_para("mercado", 5), cobro_por_sede.cuenta_para("mercado", 6)
    assert (cinco["descuento_pct"], cinco["total_cop"]) == (0, 5 * 507_000)
    assert (seis["descuento_pct"], seis["valor_sede_en_linea_cop"], seis["valor_sede_transferencia_cop"]) == (20, 405_600, 392_000)
    assert seis["total_cop"] == 6 * 405_600 and seis["descuento_transferencia_cop"] == 6 * (405_600 - 392_000)
    assert cobro_por_sede.cuenta_para("mercado", 11)["cotizar"] is True
    # Con 10 en el plan, la 11.ª se cotiza: sin pago en línea.
    assert cobro_por_sede.precio_de_agregar("mercado", date(2026, 12, 3), 10)["cotizar"] is True
    assert cobro_por_sede.precio_de_agregar("mercado", date(2026, 12, 3), 9)["cotizar"] is False


def test_la_once_no_se_paga_se_cotiza(encendido, wompi, monkeypatch, correos):
    sedes = tuple(f"S{i:02d}" for i in range(1, 12))
    duena, op = _activo(encendido, monkeypatch, sedes=sedes, activar_con="S01")
    for s in sedes[1:10]:
        assert encendido.post("/api/plataforma/clientes/mercado/sedes-del-plan", headers=op,
                              json={"sede": s, "referencia": f"T-{s}"}).status_code == 200
    r = encendido.post("/api/clientes/mi-plan/sedes/pago-en-linea", headers=duena, json={"sede": "S11"})
    assert r.status_code == 409
    assert encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=duena,
                          json={"sede": "S11"}).status_code == 409
    r = encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=duena, json={"sede": "S11", "cotizacion": True})
    assert r.status_code == 200 and r.json()["pendientes"][0]["medio"] == "cotizacion"
    assert r.json()["agregar"]["cotizar"] is True


# ════════════════════════════════════════════════════════════════════════════
# Regla 8: renombrar, papelera, restaurar
# ════════════════════════════════════════════════════════════════════════════

def test_renombrar_conserva_lo_pagado(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    r = encendido.post("/api/layout/NORTE/renombrar", headers=duena, json={"nuevo": "NORTE2"})
    assert r.status_code == 200, r.text
    assert vender(encendido, duena, "NORTE2").status_code == 200


def test_papelera_y_restaurar_en_el_mes_conserva_y_una_nueva_con_el_mismo_nombre_paga(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    assert encendido.delete("/api/layout/NORTE", headers=duena).status_code == 204
    # Una sede NUEVA con el mismo nombre no hereda lo pagado.
    plano(encendido, duena, "NORTE")
    assert vender(encendido, duena, "NORTE").status_code == 402
    assert encendido.delete("/api/layout/NORTE", headers=duena).status_code == 204
    papelera = encendido.get("/api/layout/papelera", headers=duena).json()
    primera = min(papelera, key=lambda x: x["id"]) if isinstance(papelera, list) else min(papelera["sedes"], key=lambda x: x["id"])
    r = encendido.post(f"/api/layout/papelera/{primera['id']}/restaurar", headers=duena)
    assert r.status_code == 200, r.text
    assert vender(encendido, duena, "NORTE").status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# Reglas 9 y 10: quién no entra y lo que ya existía
# ════════════════════════════════════════════════════════════════════════════

def test_sin_fila_de_plan_todo_como_hoy(client, monkeypatch, admin):
    for k, v in PRECIOS.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setenv("COBRO_POR_SEDE", "1")
    from app.services import cobro_por_sede

    duena = fundar(client, "uid-c", "ana@completo.example", "completo", "Completo")  # sin fila de plan
    plano(client, duena, "NORTE")
    plano(client, duena, "SUR")
    assert vender(client, duena, "SUR").status_code == 200
    assert client.get("/api/clientes/mi-plan/sedes", headers=duena).json() == {"aplica": False}
    assert cobro_por_sede.aplica_a("completo") is False


def test_suscripcion_con_precio_acordado_sigue_como_hoy(encendido, monkeypatch):
    op = operadora(encendido, monkeypatch)
    duena = fundar(encendido, "uid-p", "ana@pactado.example", "pactado", "Pactado")
    plano(encendido, duena, "NORTE")
    plano(encendido, duena, "SUR")
    encendido.get("/api/clientes/mi-plan/sedes", headers=duena)  # la regla se decide (sin suscripción: entra)
    r = encendido.post("/api/plataforma/clientes/pactado/plan/activar", headers=op, json={
        "referencia_pago": "TRF-1", "suscripcion": {"modo": "manual", "valor_cop": 1_800_000,
                                                    "unidad": "supermercado_mes", "cantidad": 1}})
    assert r.status_code == 200, r.text
    assert vender(encendido, duena, "SUR").status_code == 200
    assert vender(encendido, duena, "NORTE").status_code == 200
    det = encendido.get("/api/plataforma/clientes/pactado/sedes-del-plan", headers=op).json()
    assert det["aplica"] is False and "precio acordado" in det["regla"]["motivo"]
    # La operadora lo puede poner en la regla (con motivo) y sacarlo.
    r = encendido.put("/api/plataforma/clientes/pactado/cobro-por-sede", headers=op,
                      json={"por_sede": True, "motivo": "Pasa a la lista"})
    assert r.status_code == 200 and r.json()["por_sede"] is True


def test_al_encender_lo_que_esta_en_uso_queda_y_no_se_cobra_hacia_atras(gratis, monkeypatch):
    for k, v in PRECIOS.items():
        monkeypatch.setenv(k, v)
    monkeypatch.setenv("SEDE_DE_EJEMPLO", "0")
    duena, _op = _activo(gratis, monkeypatch, activar_con=None, sedes=("NORTE", "SUR"))
    from app.services import plan as plan_srv

    plan_srv.activar_plan("mercado", origen="operadora", referencia_pago="TRF-0", actor=OPERADORA)
    # Apagado: el dueño hizo contratos en las dos sedes, como hoy.
    assert vender(gratis, duena, "NORTE").status_code == 200
    assert vender(gratis, duena, "SUR").status_code == 200
    plano(gratis, duena, "ESTE")
    monkeypatch.setenv("COBRO_POR_SEDE", "1")
    poner_dia(monkeypatch, hoy())
    from app.services import cobro_por_sede

    # Encendido: lo que estaba en uso sigue guardando este mes; ESTE (vacía), no.
    assert vender(gratis, duena, "SUR", codigo="PUN-02").status_code == 200
    assert vender(gratis, duena, "ESTE").status_code == 402
    assert cobro_por_sede.contar("mercado") is None  # este mes no se cobra hacia atrás
    poner_dia(monkeypatch, cobro_por_sede.fin_del_mes(hoy()) + timedelta(days=1))
    prop = cobro_por_sede.contar("mercado")
    assert prop is not None and prop["sedes_en_uso"] == 2


# ════════════════════════════════════════════════════════════════════════════
# Regla 12: quién ve qué; aislamiento; apagado
# ════════════════════════════════════════════════════════════════════════════

def _sin_plata(cuerpo) -> bool:
    texto = json.dumps(cuerpo)
    return not any(k in texto for k in ("_cop", "precio", "agregar", "proxima", "instrucciones"))


def test_el_trabajador_no_ve_montos_y_el_administrador_ve_a_quien_pedirselo(encendido, monkeypatch):
    duena, _op = _activo(encendido, monkeypatch)
    adm = miembro(encendido, "mercado", "admin@mercado.example", "admin")
    trab = miembro(encendido, "mercado", "trab@mercado.example", "worker")
    t = encendido.get("/api/clientes/mi-plan/sedes", headers=trab).json()
    assert t["aplica"] and _sin_plata(t) and {s["sede"]: s["en_plan"] for s in t["sedes"]} == {"NORTE": True, "SUR": False}
    assert set(t["sedes"][0]) == {"sede", "en_plan", "dibujada"}
    a = encendido.get("/api/clientes/mi-plan/sedes", headers=adm).json()
    assert _sin_plata(a) and a["duenos"]
    assert encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=adm, json={"sede": "SUR"}).status_code == 403
    d = encendido.get("/api/clientes/mi-plan/sedes", headers=duena).json()
    assert d["agregar"]["transferencia_cop"] in (490_000, 245_000)
    # El administrador tampoco guarda en SUR.
    assert vender(encendido, adm, "SUR").status_code == 402


def test_aislamiento_entre_clientes(encendido, monkeypatch):
    duena, op = _activo(encendido, monkeypatch)
    otra = fundar(encendido, "uid-o", "eva@otro.example", "otro", "Otro")
    plano(encendido, otra, "SUR")
    encendido.post("/api/plataforma/clientes/otro/plan/activar", headers=op, json={"referencia_pago": "T", "sede": "SUR"})
    # Lo pagado de una no le sirve a la otra, y cada una ve lo suyo.
    assert vender(encendido, otra, "SUR").status_code == 200
    assert vender(encendido, duena, "SUR").status_code == 402
    mia = encendido.get("/api/clientes/mi-plan/sedes", headers=otra).json()
    assert [s["sede"] for s in mia["sedes"]] == ["SUR"]
    # No se paga una sede de otro supermercado.
    assert encendido.post("/api/clientes/mi-plan/sedes/solicitud", headers=otra,
                          json={"sede": "NORTE"}).status_code == 404


def test_apagado_es_como_hoy(gratis, monkeypatch, admin):
    for k, v in PRECIOS.items():
        monkeypatch.setenv(k, v)
    monkeypatch.delenv("COBRO_POR_SEDE", raising=False)
    duena, op = _activo(gratis, monkeypatch, activar_con=None)
    r = gratis.post("/api/plataforma/clientes/mercado/plan/activar", headers=op, json={"referencia_pago": "T"})
    assert r.status_code == 200 and "sede" not in r.json()
    assert vender(gratis, duena, "SUR").status_code == 200
    assert gratis.get("/api/clientes/mi-plan/sedes", headers=duena).json() == {"aplica": False}
    for metodo, ruta in (("GET", "/api/plataforma/clientes/mercado/sedes-del-plan"),
                         ("POST", "/api/plataforma/clientes/mercado/cuenta-propuesta/contar")):
        assert gratis.request(metodo, ruta, headers=op).status_code == 404
    assert gratis.post("/api/clientes/mi-plan/sedes/solicitud", headers=duena, json={"sede": "SUR"}).status_code == 404
    cartera = gratis.get("/api/plataforma/cobros", headers=op).json()
    assert all("cobro_por_sede" not in c for c in cartera["clientes"])
    from app.models.sedes_del_plan import ReglaDeCobroPorSede

    reg = _reg()
    try:
        assert reg.query(ReglaDeCobroPorSede).count() == 0  # apagado, ni se decide
    finally:
        reg.close()
