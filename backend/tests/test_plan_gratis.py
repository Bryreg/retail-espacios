"""El plan gratis que pasa a pago al querer hacer contratos (2026-11-23).

Lo que decidió el dueño y estas pruebas fijan:

* Un supermercado que se funda por el alta **nace en plan gratis**; Galerías, los
  que funda la consola y todo cliente de antes siguen completos sin tocar nada
  (sin fila de plan = completo).
* En gratis se arma el contrato y se ve el total (la vista previa contesta); al
  guardarlo, 402 con ``X-Plan: gratis``. El dueño **pide la activación**: una
  solicitud, un correo a quienes operan la plataforma y una línea en su
  bitácora, sin duplicar. La operadora **activa** desde la consola (registra la
  suscripción y pasa a pago en un paso) y sale el correo al dueño.
* **Quién ve qué**: el dueño, precio y cómo se paga; un administrador, que hay
  que activar y a quién pedírselo; el trabajador, nunca plata.
* **Bajar a gratis** no es sólo lectura: lo que había se sigue viendo y sigue
  corriendo, el plano se sigue guardando; no se hacen contratos nuevos.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import pytest

from plan_ayudas import OPERADORA, cab, fundar, hoy, miembro, operadora, pedido, plano

SUSCRIPCION = {
    "modo": "manual", "valor_cop": 1_800_000, "unidad": "supermercado_mes", "cantidad": 1,
    "periodicidad_meses": 1, "plazo_pago_dias": 30, "dia_solo_lectura": 30,
    "razon_social": "Mercado Nuevo S.A.S.", "nit": "900123456-7",
    "correo_facturacion": "tesoreria@mercadonuevo.example", "municipio": "Cali",
}


def _registro():
    from app.clientes import sesion_registro

    return sesion_registro()


def _plan_guardado(slug):
    from app.models.plan import PlanDeCliente

    reg = _registro()
    try:
        fila = reg.query(PlanDeCliente).filter(PlanDeCliente.slug == slug).first()
        return fila.plan if fila else None
    finally:
        reg.close()


@pytest.fixture()
def correos(client, monkeypatch):
    """Lo que salió por correo: ``[(destinatarios, asunto, html)]``."""
    from app.services import mailer

    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to_bg", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    monkeypatch.setattr(mailer, "send_mail_to", lambda a, asunto, html: enviados.append((list(a), asunto, html)) or True)
    return enviados


# ════════════════════════════════════════════════════════════════════════════
# Nacer
# ════════════════════════════════════════════════════════════════════════════

def test_el_que_se_funda_por_el_alta_nace_gratis_y_lo_dice(gratis):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    assert _plan_guardado("mercadonuevo") == "gratis"
    cuerpo = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert cuerpo["plan"] == "gratis" and cuerpo["duena"] is True
    assert cuerpo["solicitud"] is None
    assert cuerpo["sede_de_ejemplo"] == "EJEMPLO"
    assert any("contratos" in x.lower() for x in cuerpo["incluye_pago"])

    from app.models.plan import CambioDePlan

    reg = _registro()
    try:
        cambios = reg.query(CambioDePlan).filter(CambioDePlan.cliente_slug == "mercadonuevo").all()
        assert [(c.de, c.a, c.origen, c.actor) for c in cambios] == [("—", "gratis", "alta", "sistema:alta")]
    finally:
        reg.close()


def test_galerias_y_los_clientes_de_antes_no_cambian(gratis, admin):
    """Sin fila de plan = completo: el cliente de siempre vende como siempre, y
    su pantalla no dice «plan gratis» ni tiene sede de ejemplo."""
    assert _plan_guardado("galerias") is None
    cuerpo = gratis.get("/api/clientes/mi-plan", headers=admin).json()
    assert cuerpo == {"plan": "pago", "duena": False, "sede_de_ejemplo": None}
    plano(gratis, admin)
    r = gratis.post("/api/contratos/vender", headers=admin, json=pedido("NAVE", "NAVE-PUN-01"))
    assert r.status_code == 200, r.text
    assert r.headers.get("x-plan") is None
    r = gratis.post("/api/contratos/vender", headers=admin, json=pedido("NAVE", "NAVE-PUN-02", tipo="reserva"))
    assert r.status_code == 200, r.text


def test_el_que_funda_la_consola_o_un_script_nace_completo(gratis):
    """``crear_cliente`` (la creación a mano) no pasa por el alta: sin fila."""
    from app.clientes import crear_cliente
    from app.plan import plan_de

    crear_cliente("amano", "A Mano")
    assert _plan_guardado("amano") is None
    assert plan_de("amano") == "pago"


def test_con_el_interruptor_en_pago_el_alta_es_la_de_antes(gratis, monkeypatch):
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    assert _plan_guardado("mercadonuevo") is None
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["sede_de_ejemplo"] is None
    plano(gratis, duena)
    assert gratis.post("/api/contratos/vender", headers=duena, json=pedido("NAVE", "NAVE-PUN-01")).status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# El ciclo: gratis → solicitud → activar → vende
# ════════════════════════════════════════════════════════════════════════════

def test_el_ciclo_completo(gratis, monkeypatch, correos):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    plano(gratis, duena)
    correos.clear()

    # 1. Arma el contrato y ve el total: la vista previa contesta.
    lo = pedido("NAVE", "NAVE-PUN-01")
    r = gratis.post("/api/contratos/vender?validar=1", headers=duena, json=lo)
    assert r.status_code == 200 and r.json() == {"ok": True, "filas": []}, r.text

    # 2. Guardarlo: 402, con la cabecera propia (no la de la cobranza).
    r = gratis.post("/api/contratos/vender", headers=duena, json=lo)
    assert r.status_code == 402, r.text
    assert r.headers["x-plan"] == "gratis"
    assert "x-estado-cuenta" not in r.headers
    assert "plan pago" in r.json()["detail"] and "$" not in r.json()["detail"]
    assert gratis.post("/api/contratos/vender", headers=duena, json={**lo, **pedido("NAVE", "NAVE-PUN-01", tipo="reserva")}).status_code == 402
    assert gratis.get("/api/spaces/comercial", headers=duena).json().get("NAVE-PUN-01") is None

    # 3. Pide la activación: una solicitud, un correo a la operadora, una línea.
    r = gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    assert r.status_code == 200, r.text
    assert r.json()["solicitud_nueva"] is True and r.json()["solicitud"]["enviada_el"] == hoy().isoformat()
    assert [(a, asunto) for a, asunto, _h in correos] == [([OPERADORA], "RECABRA · piden activar el plan")]
    assert "Mercado Nuevo" in correos[0][2] and "ana@mercado.example" in correos[0][2]
    lineas = gratis.get("/api/bitacora/", headers=duena, params={"limite": 50}).json()
    pedidas = [l for l in lineas if l["accion"] == "plan.solicitud"]
    assert len(pedidas) == 1 and "ana@mercado.example" in (pedidas[0]["detalle"] or "")

    # …y pedirla otra vez no duplica nada.
    r = gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    assert r.status_code == 200 and r.json()["solicitud_nueva"] is False
    assert len(correos) == 1
    assert len([l for l in gratis.get("/api/bitacora/", headers=duena, params={"limite": 50}).json()
                if l["accion"] == "plan.solicitud"]) == 1

    # 4. La consola la ve.
    consola = gratis.get("/api/plataforma/planes", headers=op).json()
    fila = next(c for c in consola["clientes"] if c["slug"] == "mercadonuevo")
    assert fila["plan"] == "gratis" and fila["solicitud_pendiente"] is True and fila["sin_fila"] is False
    de_antes = next(c for c in consola["clientes"] if c["slug"] == "galerias")
    assert de_antes["plan"] == "pago" and de_antes["sin_fila"] is True
    pendientes = [s for s in consola["solicitudes"] if s["estado"] == "pendiente"]
    assert [(s["cliente_slug"], s["email"]) for s in pendientes] == [("mercadonuevo", "ana@mercado.example")]

    # 5. «Activar plan»: la suscripción y el plan, en un paso; correo al dueño.
    correos.clear()
    r = gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op,
                    json={"referencia_pago": "TRF-2026-0001", "suscripcion": SUSCRIPCION})
    assert r.status_code == 200, r.text
    assert r.json()["plan"] == "pago" and r.json()["movido"] is True
    assert r.json()["suscripcion"]["valor_cop"] == 1_800_000
    assert _plan_guardado("mercadonuevo") == "pago"
    assert [(a, asunto) for a, asunto, _h in correos] == [(["ana@mercado.example"], "Su plan de RECABRA está activo")]
    assert "$" not in correos[0][2]

    from app.models.cobro import Suscripcion
    from app.models.plan import CambioDePlan, SolicitudDeActivacion

    reg = _registro()
    try:
        assert reg.query(Suscripcion).filter(Suscripcion.cliente_slug == "mercadonuevo").count() == 1
        ultima = reg.query(CambioDePlan).filter(CambioDePlan.cliente_slug == "mercadonuevo").order_by(CambioDePlan.id.desc()).first()
        assert (ultima.de, ultima.a, ultima.origen, ultima.actor, ultima.referencia_pago) == (
            "gratis", "pago", "operadora", OPERADORA, "TRF-2026-0001")
        s = reg.query(SolicitudDeActivacion).filter(SolicitudDeActivacion.cliente_slug == "mercadonuevo").one()
        assert (s.estado, s.atendida_por) == ("atendida", OPERADORA)
    finally:
        reg.close()

    # 6. Ahora sí guarda el contrato; la pantalla ya no dice gratis.
    r = gratis.post("/api/contratos/vender", headers=duena, json=lo)
    assert r.status_code == 200, r.text
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["plan"] == "pago"
    assert gratis.post("/api/clientes/mi-plan/solicitud", headers=duena).status_code == 409

    # Activar de nuevo no hace nada (ni otro correo).
    correos.clear()
    r = gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op, json={"referencia_pago": "TRF-2026-0001"})
    assert r.status_code == 200 and r.json()["movido"] is False
    assert correos == []


def test_si_la_suscripcion_no_pasa_no_se_activa_nada(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    r = gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op,
                    json={"referencia_pago": "TRF-1", "suscripcion": {**SUSCRIPCION, "modo": "automatico"}})
    assert r.status_code == 422, r.text  # automático sin referencia del contrato
    assert _plan_guardado("mercadonuevo") == "gratis"
    r = gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op, json={"referencia_pago": "  "})
    assert r.status_code == 422 and _plan_guardado("mercadonuevo") == "gratis"
    assert gratis.post("/api/plataforma/clientes/noexiste/plan/activar", headers=op,
                       json={"referencia_pago": "TRF-1"}).status_code == 404


def test_la_consola_del_plan_es_solo_de_la_operadora(gratis, monkeypatch, admin):
    operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    for cabecera in (duena, admin):
        assert gratis.get("/api/plataforma/planes", headers=cabecera).status_code == 403
        assert gratis.put("/api/plataforma/clientes/mercadonuevo/plan", headers=cabecera,
                          json={"plan": "pago", "motivo": "porque sí"}).status_code == 403
        assert gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=cabecera,
                           json={"referencia_pago": "X"}).status_code == 403
        assert gratis.get("/api/plataforma/clientes/mercadonuevo/plan", headers=cabecera).status_code == 403
        assert gratis.post("/api/plataforma/solicitudes-de-activacion/1/descartar", headers=cabecera).status_code == 403
    assert _plan_guardado("mercadonuevo") == "gratis"


def test_descartar_una_solicitud_deja_pedirla_de_nuevo(gratis, monkeypatch, correos):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    sid = gratis.get("/api/plataforma/planes", headers=op).json()["solicitudes"][0]["id"]
    r = gratis.post(f"/api/plataforma/solicitudes-de-activacion/{sid}/descartar", headers=op)
    assert r.status_code == 200 and r.json()["estado"] == "descartada"
    assert gratis.post(f"/api/plataforma/solicitudes-de-activacion/{sid}/descartar", headers=op).status_code == 409
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["solicitud"] is None
    assert gratis.post("/api/clientes/mi-plan/solicitud", headers=duena).json()["solicitud_nueva"] is True
    assert _plan_guardado("mercadonuevo") == "gratis"


def test_activar_por_pasarela_es_idempotente_por_referencia(gratis, correos):
    """El punto de enganche de la pasarela: la misma función, otro origen. Un
    evento que llega dos veces no hace nada la segunda."""
    fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    from app.services import plan as servicio

    correos.clear()
    uno = servicio.activar_plan("mercadonuevo", origen="pasarela", referencia_pago="wompi-123",
                                actor=servicio.ACTOR_PASARELA)
    assert uno["movido"] is True and _plan_guardado("mercadonuevo") == "pago"
    assert len(correos) == 1
    servicio.cambiar_plan("mercadonuevo", "gratis", "prueba: vuelve a gratis", OPERADORA)
    dos = servicio.activar_plan("mercadonuevo", origen="pasarela", referencia_pago="wompi-123",
                                actor=servicio.ACTOR_PASARELA)
    assert dos["movido"] is False and _plan_guardado("mercadonuevo") == "gratis"
    assert len(correos) == 1
    with pytest.raises(servicio.ErrorDePlan):
        servicio.activar_plan("mercadonuevo", origen="otro", referencia_pago="x", actor="x")


# ════════════════════════════════════════════════════════════════════════════
# Quién ve qué
# ════════════════════════════════════════════════════════════════════════════

DATOS = "Banco de Ejemplo · Ahorros 000-111-222 · RECABRA S.A.S. · NIT 900.000.000-0"


def test_el_duenio_ve_precio_y_como_se_paga(gratis, monkeypatch):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.setenv("COBRO_INSTRUCCIONES_TRANSFERENCIA", DATOS)

    # Sin precio configurado no se inventa un número.
    monkeypatch.delenv("PLAN_PRECIO_COP", raising=False)
    cuerpo = gratis.get("/api/clientes/mi-plan", headers=duena).json()
    assert cuerpo["precio"] is None
    assert cuerpo["como_se_paga"] == {"medio": "transferencia", "instrucciones": None, "instrucciones_al_pedir": True}

    # Con precio: pesos enteros y la unidad.
    monkeypatch.setenv("PLAN_PRECIO_COP", "1800000")
    monkeypatch.setenv("PLAN_PRECIO_UNIDAD", "sede_mes")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["precio"] == {"valor_cop": 1_800_000, "unidad": "sede_mes"}
    # El descuento por cantidad de sedes y desde cuántas se cotiza (decisión del
    # dueño, 2026-11-23): también de variables, y sólo cobrando por sede.
    monkeypatch.setenv("PLAN_PRECIO_COP", "490000")
    monkeypatch.setenv("PLAN_DESCUENTO_DESDE_SEDE", "6")
    monkeypatch.setenv("PLAN_DESCUENTO_PCT", "20")
    monkeypatch.setenv("PLAN_COTIZAR_MAS_DE_SEDES", "10")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["precio"] == {
        "valor_cop": 490_000, "unidad": "sede_mes",
        "descuento": {"desde_sede": 6, "pct": 20, "valor_cop": 392_000},
        "cotizar_mas_de_sedes": 10,
    }
    monkeypatch.setenv("PLAN_DESCUENTO_PCT", "120")  # un porcentaje imposible no se muestra
    assert "descuento" not in gratis.get("/api/clientes/mi-plan", headers=duena).json()["precio"]
    monkeypatch.setenv("PLAN_DESCUENTO_PCT", "20")
    monkeypatch.setenv("PLAN_PRECIO_UNIDAD", "supermercado_mes")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["precio"] == {"valor_cop": 490_000, "unidad": "supermercado_mes"}
    for variable in ("PLAN_DESCUENTO_DESDE_SEDE", "PLAN_DESCUENTO_PCT", "PLAN_COTIZAR_MAS_DE_SEDES"):
        monkeypatch.delenv(variable)
    monkeypatch.setenv("PLAN_PRECIO_COP", "muchísimo")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["precio"] is None

    # Los datos bancarios, recién después de pedir la activación (por defecto).
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    pago = gratis.get("/api/clientes/mi-plan", headers=duena).json()["como_se_paga"]
    assert pago == {"medio": "transferencia", "instrucciones": DATOS, "instrucciones_al_pedir": False}
    monkeypatch.setenv("PLAN_MOSTRAR_TRANSFERENCIA", "nunca")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["como_se_paga"]["instrucciones"] is None


def test_con_la_variable_en_siempre_los_datos_salen_antes_de_pedir(gratis, monkeypatch):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.setenv("COBRO_INSTRUCCIONES_TRANSFERENCIA", DATOS)
    monkeypatch.setenv("PLAN_MOSTRAR_TRANSFERENCIA", "siempre")
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["como_se_paga"]["instrucciones"] == DATOS


def test_un_administrador_ve_que_hay_que_activar_y_a_quien_pedirselo(gratis, monkeypatch):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.setenv("COBRO_INSTRUCCIONES_TRANSFERENCIA", DATOS)
    monkeypatch.setenv("PLAN_PRECIO_COP", "1800000")
    monkeypatch.setenv("PLAN_MOSTRAR_TRANSFERENCIA", "siempre")
    beto = miembro(gratis, "mercadonuevo", "beto@mercado.example", "admin")

    cuerpo = gratis.get("/api/clientes/mi-plan", headers=beto).json()
    assert cuerpo["plan"] == "gratis" and cuerpo["duena"] is False
    assert cuerpo["duenos"] == ["ana@mercado.example"]
    assert "precio" not in cuerpo and "como_se_paga" not in cuerpo
    crudo = gratis.get("/api/clientes/mi-plan", headers=beto).text
    assert "1800000" not in crudo and "000-111-222" not in crudo

    # No puede pedirla él; sí ve cuando el dueño ya la pidió.
    assert gratis.post("/api/clientes/mi-plan/solicitud", headers=beto).status_code == 403
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    assert gratis.get("/api/clientes/mi-plan", headers=beto).json()["solicitud"]["enviada_el"] == hoy().isoformat()
    # Y la compuerta le contesta lo mismo que al dueño, sin plata.
    r = gratis.post("/api/contratos/vender", headers=beto, json=pedido("NAVE", "NAVE-PUN-01"))
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis" and "$" not in r.text


def test_el_trabajador_nunca_ve_plata(gratis, monkeypatch):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.setenv("COBRO_INSTRUCCIONES_TRANSFERENCIA", DATOS)
    monkeypatch.setenv("PLAN_PRECIO_COP", "1800000")
    monkeypatch.setenv("PLAN_MOSTRAR_TRANSFERENCIA", "siempre")
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    tito = miembro(gratis, "mercadonuevo", "tito@mercado.example", "worker")

    cuerpo = gratis.get("/api/clientes/mi-plan", headers=tito).json()
    assert cuerpo == {"plan": "gratis", "duena": False, "sede_de_ejemplo": "EJEMPLO"}
    assert gratis.post("/api/clientes/mi-plan/solicitud", headers=tito).status_code == 403
    # La compuerta no le abre «Activar el plan»: lo suyo es el 403 de siempre.
    r = gratis.post("/api/contratos/vender", headers=tito, json=pedido("NAVE", "NAVE-PUN-01"))
    assert r.status_code == 403 and "x-plan" not in r.headers
    assert gratis.post("/api/clientes/sede-de-ejemplo/borrar", headers=tito).status_code == 403


def test_sin_sesion_la_compuerta_contesta_el_401_de_siempre(gratis):
    fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    r = gratis.post("/api/contratos/vender", json=pedido("NAVE", "NAVE-PUN-01"))
    assert r.status_code == 401 and "x-plan" not in r.headers
    assert gratis.get("/api/clientes/mi-plan").status_code == 401


# ════════════════════════════════════════════════════════════════════════════
# Bajar de pago a gratis
# ════════════════════════════════════════════════════════════════════════════

def test_bajar_a_gratis_deja_ver_y_correr_lo_que_habia_pero_no_hacer_nuevos(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    plano(gratis, duena)
    hecho = gratis.post("/api/contratos/vender", headers=duena, json=pedido("NAVE", "NAVE-PUN-01")).json()
    lease_id = hecho["contratos"][0]["lease_id"]

    # Sin motivo no baja; con motivo, sí, y queda en el historial.
    assert gratis.put("/api/plataforma/clientes/mercadonuevo/plan", headers=op,
                      json={"plan": "gratis", "motivo": " "}).status_code == 422
    assert gratis.put("/api/plataforma/clientes/mercadonuevo/plan", headers=op,
                      json={"plan": "premium", "motivo": "x"}).status_code == 422
    r = gratis.put("/api/plataforma/clientes/mercadonuevo/plan", headers=op,
                   json={"plan": "gratis", "motivo": "No renovó el plan"})
    assert r.status_code == 200 and r.json() == {"plan": "gratis", "movido": True, "de": "pago"}
    detalle = gratis.get("/api/plataforma/clientes/mercadonuevo/plan", headers=op).json()
    assert detalle["plan"] == "gratis"
    assert [(c["de"], c["a"], c["motivo"], c["actor"]) for c in detalle["historial"]] == [
        ("pago", "gratis", "No renovó el plan", OPERADORA)]

    # Lo que había se sigue viendo, y corriendo.
    comercial = gratis.get("/api/spaces/comercial", headers=duena).json()
    assert comercial["NAVE-PUN-01"]["leaseId"] == lease_id
    assert gratis.get("/api/auth/estado-cuenta", headers=duena).json()["estado"] == "activo"

    # No es sólo lectura: el plano y lo que no es contrato se siguen guardando.
    plano(gratis, duena, codigos=("PUN-01", "PUN-02", "PUN-03"))
    assert gratis.put("/api/layout/rates", headers=duena, json={"default": {"punta": 600_000}, "by_sede": {}}).status_code == 200

    # No se hacen contratos nuevos ni se tocan los que hay.
    r = gratis.post("/api/contratos/vender", headers=duena, json=pedido("NAVE", "NAVE-PUN-02"))
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis"
    sid = next(s["id"] for s in gratis.get("/api/spaces/", headers=duena).json() if s["code"] == "NAVE-PUN-01")
    r = gratis.delete(f"/api/spaces/{sid}/leases/{lease_id}", headers=duena)
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis"
    r = gratis.put(f"/api/spaces/{sid}/nota", headers=duena, json={"nota": "cambio"})
    assert r.status_code == 402 and r.headers["x-plan"] == "gratis"

    # Con la variable del dueño, cancelar sí se puede en gratis.
    monkeypatch.setenv("PLAN_GRATIS_DEJA_CANCELAR", "1")
    assert gratis.delete(f"/api/spaces/{sid}/leases/{lease_id}", headers=duena).status_code == 204
    assert gratis.post("/api/contratos/vender", headers=duena, json=pedido("NAVE", "NAVE-PUN-02")).status_code == 402


def test_la_nota_de_un_espacio_sin_contrato_se_guarda_en_gratis(gratis):
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    plano(gratis, duena)
    r = gratis.post("/api/spaces/find-or-create", headers=duena,
                    json={"code": "NAVE-PUN-01", "name": "Punta", "zone": "punta", "sede": "NAVE", "area_m2": 1.6})
    assert r.status_code == 200, r.text
    r = gratis.put(f"/api/spaces/{r.json()['id']}/nota", headers=duena, json={"nota": "frente a la entrada"})
    assert r.status_code == 200 and r.json()["donde"] == "espacio"


def test_el_cliente_de_la_base_principal_no_baja_a_gratis(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    r = gratis.put("/api/plataforma/clientes/galerias/plan", headers=op, json={"plan": "gratis", "motivo": "prueba"})
    assert r.status_code == 409, r.text
    assert _plan_guardado("galerias") is None
    # Pasarlo a pago no hace nada: ya está completo, y no le crea una fila.
    r = gratis.put("/api/plataforma/clientes/galerias/plan", headers=op, json={"plan": "pago", "motivo": "prueba"})
    assert r.status_code == 200 and r.json()["movido"] is False
    assert _plan_guardado("galerias") is None


# ════════════════════════════════════════════════════════════════════════════
# Transparencia, borrado y clasificación
# ════════════════════════════════════════════════════════════════════════════

def test_lo_que_hace_la_operadora_con_el_plan_sale_en_el_reporte_del_cliente(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    otra = fundar(gratis, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    gratis.get("/api/plataforma/planes", headers=op)
    gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op, json={"referencia_pago": "TRF-9"})
    gratis.put("/api/plataforma/clientes/mercadonuevo/plan", headers=op, json={"plan": "gratis", "motivo": "prueba"})

    def acciones(slug):
        # El registro de RECABRA de ese cliente (lo lee el operador desde el
        # 2026-11-25; el dueño ya no lo ve).
        from conftest import registro_de

        return [l["accion"] for l in registro_de(gratis, op, slug)]

    suyas = acciones("mercadonuevo")
    assert {"planes", "plan_activado", "plan"} <= set(suyas)
    ajenas = acciones("otromercado")
    assert "planes" in ajenas and "plan_activado" not in ajenas and "plan" not in ajenas
    # Sin montos ni referencia del pago en la línea.
    assert "TRF-9" not in gratis.get("/api/clientes/mi-reporte-plataforma", headers=duena).text
    assert "TRF-9" not in gratis.get("/api/plataforma/clientes/mercadonuevo/reporte", headers=op).text


def test_borrar_el_cliente_se_lleva_su_plan_y_quien_funda_de_nuevo_nace_gratis(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    gratis.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op, json={"referencia_pago": "TRF-1"})
    assert gratis.post("/api/plataforma/clientes/mercadonuevo/archivar", headers=op, json={"motivo": "prueba"}).status_code == 200
    r = gratis.post("/api/plataforma/clientes/mercadonuevo/borrar", headers=op, json={"confirmacion": "mercadonuevo"})
    assert r.status_code == 200, r.text

    from app.models.plan import CambioDePlan, PlanDeCliente, SolicitudDeActivacion

    reg = _registro()
    try:
        assert reg.query(PlanDeCliente).filter(PlanDeCliente.slug == "mercadonuevo").count() == 0
        assert reg.query(CambioDePlan).filter(CambioDePlan.cliente_slug == "mercadonuevo").count() == 0
        assert reg.query(SolicitudDeActivacion).filter(SolicitudDeActivacion.cliente_slug == "mercadonuevo").count() == 0
    finally:
        reg.close()

    fundar(gratis, "uid-c", "carla@nuevo.example", "mercadonuevo", "Mercado Nuevo")
    assert _plan_guardado("mercadonuevo") == "gratis"


def test_las_tablas_del_plan_son_del_registro(client):
    """``services/traspaso.py``: sin clasificar, el traspaso se niega a correr;
    mal clasificadas, se vaciarían con el cliente de la base principal."""
    from app.services.traspaso import TABLAS_DEL_CLIENTE, TABLAS_DEL_REGISTRO

    nuevas = {"planes_cliente", "cambios_de_plan", "solicitudes_de_activacion"}
    assert nuevas <= TABLAS_DEL_REGISTRO and not (nuevas & TABLAS_DEL_CLIENTE)


def test_la_persona_que_pidio_la_activacion_entra_en_su_exportacion_y_se_anonimiza(gratis):
    """La solicitud lleva un correo: dato personal. La exportación y la
    supresión de una persona recorren las tablas del registro."""
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    gratis.post("/api/clientes/mi-plan/solicitud", headers=duena)
    from app.services import titulares

    persona = titulares.persona_por_correo("ana@mercado.example")
    cuerpo = titulares.exportar(persona)
    assert "solicitudes_de_activacion" in str(cuerpo)

    # Y la supresión de esa persona no deja su correo en la solicitud.
    resumen = titulares.suprimir(persona, aunque_sea_la_unica_duena=True)
    assert resumen["registro"].get("solicitudes_de_activacion") == 1

    from app.models.plan import SolicitudDeActivacion

    reg = _registro()
    try:
        fila = reg.query(SolicitudDeActivacion).one()
        assert "ana@mercado.example" not in fila.email and "@" not in fila.email.replace("@suprimido", "")
    finally:
        reg.close()
