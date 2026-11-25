"""La consola de RECABRA por tareas (2026-11-24): «Hoy», la ficha de un cliente
y los ajustes vigentes. Tres lecturas nuevas, sólo para operadores:

* ``GET /api/plataforma/pendientes`` — activaciones y cobros que piden atención.
* ``GET /api/plataforma/clientes/{slug}/ficha`` — un cliente con todo junto.
* ``GET /api/plataforma/ajustes`` — lo que se cambia en Render, sin secretos.

Y ``/salud`` suma ``clientes_con_correos_pendientes``. Todos los ``import app.*``
van adentro de las funciones (ver ``conftest.py``).
"""
from datetime import timedelta

from plan_ayudas import fundar, hoy, operadora

RUTAS_NUEVAS = ("/api/plataforma/pendientes", "/api/plataforma/ajustes", "/api/plataforma/clientes/mercadonuevo/ficha")


def _con_cuenta_vencida(client, op):
    """Mercado Nuevo, activado con suscripción y una cuenta de cobro vencida."""
    r = client.post("/api/plataforma/clientes/mercadonuevo/plan/activar", headers=op, json={
        "referencia_pago": "TRF-1",
        "suscripcion": {"modo": "manual", "valor_cop": 250_000, "unidad": "supermercado_mes", "cantidad": 1},
    })
    assert r.status_code == 200, r.text
    dia = hoy()
    r = client.post("/api/plataforma/clientes/mercadonuevo/facturas", headers=op, json={
        "periodo": (dia - timedelta(days=40)).isoformat()[:7], "numero": "CC-1", "cufe": None,
        "emitida_el": (dia - timedelta(days=30)).isoformat(), "vence_el": (dia - timedelta(days=12)).isoformat(),
        "subtotal_cop": None, "iva_cop": 0,
    })
    assert r.status_code in (200, 201), r.text


def _acciones(client, cabecera_op, slug):
    """El registro de RECABRA de ``slug``, como lo lee el operador (desde el
    2026-11-25 el reporte del dueño ya no trae los accesos)."""
    from conftest import registro_de

    return [(l["accion"], l["periodo"]) for l in registro_de(client, cabecera_op, slug)]


def test_las_rutas_nuevas_son_solo_de_quien_opera(gratis, monkeypatch, admin):
    operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    for ruta in RUTAS_NUEVAS:
        assert gratis.get(ruta).status_code == 401, ruta
        for cabecera in (duena, admin):
            assert gratis.get(ruta, headers=cabecera).status_code == 403, ruta


def test_hoy_junta_las_activaciones_y_los_cobros_que_piden_atencion(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    otra = fundar(gratis, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    assert gratis.post("/api/clientes/mi-plan/solicitud", headers=otra, json={}).status_code in (200, 201)
    _con_cuenta_vencida(gratis, op)

    r = gratis.get("/api/plataforma/pendientes", headers=op)
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert [s["cliente_slug"] for s in cuerpo["solicitudes"]] == ["otromercado"]
    assert cuerpo["solicitudes"][0]["email"] == "bea@otro.example"
    assert [p["slug"] for p in cuerpo["planes"]] == ["otromercado"]
    assert cuerpo["planes"][0]["plan"] == "gratis"
    vencidos = {c["slug"]: c for c in cuerpo["cobros"]}
    assert set(vencidos) == {"mercadonuevo"}
    assert vencidos["mercadonuevo"]["dias_atraso"] >= 12
    assert vencidos["mercadonuevo"]["proxima_factura"]["numero"] == "CC-1"

    # Una línea «pendientes», que alcanza el reporte de todos.
    for slug in ("mercadonuevo", "otromercado"):
        assert "pendientes" in [a for a, _ in _acciones(gratis, op, slug)]


def test_al_dia_y_sin_pedidos_hoy_no_trae_nada(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    cuerpo = gratis.get("/api/plataforma/pendientes", headers=op).json()
    assert cuerpo["solicitudes"] == [] and cuerpo["planes"] == [] and cuerpo["cobros"] == []


def test_la_ficha_trae_todo_junto_sin_abrir_la_base_ni_nombrar_a_la_gente(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    otra = fundar(gratis, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    _con_cuenta_vencida(gratis, op)
    assert gratis.post("/api/clientes/solicitar-supresion", headers=duena, json={"motivo": "Cerramos."}).status_code == 201

    r = gratis.get("/api/plataforma/clientes/MercadoNuevo/ficha", headers=op)
    assert r.status_code == 200, r.text
    f = r.json()
    assert f["cliente"]["slug"] == "mercadonuevo" and f["cliente"]["estado"] == "activo"
    assert f["cliente"]["alta"] is not None
    assert f["plan"]["plan"] == "pago" and f["plan"]["fila"]["tiene_suscripcion"] is True
    assert [h["a"] for h in f["plan"]["historial"]][:2] == ["pago", "gratis"]
    assert f["cobro"]["proxima_factura"]["numero"] == "CC-1" and f["cobro"]["dias_atraso"] >= 12
    assert f["personas"] == {"duenos": 1, "administradores": 0, "trabajadores": 0, "invitaciones_pendientes": 0}
    assert f["base_responde"] is True and f["correos_sin_salir"] is False
    assert [s["estado"] for s in f["supresiones"]] == ["pendiente"]
    assert "plan_activado" in [l["accion"] for l in f["historia"]["lineas"]]
    # De la gente del supermercado sólo cuántos: el correo de la dueña sale sólo
    # donde la consola ya lo mostraba (quien pidió la supresión).
    sin_supresiones = {k: v for k, v in f.items() if k != "supresiones"}
    import json

    assert "ana@mercado.example" not in json.dumps(sin_supresiones)

    # La línea «ficha» alcanza sólo el reporte de ese cliente.
    assert any(a == "ficha" and p.startswith("mercadonuevo:") for a, p in _acciones(gratis, op, "mercadonuevo"))
    assert "ficha" not in [a for a, _ in _acciones(gratis, op, "otromercado")]


def test_la_ficha_de_un_cliente_que_no_existe_es_404(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    r = gratis.get("/api/plataforma/clientes/no-existe/ficha", headers=op)
    assert r.status_code == 404


def test_los_ajustes_dicen_el_valor_vigente_y_nunca_un_secreto(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    monkeypatch.setenv("PLAN_PRECIO_COP", "250000")
    monkeypatch.setenv("COBRANZA_AUTOMATICA", "1")
    monkeypatch.setenv("ALTAS_POR_DIA", "25")
    monkeypatch.setenv("EMAIL_API_KEY", "clave-secreta-de-prueba-123")
    monkeypatch.setenv("MANTENIMIENTO_TOKEN", "token-secreto-de-prueba-456")
    monkeypatch.setenv("RESPALDO_PASSPHRASE", "frase-secreta-de-prueba-789")
    monkeypatch.setenv("SENTRY_DSN", "https://llave-secreta@sentry.example/1")
    monkeypatch.delenv("ELIMINAR_INACTIVAS", raising=False)

    r = gratis.get("/api/plataforma/ajustes", headers=op)
    assert r.status_code == 200, r.text
    for secreto in ("clave-secreta-de-prueba-123", "token-secreto-de-prueba-456",
                    "frase-secreta-de-prueba-789", "llave-secreta", "JWT_SECRET", "op@plataforma.co"):
        assert secreto not in r.text, secreto
    filas = {a["variable"]: a for a in r.json()["ajustes"]}
    assert filas["PLAN_PRECIO_COP"]["valor"] == "250000"
    assert filas["COBRANZA_AUTOMATICA"]["valor"] == "prendido"
    assert filas["ELIMINAR_INACTIVAS"]["valor"] == "apagado"
    assert filas["ALTAS_POR_DIA"]["valor"] == "25" and filas["ALTAS_POR_DIA"]["por_defecto"] == "10"
    assert filas["GRATIS_MAX_SEDES"]["valor"] == "3"
    for clave in ("EMAIL_API_KEY", "MANTENIMIENTO_TOKEN", "RESPALDO_PASSPHRASE", "SENTRY_DSN"):
        assert filas[clave]["secreto"] is True and filas[clave]["valor"] == "configurada"
    assert r.json()["donde"].startswith("Render")


def test_salud_dice_quien_tiene_correos_sin_salir(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    import app.main as principal

    principal._anotar_cola("mercadonuevo", 2)
    try:
        r = gratis.get("/api/plataforma/salud", headers=op)
        assert r.status_code == 200
        assert r.json()["clientes_con_correos_pendientes"] == ["mercadonuevo"]
    finally:
        principal._anotar_cola("mercadonuevo", 0)
