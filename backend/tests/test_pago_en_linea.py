"""El pago en línea con Wompi (decisión del dueño, 2026-11-25).

Lo que estas pruebas fijan:

* **El interruptor**: con una sola de las cuatro variables faltando, nada
  existe (404) y todo es como antes; el ambiente sale del prefijo de la llave.
* **El evento**: firma válida e inválida (también la cabecera), evento
  repetido, monto o moneda distintos, ambiente distinto, referencia
  desconocida, transacción rechazada, firma que no cubre el monto.
* **Activar el plan**: una sola vez aunque el evento llegue dos veces; la
  suscripción por el precio de lista; queda pendiente para la operadora, con
  correo; la operadora registra la cuenta de cobro y queda pagada.
* **Pagar una cuenta de cobro**: deja al día y levanta gracia o sólo lectura;
  **nunca un suspendido**; con retenciones no se ofrece en línea.
* **Aislamiento**: una dueña no paga ni consulta lo de otro supermercado.
* **El descuento por transferencia**: el pago por transferencia que salda la
  cuenta lleva el descuento; un abono no; en línea no.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import hashlib
import json
from urllib.parse import parse_qs, urlparse

import pytest

from plan_ayudas import OPERADORA, fundar, operadora

LLAVE = "pub_test_LLAVEDEPRUEBA"
INTEGRIDAD = "test_integrity_SECRETO"
EVENTOS = "test_events_SECRETO"


@pytest.fixture()
def wompi(monkeypatch):
    """El pago en línea encendido, con llaves de prueba ficticias."""
    for k, v in {
        "WOMPI_PUBLIC_KEY": LLAVE, "WOMPI_INTEGRITY_SECRET": INTEGRIDAD, "WOMPI_EVENTS_SECRET": EVENTOS,
        "PLAN_PRECIO_EN_LINEA_COP": "507000", "PLAN_PRECIO_COP": "490000", "PLAN_PRECIO_UNIDAD": "sede_mes",
        "PLAN_DESCUENTO_DESDE_SEDE": "6", "PLAN_DESCUENTO_PCT": "20", "PLAN_COTIZAR_MAS_DE_SEDES": "10",
        # Con llaves de prueba, sólo estos clientes (el candado).
        "WOMPI_PRUEBAS_PARA": "mercadonuevo, otromercado",
    }.items():
        monkeypatch.setenv(k, v)


@pytest.fixture()
def correos(client, monkeypatch):
    from app.services import mailer

    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to_bg", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    monkeypatch.setattr(mailer, "send_mail_to", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    return enviados


def evento(referencia, monto_cop, *, estado="APPROVED", tx="1234-1610641025-49201", moneda="COP",
           ambiente="test", secreto=EVENTOS, propiedades=("transaction.id", "transaction.status",
                                                         "transaction.amount_in_cents"), centavos=None):
    """Un evento `transaction.updated` firmado como lo firma Wompi."""
    transaccion = {
        "id": tx, "amount_in_cents": centavos if centavos is not None else monto_cop * 100,
        "reference": referencia, "customer_email": "x@example.com", "currency": moneda,
        "payment_method_type": "CARD", "redirect_url": "https://x.example/pago-en-linea", "status": estado,
        "shipping_address": None, "payment_link_id": None, "payment_source_id": None,
    }
    timestamp = 1530291411
    cadena = "".join(str(transaccion[p.split(".")[1]]) for p in propiedades) + str(timestamp) + secreto
    return {
        "event": "transaction.updated", "data": {"transaction": transaccion}, "environment": ambiente,
        "signature": {"properties": list(propiedades), "checksum": hashlib.sha256(cadena.encode()).hexdigest().upper()},
        "timestamp": timestamp, "sent_at": "2026-11-25T16:45:05.000Z",
    }


def mandar(client, cuerpo, **cabeceras):
    return client.post("/api/pagos/wompi/eventos", content=json.dumps(cuerpo),
                       headers={"Content-Type": "application/json", **cabeceras})


def _registro():
    from app.clientes import sesion_registro

    return sesion_registro()


def _intento(referencia):
    from app.models.cobro import PagoEnLinea

    reg = _registro()
    try:
        f = reg.query(PagoEnLinea).filter(PagoEnLinea.referencia == referencia).one()
        reg.expunge(f)
        return f
    finally:
        reg.close()


def _estado_cuenta(slug):
    from app.models.plataforma import EstadoCliente

    reg = _registro()
    try:
        f = reg.query(EstadoCliente).filter(EstadoCliente.slug == slug).first()
        return f.estado if f else "activo"
    finally:
        reg.close()


# ════════════════════════════════════════════════════════════════════════════
# El interruptor y las firmas
# ════════════════════════════════════════════════════════════════════════════

@pytest.mark.parametrize("falta", ["WOMPI_PUBLIC_KEY", "WOMPI_INTEGRITY_SECRET", "WOMPI_EVENTS_SECRET",
                                   "PLAN_PRECIO_EN_LINEA_COP"])
def test_sin_una_de_las_cuatro_variables_no_existe(gratis, wompi, monkeypatch, falta):
    monkeypatch.delenv(falta)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    assert gratis.post("/api/clientes/mi-plan/pago-en-linea", headers=duena).status_code == 404
    assert mandar(gratis, evento("RCB-X", 507000)).status_code == 404
    plan = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert "en_linea" not in plan["como_se_paga"]
    assert plan["precio"]["valor_cop"] == 490000


def test_la_llave_dice_el_ambiente_y_una_rara_lo_apaga(client, wompi, monkeypatch):
    from app.services import pago_en_linea as p

    assert p.configuracion()["ambiente"] == "test"
    monkeypatch.setenv("WOMPI_PUBLIC_KEY", "pub_prod_ABC")
    assert p.configuracion()["ambiente"] == "prod"
    for mala in ("prv_prod_ABC", "pub_test_", "cualquiera"):
        monkeypatch.setenv("WOMPI_PUBLIC_KEY", mala)
        assert p.configuracion() is None, mala
    monkeypatch.setenv("WOMPI_PUBLIC_KEY", LLAVE)
    monkeypatch.setenv("PLAN_PRECIO_EN_LINEA_COP", "480000")  # menor que el de transferencia: no
    assert p.configuracion() is None


def test_la_firma_de_integridad_es_la_de_la_documentacion(client, wompi):
    from app.services import pago_en_linea as p

    esperada = hashlib.sha256(f"RCB-150700000COP{INTEGRIDAD}".encode()).hexdigest()
    assert p.firma_de_integridad("RCB-1", 50700000) == esperada


def test_el_checksum_del_ejemplo_de_la_documentacion(client, monkeypatch, wompi):
    """El ejemplo de docs.wompi.co: `1234-1610641025-49201APPROVED4490000` +
    `1530291411` + el secreto."""
    from app.services import pago_en_linea as p

    ev = evento("MZQ3X2DE2SMX", 44900)
    cadena = "1234-1610641025-49201APPROVED4490000" + "1530291411" + EVENTOS
    assert p.checksum_esperado(ev) == hashlib.sha256(cadena.encode()).hexdigest()
    assert p.firma_valida(ev)
    assert p.firma_valida(ev, ev["signature"]["checksum"])
    assert not p.firma_valida(ev, "0" * 64), "la cabecera X-Event-Checksum también cuenta"


# ════════════════════════════════════════════════════════════════════════════
# Activar el plan en línea
# ════════════════════════════════════════════════════════════════════════════

def _abrir_activacion(client, duena):
    r = client.post("/api/clientes/mi-plan/pago-en-linea", headers=duena)
    assert r.status_code == 200, r.text
    return r.json()


def test_el_duenio_ve_los_dos_precios_y_el_admin_no_ve_plata(gratis, wompi, monkeypatch):
    from plan_ayudas import miembro

    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    plan = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    en_linea = plan["como_se_paga"]["en_linea"]
    assert en_linea["valor_cop"] == 507000 and en_linea["ahorro_cop"] == 17000
    assert en_linea["descuento"] == {"desde_sede": 6, "pct": 20, "valor_cop": 405600}
    assert en_linea["sedes"] == 1 and en_linea["total_cop"] == 507000, "la sede de ejemplo no se cobra"
    admin = miembro(gratis, "mercadonuevo", "beto@mercado.example", "admin")
    otro = gratis.get("/api/clientes/mi-plan", headers=admin).json()
    assert "como_se_paga" not in otro and "precio" not in otro
    assert gratis.post("/api/clientes/mi-plan/pago-en-linea", headers=admin).status_code == 403
    trabajador = miembro(gratis, "mercadonuevo", "caro@mercado.example", "worker")
    assert gratis.post("/api/clientes/mi-plan/pago-en-linea", headers=trabajador).status_code == 403


def test_la_url_del_checkout_va_firmada_y_con_el_monto_en_centavos(gratis, wompi):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    cuerpo = _abrir_activacion(gratis, duena)
    url = urlparse(cuerpo["url"])
    assert f"{url.scheme}://{url.netloc}{url.path}" == "https://checkout.wompi.co/p/"
    q = {k: v[0] for k, v in parse_qs(url.query).items()}
    assert q["public-key"] == LLAVE and q["currency"] == "COP" and q["amount-in-cents"] == "50700000"
    assert q["reference"] == cuerpo["referencia"] and cuerpo["referencia"].startswith("RCB-")
    assert len(cuerpo["referencia"]) == 28
    assert q["signature:integrity"] == hashlib.sha256(
        f"{cuerpo['referencia']}50700000COP{INTEGRIDAD}".encode()).hexdigest()
    assert "/pago-en-linea?ref=" in q["redirect-url"]
    assert INTEGRIDAD not in cuerpo["url"] and EVENTOS not in cuerpo["url"]
    # Dos intentos, dos referencias distintas.
    assert _abrir_activacion(gratis, duena)["referencia"] != cuerpo["referencia"]


def test_aprobado_activa_una_sola_vez_y_deja_lo_de_la_operadora(gratis, wompi, monkeypatch, correos):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    ref = _abrir_activacion(gratis, duena)["referencia"]
    # La vuelta del navegador no activa nada: sólo pregunta.
    vuelta = gratis.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=duena).json()
    assert vuelta["estado"] == "pendiente" and vuelta["aplicado"] is False

    ev = evento(ref, 507000)
    assert mandar(gratis, ev).status_code == 200
    assert mandar(gratis, ev).json().get("repetido") is True, "un evento repetido no hace nada"

    from app.models.cobro import Suscripcion
    from app.models.plan import CambioDePlan

    reg = _registro()
    try:
        activaciones = reg.query(CambioDePlan).filter(CambioDePlan.cliente_slug == "mercadonuevo",
                                                      CambioDePlan.a == "pago").all()
        assert [(c.origen, c.referencia_pago, c.actor) for c in activaciones] == [
            ("pasarela", "1234-1610641025-49201", "sistema:pasarela")]
        sus = reg.query(Suscripcion).filter(Suscripcion.cliente_slug == "mercadonuevo").one()
        assert (sus.modo, sus.valor_cop, sus.unidad, sus.cantidad) == ("manual", 507000, "sede_mes", 1)
    finally:
        reg.close()
    fila = _intento(ref)
    assert (fila.estado, fila.resultado, fila.pendiente_operadora) == ("aprobado", "plan_activado", True)
    vuelta = gratis.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=duena).json()
    assert vuelta["estado"] == "aprobado" and vuelta["aplicado"] is True
    asuntos = [a for _, a, _ in correos]
    assert "Su plan de RECABRA está activo" in asuntos
    aviso = [(d, h) for d, a, h in correos if a == "RECABRA · pago en línea: algo por hacer"]
    assert aviso and aviso[0][0] == [OPERADORA] and INTEGRIDAD not in aviso[0][1]

    # La consola lo ve y registra la cuenta de cobro: queda pagada con ese pago.
    cartera = gratis.get("/api/plataforma/cobros", headers=op).json()
    pago = next(p for p in cartera["pagos_en_linea"]["pagos"] if p["referencia"] == ref)
    assert pago["pendiente_operadora"] and pago["monto_cop"] == 507000
    r = gratis.post(f"/api/plataforma/pagos-en-linea/{pago['id']}/cuenta-de-cobro", headers=op,
                    json={"numero": "CC-0100"})
    assert r.status_code == 200, r.text
    assert r.json()["pendiente_operadora"] is False
    cliente = next(c for c in gratis.get("/api/plataforma/cobros", headers=op).json()["clientes"]
                   if c["slug"] == "mercadonuevo")
    factura = cliente["facturas"][0]
    assert factura["numero"] == "CC-0100" and factura["estado"] == "pagada" and factura["total_cop"] == 507000
    assert [(p["medio"], p["ref_externa"]) for p in factura["pagos"]] == [("en_linea", "1234-1610641025-49201")]
    assert gratis.post(f"/api/plataforma/pagos-en-linea/{pago['id']}/cuenta-de-cobro", headers=op,
                       json={"numero": "CC-0101"}).status_code == 409


def test_firma_mal_monto_distinto_moneda_ambiente_y_referencia(gratis, wompi, monkeypatch, correos):
    operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    ref = _abrir_activacion(gratis, duena)["referencia"]

    falso = evento(ref, 507000, secreto="otro")
    assert mandar(gratis, falso).status_code == 401
    sin_monto = evento(ref, 507000, propiedades=("transaction.id", "transaction.status"))
    assert mandar(gratis, sin_monto).status_code == 401, "una firma que no cubre el monto no vale"
    ev = evento(ref, 507000)
    assert mandar(gratis, ev, **{"X-Event-Checksum": "ab" * 32}).status_code == 401
    adulterado = evento(ref, 507000)
    adulterado["data"]["transaction"]["status"] = "APPROVED"
    adulterado["data"]["transaction"]["amount_in_cents"] = 100
    assert mandar(gratis, adulterado).status_code == 401
    assert mandar(gratis, evento("RCB-NOEXISTE", 507000)).json()["ignorado"] == "referencia_desconocida"
    assert _intento(ref).estado == "pendiente"

    from app.plan import plan_de

    # Moneda distinta y ambiente distinto: no se aplica (y queda para la operadora).
    for k, malo in (("moneda", evento(ref, 507000, moneda="USD", tx="tx-usd")),
                    ("ambiente", evento(ref, 507000, ambiente="prod", tx="tx-prod"))):
        ref2 = _abrir_activacion(gratis, duena)["referencia"]
        malo["data"]["transaction"]["reference"] = ref2
        r = mandar(gratis, malo)
        assert r.json()["estado"] == "monto_distinto", k
        assert plan_de("mercadonuevo") == "gratis", k
    corto = evento(ref, 507000, centavos=50_699_900, tx="tx-corto")
    assert mandar(gratis, corto).json()["estado"] == "monto_distinto"
    fila = _intento(ref)
    assert (fila.estado, fila.pendiente_operadora) == ("monto_distinto", True)
    assert plan_de("mercadonuevo") == "gratis"
    assert any(a == "RECABRA · pago en línea: algo por hacer" for _, a, _ in correos)


def test_rechazada_se_guarda_y_no_hace_nada(gratis, wompi):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    ref = _abrir_activacion(gratis, duena)["referencia"]
    assert mandar(gratis, evento(ref, 507000, estado="PENDING")).json()["ignorado"] == "no_final"
    assert mandar(gratis, evento(ref, 507000, estado="DECLINED")).json()["estado"] == "rechazado"
    from app.plan import plan_de

    assert plan_de("mercadonuevo") == "gratis"
    assert _intento(ref).estado == "rechazado"
    assert gratis.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=duena).json()["estado"] == "rechazado"


def test_con_mas_sedes_de_las_que_se_cotizan_no_hay_pago_en_linea(client, wompi):
    from app.services import pago_en_linea as p

    conf = p.configuracion()
    assert p.precios_para(conf, 6) == {"unidades": 6, "en_linea_cop": 405600, "transferencia_cop": 392000,
                                       "total_en_linea_cop": 2_433_600, "total_transferencia_cop": 2_352_000}
    assert p.precios_para(conf, 10)["total_en_linea_cop"] == 4_056_000
    assert p.precios_para(conf, 11) is None
    assert p.para_la_pantalla(conf, 11)["total_cop"] is None


# ════════════════════════════════════════════════════════════════════════════
# Pagar una cuenta de cobro en línea
# ════════════════════════════════════════════════════════════════════════════

SUSCRIPCION = {"modo": "manual", "valor_cop": 507000, "unidad": "sede_mes", "cantidad": 1,
               "razon_social": "Mercado Nuevo S.A.S.", "nit": "900123456-7"}


@pytest.fixture()
def escena(client, wompi, monkeypatch):
    """Un supermercado pago con suscripción, su dueña y la operadora; y un
    segundo supermercado, para el aislamiento."""
    op = operadora(client, monkeypatch)
    duena = fundar(client, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    otra = fundar(client, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    for slug in ("mercadonuevo", "otromercado"):
        r = client.put(f"/api/plataforma/clientes/{slug}/suscripcion", json=SUSCRIPCION, headers=op)
        assert r.status_code == 200, r.text
    return op, duena, otra


def _emitir(client, op, slug, numero, **extra):
    r = client.post(f"/api/plataforma/clientes/{slug}/facturas", headers=op,
                    json={"periodo": extra.pop("periodo", "2026-11"), "numero": numero, **extra})
    assert r.status_code == 200, r.text
    return r.json()


def _pagar_en_linea(client, duena, factura_id, esperado=200):
    r = client.post("/api/clientes/mi-suscripcion/pago-en-linea", headers=duena, json={"factura_id": factura_id})
    assert r.status_code == esperado, r.text
    return r.json()


def test_la_duenia_ve_los_dos_caminos_con_el_descuento(client, escena):
    op, duena, _ = escena
    _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000)
    cuerpo = client.get("/api/clientes/mi-suscripcion", headers=duena).json()
    prox = cuerpo["proxima_factura"]
    assert cuerpo["pago_en_linea"] is True
    assert (prox["total_cop"], prox["descuento_transferencia_cop"], prox["en_linea_cop"], prox["por_transferencia_cop"]) \
        == (507000, 17000, 507000, 490000)


def test_pagar_una_cuenta_de_cobro_la_deja_al_dia_y_levanta_solo_lectura(client, escena):
    from datetime import timedelta

    from app.fechas import hoy

    op, duena, _ = escena
    vence = hoy() - timedelta(days=40)
    f = _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000,
                emitida_el=(vence - timedelta(days=30)).isoformat(), vence_el=vence.isoformat())
    r = client.patch("/api/plataforma/clientes/mercadonuevo", headers=op,
                     json={"estado": "solo_lectura", "motivo": "Pago vencido"})
    assert r.status_code == 200
    ref = _pagar_en_linea(client, duena, f["id"])["referencia"]  # en sólo lectura también se paga
    assert _intento(ref).monto_cop == 507000, "en línea se paga sin descuento"
    ev = evento(ref, 507000, tx="tx-factura-1")
    assert mandar(client, ev).status_code == 200
    assert mandar(client, ev).json().get("repetido") is True
    cliente = next(c for c in client.get("/api/plataforma/cobros", headers=op).json()["clientes"]
                   if c["slug"] == "mercadonuevo")
    factura = cliente["facturas"][0]
    assert factura["estado"] == "pagada"
    assert [(p["medio"], p["valor_recibido_cop"], p["descuento_cop"], p["registrado_por"]) for p in factura["pagos"]] \
        == [("en_linea", 507000, 0, "sistema:pasarela")], "un solo pago aunque el evento llegó dos veces"
    assert _estado_cuenta("mercadonuevo") == "activo"
    assert _intento(ref).pendiente_operadora is False


def test_un_suspendido_no_se_levanta_nunca(client, escena, correos):
    op, duena, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1")
    client.patch("/api/plataforma/clientes/mercadonuevo", headers=op,
                 json={"estado": "suspendido", "motivo": "Lo decidió la operadora"})
    ref = _pagar_en_linea(client, duena, f["id"])["referencia"]
    assert mandar(client, evento(ref, 507000, tx="tx-susp")).status_code == 200
    assert _estado_cuenta("mercadonuevo") == "suspendido"
    fila = _intento(ref)
    assert fila.resultado == "pago_registrado" and fila.pendiente_operadora is True
    assert any(a == "RECABRA · pago en línea: algo por hacer" for _, a, _ in correos)


def test_aislamiento_entre_supermercados(client, escena):
    op, duena, otra = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1")
    # La dueña del otro no paga ni consulta la cuenta de cobro ajena.
    _pagar_en_linea(client, otra, f["id"], esperado=404)
    ref = _pagar_en_linea(client, duena, f["id"])["referencia"]
    assert client.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=otra).status_code == 404
    assert client.get(f"/api/clientes/mi-suscripcion/pagos-en-linea/{ref}", headers=duena).status_code == 200


def test_con_retenciones_se_paga_por_transferencia(client, escena):
    op, duena, _ = escena
    client.put("/api/plataforma/clientes/mercadonuevo/suscripcion", headers=op,
               json={**SUSCRIPCION, "retefuente_pct": 4})
    f = _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000)
    assert f["en_linea_cop"] is None and f["por_transferencia_cop"] == 507000 - 20280 - 17000
    _pagar_en_linea(client, duena, f["id"], esperado=409)


def test_una_cuenta_pagada_o_anulada_no_se_paga(client, escena):
    op, duena, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1")
    client.post(f"/api/plataforma/facturas/{f['id']}/anular", headers=op, json={"motivo": "salió mal"})
    _pagar_en_linea(client, duena, f["id"], esperado=409)


def test_la_consola_no_puede_registrar_el_medio_en_linea(client, escena):
    op, _, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1")
    r = client.post(f"/api/plataforma/facturas/{f['id']}/pagos", headers=op,
                    json={"medio": "en_linea", "valor_recibido_cop": 507000, "ref_externa": "X"})
    assert r.status_code == 422


# ════════════════════════════════════════════════════════════════════════════
# El descuento por transferencia
# ════════════════════════════════════════════════════════════════════════════

def test_el_pago_por_transferencia_que_salda_lleva_el_descuento(client, escena):
    op, _, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000)
    r = client.post(f"/api/plataforma/facturas/{f['id']}/pagos", headers=op,
                    json={"medio": "transferencia", "valor_recibido_cop": 490000, "ref_externa": "TRX-1"})
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert cuerpo["factura"]["estado"] == "pagada" and cuerpo["pago"]["descuento_cop"] == 17000


def test_un_abono_no_lleva_descuento_y_el_que_cierra_si(client, escena):
    op, _, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000)
    r = client.post(f"/api/plataforma/facturas/{f['id']}/pagos", headers=op,
                    json={"medio": "transferencia", "valor_recibido_cop": 200000, "ref_externa": "TRX-1"})
    assert r.json()["pago"]["descuento_cop"] == 0 and r.json()["factura"]["estado"] == "emitida"
    assert r.json()["factura"]["por_transferencia_cop"] == 290000
    r = client.post(f"/api/plataforma/facturas/{f['id']}/pagos", headers=op,
                    json={"medio": "transferencia", "valor_recibido_cop": 290000, "ref_externa": "TRX-2"})
    assert r.json()["pago"]["descuento_cop"] == 17000 and r.json()["factura"]["estado"] == "pagada"


def test_otro_medio_no_lleva_descuento_y_las_de_antes_no_cambian(client, escena):
    op, _, _ = escena
    f = _emitir(client, op, "mercadonuevo", "CC-1", descuento_transferencia_cop=17000)
    r = client.post(f"/api/plataforma/facturas/{f['id']}/pagos", headers=op,
                    json={"medio": "otro", "valor_recibido_cop": 490000, "ref_externa": "R-1"})
    assert r.json()["pago"]["descuento_cop"] == 0 and r.json()["factura"]["estado"] == "emitida"
    # Sin descuento (lo de antes y un precio pactado propio): nada cambia.
    g = _emitir(client, op, "mercadonuevo", "CC-2", periodo="2026-12")
    assert g["descuento_transferencia_cop"] == 0 and g["por_transferencia_cop"] == g["total_cop"]
    r = client.post(f"/api/plataforma/facturas/{g['id']}/pagos", headers=op,
                    json={"medio": "transferencia", "valor_recibido_cop": 490000, "ref_externa": "R-2"})
    assert r.json()["factura"]["estado"] == "emitida", "sin descuento, 490.000 es un abono"


def test_el_descuento_no_puede_ser_el_total(client, escena):
    op, _, _ = escena
    r = client.post("/api/plataforma/clientes/mercadonuevo/facturas", headers=op,
                    json={"periodo": "2026-11", "numero": "CC-1", "descuento_transferencia_cop": 507000})
    assert r.status_code == 422


def test_la_tabla_es_del_registro(client):
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    assert "pagos_en_linea" in Base.metadata.tables
    assert "pagos_en_linea" in TABLAS_DEL_REGISTRO and "pagos_en_linea" not in TABLAS_DEL_CLIENTE


# ════════════════════════════════════════════════════════════════════════════
# El candado de las llaves de PRUEBA (`WOMPI_PRUEBAS_PARA`)
# ════════════════════════════════════════════════════════════════════════════

def test_con_llaves_de_prueba_fuera_de_la_lista_es_como_apagado(gratis, wompi, monkeypatch):
    monkeypatch.setenv("WOMPI_PRUEBAS_PARA", "otromercado")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    plan = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert "en_linea" not in plan["como_se_paga"] and plan["precio"]["valor_cop"] == 490000
    assert gratis.post("/api/clientes/mi-plan/pago-en-linea", headers=duena).status_code == 404
    assert gratis.get("/api/clientes/mi-suscripcion/pagos-en-linea/RCB-X", headers=duena).status_code == 404


@pytest.mark.parametrize("lista", ["", None])
def test_con_llaves_de_prueba_y_sin_lista_no_lo_ve_nadie(gratis, wompi, monkeypatch, lista):
    if lista is None:
        monkeypatch.delenv("WOMPI_PRUEBAS_PARA")
    else:
        monkeypatch.setenv("WOMPI_PRUEBAS_PARA", lista)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    assert "en_linea" not in gratis.get("/api/clientes/mi-plan", headers=duena).json()["como_se_paga"]
    assert gratis.post("/api/clientes/mi-plan/pago-en-linea", headers=duena).status_code == 404


def test_con_llaves_de_produccion_la_lista_no_tiene_efecto(gratis, wompi, monkeypatch):
    monkeypatch.setenv("WOMPI_PUBLIC_KEY", "pub_prod_LLAVE")
    monkeypatch.setenv("WOMPI_PRUEBAS_PARA", "otromercado")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["como_se_paga"]["en_linea"]["valor_cop"] == 507000
    url = _abrir_activacion(gratis, duena)["url"]
    assert "public-key=pub_prod_LLAVE" in url


def test_el_evento_no_aplica_un_pago_de_prueba_fuera_de_la_lista(gratis, wompi, monkeypatch, correos):
    operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    ref = _abrir_activacion(gratis, duena)["referencia"]
    # La lista cambió después de abrir el pago: el evento no lo aplica.
    monkeypatch.setenv("WOMPI_PRUEBAS_PARA", "otromercado")
    assert mandar(gratis, evento(ref, 507000)).json()["estado"] == "no_aplicado"
    from app.plan import plan_de

    assert plan_de("mercadonuevo") == "gratis"
    fila = _intento(ref)
    assert (fila.estado, fila.resultado, fila.pendiente_operadora) == ("no_aplicado", "pruebas_no_permitidas", True)
    assert any(a == "RECABRA · pago en línea: algo por hacer" for _, a, _ in correos)
