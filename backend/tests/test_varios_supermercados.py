"""Varios supermercados en una sola instalación (2026-11-23, antes de abrir el
alta al público).

Producción corrió siempre con UN cliente. Con publicidad y plan gratis van a
entrar decenas o cientos, muchos abandonados, y estas pruebas dicen qué pasa
entonces:

· con tres supermercados activos a la vez (además del de siempre) nada se cruza
  —datos, archivos, correos, bitácora, enlaces, exportaciones, derechos— y uno
  con la base caída no afecta a los otros;
· las sesiones y los enlaces del cliente de siempre siguen andando el día que
  entra el segundo, y una credencial que no dice de quién es no abre nada;
· los motores de los clientes se sueltan y las conexiones tienen tope, sin
  romper un pedido en vuelo;
· el arranque no prepara la base de cada cliente: se prepara al primer uso, y
  ningún pedido corre contra una base sin preparar;
· el mantenimiento y la cola de correos recorren a todos sin que uno frene al
  resto y sin dejar un motor abierto por cliente;
· los topes del alta se configuran y dicen qué pasó;
· las cuentas sin uso se ven, y sólo con el interruptor prendido se archivan —
  nunca se borran—, con aviso previo.
"""
import ast
import io
import json
import os
import threading
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace

import pytest

from conftest import CLAVE_ADMIN, esperar_mantenimiento
from app.fechas import hoy as hoy_en_colombia

SLUGS = ("norte", "sur", "oeste")
MARCA = {"galerias": "Alpina", "norte": "Nutresa", "sur": "Colanta", "oeste": "Postobon"}


class _Verificador:
    def __init__(self, mapa):
        self.mapa = mapa

    def verificar(self, id_token):
        return self.mapa.get(id_token)


def _claims(uid, email):
    return SimpleNamespace(uid=uid, email=email, email_verificado=True, proveedor="google.com", nombre=None)


def _usar_verificador(client, mapa):
    from app.services.firebase_tokens import get_verificador

    client.app.dependency_overrides[get_verificador] = lambda: _Verificador(mapa)


def _cab(token):
    return {"Authorization": f"Bearer {token}"}


def _fundar(client, slug, nombre=None, uid=None, **extra):
    uid = uid or f"uid-{slug}"
    return client.post("/api/clientes/alta", json={
        "id_token": uid, "slug": slug, "nombre": nombre or f"Supermercado {slug}", "acepta_politica": True,
    }, **extra)


@pytest.fixture()
def tres(client):
    """Tres supermercados fundados por el alta, cada uno con su dueña, además
    del de siempre. Devuelve ``{slug: cabecera de su dueña}``."""
    _usar_verificador(client, {f"uid-{s}": _claims(f"uid-{s}", f"duenia@{s}.co") for s in SLUGS})
    sesiones = {}
    for slug in SLUGS:
        r = _fundar(client, slug)
        assert r.status_code == 200, r.text
        sesiones[slug] = _cab(r.json()["token"])
    return sesiones


def _sembrar(client, cab, marca):
    """Lo mismo en cada supermercado, con OTRO proveedor: el mismo código de
    espacio, un contrato, un documento y una línea de bitácora."""
    fixtures = [{
        "id": "f1", "code": "PUN-04", "type": "punta_gondola", "cx": 2.0, "cz": 2.0, "rotY": 0,
        "w": 1.2, "d": 0.6, "h": 1.8, "rentable": True, "label": "Punta 4",
    }]
    r = client.put("/api/layout/NAVE", json={"fixtures": fixtures, "base_updated_at": None}, headers=cab)
    assert r.status_code == 200, r.text
    esp = client.post("/api/spaces/find-or-create", headers=cab, json={
        "code": "NAVE-PUN-04", "name": "Punta 4", "zone": "punta", "sede": "NAVE", "area_m2": 1.0,
    }).json()["id"]
    prov = client.post("/api/suppliers/find-or-create", json={"name": marca}, headers=cab).json()["id"]
    hoy = hoy_en_colombia()
    r = client.post(f"/api/spaces/{esp}/leases", headers=cab, json={
        "supplier_id": prov, "marca": f"Marca de {marca}",
        "start_date": (hoy - timedelta(days=1)).isoformat(), "end_date": (hoy + timedelta(days=20)).isoformat(),
        "monthly_rent": 1_800_000,
    })
    assert r.status_code == 201, r.text
    r = client.post(f"/api/spaces/{esp}/files", headers=cab,
                    files={"file": (f"contrato-{marca}.pdf", io.BytesIO(f"%PDF-1.4 {marca}".encode()), "application/pdf")})
    assert r.status_code == 201, r.text
    return {"espacio": esp, "archivo": r.json()["id"], "contrato": None}


# ════════════════════════════════════════════════════════════════════════════
# 1. Con tres activos a la vez, nada se cruza
# ════════════════════════════════════════════════════════════════════════════

def test_con_tres_supermercados_cada_uno_ve_solo_lo_suyo(client, admin, tres):
    """Datos, archivos, bitácora, enlace de montaje, exportación, copia y «mis
    datos»: el mismo código de espacio y los mismos ids en las cuatro bases, y
    en cada una sólo aparece SU proveedor."""
    from app.auth import create_mount_token

    todos = {"galerias": admin, **tres}
    sembrado = {slug: _sembrar(client, cab, MARCA[slug]) for slug, cab in todos.items()}

    for slug, cab in todos.items():
        ajenas = [m for s, m in MARCA.items() if s != slug]

        # Proveedores y lo comercial del plano.
        nombres = [p["name"] for p in client.get("/api/suppliers/", headers=cab).json()]
        assert nombres == [MARCA[slug]], (slug, nombres)
        comercial = client.get("/api/spaces/comercial", params={"sede": "NAVE"}, headers=cab)
        assert comercial.status_code == 200 and MARCA[slug] in comercial.text
        assert not any(m in comercial.text for m in ajenas), slug

        # El archivo: el mismo id existe en las cuatro bases y trae el propio.
        r = client.get(f"/api/files/{sembrado[slug]['archivo']}", headers=cab)
        assert r.status_code == 200 and r.content == f"%PDF-1.4 {MARCA[slug]}".encode(), slug

        # La bitácora: sólo las líneas de este supermercado.
        bitacora = client.get("/api/bitacora/", headers=cab)
        assert bitacora.status_code == 200 and MARCA[slug] in bitacora.text
        assert not any(m in bitacora.text for m in ajenas), slug

        # El enlace público de montaje: mismo código, cada uno su proveedor.
        r = client.get(f"/api/montaje/mi-espacio?token={create_mount_token('NAVE-PUN-04', slug)}")
        assert r.status_code == 200 and r.json()["proveedor"] == MARCA[slug], (slug, r.text)

    for slug, cab in tres.items():
        ajenas = [m for s, m in MARCA.items() if s != slug]
        # La exportación de la dueña y su copia de seguridad.
        export = client.get("/api/clientes/mi-export", headers=cab)
        assert export.status_code == 200 and MARCA[slug] in export.text
        assert not any(m in export.text for m in ajenas), slug
        copia = client.get("/api/clientes/mi-copia", headers=cab)
        assert copia.status_code == 200, copia.text
        with zipfile.ZipFile(io.BytesIO(copia.content)) as z:
            todo = b"".join(z.read(n) for n in z.namelist())
        assert MARCA[slug].encode() in todo
        assert not any(m.encode() in todo for m in ajenas), slug
        # Los derechos de cada persona: lo suyo, y de ningún otro supermercado.
        mios = client.get("/api/auth/mis-datos", headers=cab)
        assert mios.status_code == 200, mios.text
        assert f"duenia@{slug}.co" in mios.text
        assert not any(f"duenia@{s}.co" in mios.text for s in SLUGS if s != slug), slug


def test_el_token_de_uno_no_abre_los_archivos_ni_el_enlace_de_otro(client, admin, tres):
    """Los ataques cruzados, con tres: el id de un archivo de A pedido con el
    token de B trae el de B (o nada), nunca el de A; y el enlace de montaje de A
    presentado como de B no existe."""
    from app.auth import create_guia_token, create_mount_token

    a = _sembrar(client, tres["norte"], "Nutresa")
    # «sur» no sembró nada: el mismo id no existe en su base.
    r = client.get(f"/api/files/{a['archivo']}", headers=tres["sur"])
    assert r.status_code == 404, r.text
    r = client.get(f"/api/montaje/mi-espacio?token={create_mount_token('NAVE-PUN-04', 'sur')}")
    assert r.status_code == 200 and r.json()["proveedor"] == "" and "Nutresa" not in r.text
    # Un enlace de guía de otro supermercado no abre una versión de éste.
    r = client.get("/api/guia", params={"version": 1, "token": create_guia_token(1, "sur")})
    assert r.status_code in (401, 403, 404, 410) and "Nutresa" not in r.text


def test_los_correos_de_un_supermercado_no_caen_en_la_cola_de_otro(client, admin, tres, monkeypatch):
    """La cola de correos vive en la base de cada cliente. Un correo que no
    salió en «norte» se reintenta en «norte»; en los otros no hay nada."""
    import app.main as principal
    from app.clientes import buscar, motor_de, sesion_de
    from app.services import cola_de_correos, mailer

    esperar_mantenimiento()
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: False)
    # Un correo nace de un pedido de ese supermercado (acá, uno cualquiera) y
    # sale —o no— después de la respuesta.
    assert client.get("/api/suppliers/", headers=tres["norte"]).status_code == 200
    assert cola_de_correos._anotar_y_enviar(
        motor_de(buscar("norte")), None, ["compras@nutresa.co"], "Aviso de montaje", "<p>hola</p>") is False

    def pendientes(slug):
        db = sesion_de(buscar(slug))
        try:
            return cola_de_correos.pendientes(db)
        finally:
            db.close()

    assert {s: pendientes(s) for s in ("galerias", *SLUGS)} == {"galerias": 0, "norte": 1, "sur": 0, "oeste": 0}

    # La pasada de la cola mira a quien hizo algún pedido, y deja anotado a
    # quien quedó con algo para la próxima.
    principal._con_correos.clear()
    principal._despachar_correos()
    assert "norte" in principal._con_correos
    assert not {"sur", "oeste"} & principal._con_correos


# ════════════════════════════════════════════════════════════════════════════
# 2. El día que entra el segundo cliente
# ════════════════════════════════════════════════════════════════════════════

def test_lo_que_galerias_tenia_abierto_sigue_andando_cuando_entran_otros(client, admin):
    """La sesión, el token de medios y el enlace de montaje del cliente de
    siempre, emitidos cuando era el único, siguen valiendo —y siguen siendo de
    él— después de fundar tres más."""
    from app.auth import create_mount_token

    sembrado = _sembrar(client, admin, "Alpina")
    enlace = create_mount_token("NAVE-PUN-04", "galerias")
    medios = client.post("/api/auth/token-medios", headers=admin)
    assert medios.status_code == 200, medios.text
    token_de_medios = medios.json()["token"]

    _usar_verificador(client, {f"uid-{s}": _claims(f"uid-{s}", f"duenia@{s}.co") for s in SLUGS})
    for slug in SLUGS:
        r = _fundar(client, slug)
        assert r.status_code == 200, r.text
        _sembrar(client, _cab(r.json()["token"]), MARCA[slug])

    # La misma sesión, sin volver a entrar.
    r = client.get("/api/suppliers/", headers=admin)
    assert r.status_code == 200 and [p["name"] for p in r.json()] == ["Alpina"]
    # El mismo enlace de montaje.
    r = client.get(f"/api/montaje/mi-espacio?token={enlace}")
    assert r.status_code == 200 and r.json()["proveedor"] == "Alpina"
    # Y el archivo por `?token=` con el token de medios de antes.
    r = client.get(f"/api/files/{sembrado['archivo']}", params={"token": token_de_medios})
    assert r.status_code == 200 and r.content == b"%PDF-1.4 Alpina"


def test_con_varios_clientes_una_credencial_sin_cliente_no_abre_ninguna_base(client, admin, tres):
    """`unico()`: una credencial que no dice de qué supermercado es no se le
    atribuye a ninguno. Ni la sesión, ni el enlace de montaje, ni el de guía."""
    from app import clientes
    from app.auth import create_guia_token, create_mount_token, create_token

    assert clientes.unico() is None
    assert clientes.el_de_siempre().slug == "galerias" and clientes.cuantos_activos() == 4
    sin = _cab(create_token("admin", 0, None))
    for ruta in ("/api/spaces/", "/api/suppliers/", "/api/layout/", "/api/bitacora/"):
        assert client.get(ruta, headers=sin).status_code == 401, ruta
    assert client.get(f"/api/montaje/mi-espacio?token={create_mount_token('NAVE-PUN-04', None)}").status_code == 401
    assert client.get("/api/guia", params={"version": 1, "token": create_guia_token(1, None)}).status_code == 401
    # Y sin credencial, o con basura, tampoco.
    assert client.get("/api/spaces/").status_code == 401
    assert client.get("/api/spaces/", headers=_cab("no-soy-un-jwt")).status_code == 401
    # El ingreso de emergencia por clave pide el supermercado; diciéndolo, entra.
    r = client.post("/api/auth/login", json={"password": CLAVE_ADMIN})
    assert r.status_code == 422 and "supermercado" in r.json()["detail"].lower()
    r = client.post("/api/auth/login", json={"password": CLAVE_ADMIN, "cliente": "galerias"})
    assert r.status_code == 200 and r.json()["cliente"] == "galerias"


def test_unico_no_trae_la_lista_de_clientes(client, tres, monkeypatch):
    """Con cientos de clientes, cada pedido anónimo leía la lista entera. Ahora
    son dos preguntas chicas, guardadas en la caché de `buscar`, que cualquier
    cambio en `clientes` vacía."""
    from app import clientes
    from app.clientes import sesion_registro
    from app.models.models import ClienteRow

    def _no(*a, **k):
        raise AssertionError("unico() no puede traer la lista entera")

    monkeypatch.setattr(clientes, "listar", _no)
    assert clientes.unico() is None
    assert client.get("/api/spaces/").status_code == 401

    # Archivados los tres, vuelve a haber «el único», en el pedido siguiente.
    reg = sesion_registro()
    try:
        for fila in reg.query(ClienteRow).filter(ClienteRow.slug.in_(SLUGS)).all():
            fila.activo = False
        reg.commit()
    finally:
        reg.close()
    assert clientes.unico().slug == "galerias"

    # Y con el de siempre archivado y otro activo, no se cae a ese otro.
    reg = sesion_registro()
    try:
        for fila in reg.query(ClienteRow).all():
            fila.activo = fila.slug == "norte"
        reg.commit()
    finally:
        reg.close()
    assert clientes.cuantos_activos() == 1 and clientes.el_de_siempre() is None
    assert clientes.unico() is None


def test_todo_token_que_emite_la_app_dice_de_que_cliente_es():
    """Lo que hace segura la regla de arriba: ningún camino de `app/` emite un
    token de sesión, de montaje o de guía sin pasarle el cliente. Si alguien
    agrega un `create_token(rol, epoca)` suelto, esto lo frena."""
    emisores = {"create_token": 2, "create_mount_token": 1, "create_guia_token": 1}  # posición de `cliente`
    raiz = Path(__file__).resolve().parents[1] / "app"
    faltan = []
    for archivo in raiz.rglob("*.py"):
        for nodo in ast.walk(ast.parse(archivo.read_text(encoding="utf-8"))):
            if not isinstance(nodo, ast.Call):
                continue
            nombre = getattr(nodo.func, "id", None) or getattr(nodo.func, "attr", None)
            if nombre not in emisores:
                continue
            por_nombre = any(k.arg == "cliente" for k in nodo.keywords)
            por_posicion = len(nodo.args) > emisores[nombre]
            if not (por_nombre or por_posicion):
                faltan.append(f"{archivo.relative_to(raiz)}:{nodo.lineno} {nombre}")
    assert not faltan, f"tokens emitidos sin cliente: {faltan}"


# ════════════════════════════════════════════════════════════════════════════
# 3. Uno caído no afecta a los otros
# ════════════════════════════════════════════════════════════════════════════

def _romper(slug):
    from app.clientes import soltar_motor, url_para

    soltar_motor(slug)
    ruta = Path(url_para(f"recabra_{slug}")[len("sqlite:///"):])
    copia = ruta.read_bytes()
    ruta.write_bytes(b"esto no es una base de datos " * 100)
    return ruta, copia


def test_un_supermercado_con_la_base_caida_no_afecta_a_los_otros(client, admin, tres, monkeypatch):
    """«sur» se rompe: sus pedidos reciben 503 con un mensaje claro, los otros
    tres atienden, el mantenimiento los recorre igual; y cuando la base vuelve,
    «sur» vuelve solo, sin reiniciar nada."""
    import app.main as principal
    from app import clientes

    for slug, cab in {"galerias": admin, **tres}.items():
        _sembrar(client, cab, MARCA[slug])
    esperar_mantenimiento()
    ruta, copia = _romper("sur")
    clientes.olvidar_preparacion("sur")  # como después de un reinicio

    r = client.get("/api/suppliers/", headers=tres["sur"])
    assert r.status_code == 503 and "no está disponible" in r.json()["detail"], r.text
    assert "sqlite" not in r.text.lower() and r.headers.get("retry-after")
    assert clientes.esta_degradado("sur")
    for slug, cab in {"galerias": admin, "norte": tres["norte"], "oeste": tres["oeste"]}.items():
        r = client.get("/api/suppliers/", headers=cab)
        assert r.status_code == 200 and [p["name"] for p in r.json()] == [MARCA[slug]], slug

    # El mantenimiento: tres bien, uno con falla, y no se corta en el roto.
    resumen = principal._run_lease_maintenance()
    assert resumen["clientes"] == 3 and resumen["con_falla"] == 1, resumen
    assert client.get("/api/health/ready").json()["clientes_degradados"] == 1

    # Mientras no pase el plazo de reintento, ni se intenta (no se martilla).
    intentos = []
    real = clientes.preparar_esquema
    monkeypatch.setattr(clientes, "preparar_esquema", lambda c: (intentos.append(c.slug), real(c))[1])
    assert client.get("/api/suppliers/", headers=tres["sur"]).status_code == 503
    assert intentos == []

    # La base vuelve, y pasado el plazo el primer pedido la recupera.
    ruta.write_bytes(copia)
    monkeypatch.setenv("DB_REINTENTO_DEGRADADO_S", "0")
    r = client.get("/api/suppliers/", headers=tres["sur"])
    assert r.status_code == 200 and [p["name"] for p in r.json()] == ["Colanta"], r.text
    assert intentos == ["sur"] and not clientes.esta_degradado("sur")
    assert client.get("/api/health/ready").json()["clientes_degradados"] == 0


def test_un_supermercado_suspendido_no_corta_a_los_otros(client, admin, tres):
    from app import plataforma_estado
    from app.clientes import sesion_registro
    from app.models.plataforma import EstadoCliente

    reg = sesion_registro()
    try:
        reg.add(EstadoCliente(slug="norte", estado="suspendido", motivo="impago", cambiado_por="op@x.co",
                              cambiado_en=datetime.now(timezone.utc)))
        reg.commit()
    finally:
        reg.close()
    plataforma_estado.limpiar_cache_estado()
    assert client.get("/api/suppliers/", headers=tres["norte"]).status_code == 402
    for cab in (admin, tres["sur"], tres["oeste"]):
        assert client.get("/api/suppliers/", headers=cab).status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# 4. El arranque no prepara cada base; se prepara al primer uso
# ════════════════════════════════════════════════════════════════════════════

def test_el_arranque_no_prepara_la_base_de_cada_cliente(monkeypatch):
    """Segundo arranque de la misma app con tres clientes fundados: el arranque
    prepara sólo el registro y el de siempre. La base de los demás se prepara
    la primera vez que alguien la pide —acá, con una tabla que le falta—, y el
    pedido sale bien: ninguno corre contra una base sin preparar."""
    from sqlalchemy import create_engine, inspect, text

    from tests.conftest import app_de_prueba

    with app_de_prueba() as client:
        import app.main as principal
        from app import clientes
        from app.auth import create_token
        from fastapi.testclient import TestClient

        for slug in SLUGS:
            clientes.crear_cliente(slug, f"Supermercado {slug}")
        esperar_mantenimiento()
        clientes.olvidar_motores()
        # A «norte» le falta una tabla, como si se hubiera desplegado una nueva.
        motor = create_engine(clientes.url_para("recabra_norte"))
        with motor.begin() as cx:
            cx.execute(text("DROP TABLE correos_pendientes"))
        motor.dispose()

        preparados = []
        real = clientes.preparar_esquema
        monkeypatch.setattr(clientes, "preparar_esquema", lambda c: (preparados.append(c.slug), real(c))[1])
        # El mantenimiento del arranque las recorrería a todas en segundo plano:
        # acá se lo frena para ver qué hace el ARRANQUE y qué el primer pedido.
        monkeypatch.setattr(principal, "_run_lease_maintenance", lambda: {})

        with TestClient(principal.app) as otra:
            assert preparados == ["galerias"], preparados
            assert not clientes.esta_preparado("norte")
            norte = _cab(create_token("admin", 0, "norte"))
            assert otra.get("/api/suppliers/", headers=norte).status_code == 200
            assert preparados == ["galerias", "norte"] and clientes.esta_preparado("norte")
            motor = create_engine(clientes.url_para("recabra_norte"))
            assert "correos_pendientes" in inspect(motor).get_table_names()
            motor.dispose()
            # El segundo pedido ya no prepara nada.
            assert otra.get("/api/suppliers/", headers=norte).status_code == 200
            assert preparados == ["galerias", "norte"]
            assert not clientes.esta_preparado("sur")


def test_dos_pedidos_a_la_vez_preparan_la_base_una_sola_vez(client, tres, monkeypatch):
    from app import clientes

    esperar_mantenimiento()
    clientes.olvidar_preparacion("norte")
    veces = []
    real = clientes.preparar_esquema

    def lenta(c):
        veces.append(c.slug)
        threading.Event().wait(0.2)
        return real(c)

    monkeypatch.setattr(clientes, "preparar_esquema", lenta)
    codigos = []
    hilos = [threading.Thread(target=lambda: codigos.append(
        client.get("/api/suppliers/", headers=tres["norte"]).status_code)) for _ in range(4)]
    for h in hilos:
        h.start()
    for h in hilos:
        h.join()
    assert codigos == [200] * 4 and veces == ["norte"]


# ════════════════════════════════════════════════════════════════════════════
# 5. Motores que se sueltan y conexiones con tope
# ════════════════════════════════════════════════════════════════════════════

def _clientes_de_prueba(n):
    from app import clientes

    return [clientes.crear_cliente(f"cap{i:02d}", f"Capacidad {i:02d}") for i in range(n)]


def test_los_motores_tienen_tope_y_se_suelta_el_menos_usado(client, monkeypatch):
    from sqlalchemy import text

    from app import clientes

    monkeypatch.setenv("DB_MOTORES_MAX", "3")
    esperar_mantenimiento()
    varios = _clientes_de_prueba(6)
    clientes.soltar_todos_los_motores()
    for c in varios:
        db = clientes.sesion_de(c)
        db.execute(text("select 1"))
        db.close()
        assert len(clientes.motores_abiertos()) <= 3
    assert clientes.motores_abiertos() == ["cap03", "cap04", "cap05"]
    # Usar uno lo salva: el que se va es el que hace más que nadie toca.
    clientes.sesion_de(varios[3]).close()
    clientes.sesion_de(varios[0]).close()
    assert clientes.motores_abiertos() == ["cap00", "cap03", "cap05"]
    # El del cliente de siempre no cuenta ni se suelta nunca.
    assert "galerias" not in clientes.motores_abiertos()
    assert client.post("/api/auth/login", json={"password": CLAVE_ADMIN, "cliente": "galerias"}).status_code == 200


def test_un_motor_sin_uso_se_suelta_solo(client, monkeypatch):
    from sqlalchemy import text

    from app import clientes

    esperar_mantenimiento()
    a, b = _clientes_de_prueba(2)
    clientes.soltar_todos_los_motores()
    for c in (a, b):
        db = clientes.sesion_de(c)
        db.execute(text("select 1"))
        db.close()
    assert clientes.conexiones_abiertas() == 2
    monkeypatch.setenv("DB_MOTOR_OCIOSO_S", "300")
    assert clientes.soltar_motores_ociosos() == []
    # «a» lleva diez minutos sin uso; «b» tiene un pedido en vuelo hace diez minutos.
    en_vuelo = clientes.sesion_de(b)
    en_vuelo.execute(text("select 1"))
    for slug in ("cap00", "cap01"):
        clientes._ultimo_uso[slug] -= 600
    assert clientes.soltar_motores_ociosos() == ["cap00"]
    assert clientes.motores_abiertos() == ["cap01"] and clientes.conexiones_abiertas() == 1
    assert en_vuelo.execute(text("select 41 + 1")).scalar() == 42
    en_vuelo.close()
    # Con 0 no se sueltan por ocio.
    monkeypatch.setenv("DB_MOTOR_OCIOSO_S", "0")
    clientes._ultimo_uso["cap01"] -= 6000
    assert clientes.soltar_motores_ociosos() == []


def test_soltar_un_motor_no_rompe_el_pedido_en_vuelo(client):
    """La sesión que un pedido tiene abierta sigue sirviendo después de que su
    motor se soltó, y su conexión se CIERRA al devolverla (no queda guardada en
    un motor que ya nadie mira)."""
    from sqlalchemy import text

    from app import clientes

    esperar_mantenimiento()
    (c,) = _clientes_de_prueba(1)
    clientes.soltar_todos_los_motores()
    db = clientes.sesion_de(c)
    db.execute(text("CREATE TABLE IF NOT EXISTS prueba_en_vuelo (n INTEGER)"))
    db.execute(text("INSERT INTO prueba_en_vuelo VALUES (7)"))
    clientes.soltar_motor(c.slug)
    assert clientes.motores_abiertos() == [] and clientes.conexiones_abiertas() == 1
    assert db.execute(text("SELECT n FROM prueba_en_vuelo")).scalar() == 7
    db.commit()
    db.close()
    assert clientes.conexiones_abiertas() == 0
    otra = clientes.sesion_de(c)
    assert otra.execute(text("SELECT n FROM prueba_en_vuelo")).scalar() == 7
    otra.close()


def test_las_conexiones_tienen_tope_y_al_llenarse_se_espera_y_despues_503(client, monkeypatch):
    from sqlalchemy import text

    from app import clientes

    esperar_mantenimiento()
    varios = _clientes_de_prueba(4)
    clientes.soltar_todos_los_motores()
    monkeypatch.setenv("DB_CONEXIONES_CLIENTES", "2")
    monkeypatch.setenv("DB_ESPERA_CONEXION_S", "1")

    # En fila entran todos: al que hace más que no se usa se le cierran las
    # guardadas (su motor queda) y nunca hay más de dos abiertas.
    for c in varios:
        db = clientes.sesion_de(c)
        db.execute(text("select 1"))
        db.close()
        assert clientes.conexiones_abiertas() <= 2
    assert len(clientes.motores_abiertos()) == 4

    # Dos en la mano: la tercera espera y, como nadie devuelve, contesta 503.
    tomadas = [clientes.sesion_de(c) for c in varios[:2]]
    for db in tomadas:
        db.execute(text("select 1"))
    tercera = clientes.sesion_de(varios[2])
    with pytest.raises(clientes.SinConexiones) as e:
        tercera.execute(text("select 1"))
    assert e.value.status_code == 503 and e.value.headers["Retry-After"]
    tercera.close()

    # Si una se devuelve mientras la otra espera, entra sin error.
    resultado = []

    def la_que_espera():
        db = clientes.sesion_de(varios[3])
        try:
            resultado.append(db.execute(text("select 5")).scalar())
        finally:
            db.close()

    hilo = threading.Thread(target=la_que_espera)
    hilo.start()
    threading.Event().wait(0.2)
    tomadas[0].close()
    hilo.join(timeout=5)
    assert resultado == [5]
    tomadas[1].close()
    assert clientes.conexiones_abiertas() <= 2
    clientes.olvidar_motores()
    assert clientes.conexiones_abiertas() == 0


def test_el_503_por_conexiones_llega_como_503_a_la_pantalla(client, tres, monkeypatch):
    from sqlalchemy import text

    from app import clientes

    esperar_mantenimiento()
    clientes.soltar_todos_los_motores()
    monkeypatch.setenv("DB_CONEXIONES_CLIENTES", "1")
    monkeypatch.setenv("DB_ESPERA_CONEXION_S", "0")
    ocupada = clientes.sesion_de(clientes.buscar("norte"))
    ocupada.execute(text("select 1"))
    r = client.get("/api/suppliers/", headers=tres["sur"])
    assert r.status_code == 503, r.text
    assert "muchos pedidos" in r.json()["detail"] and r.headers.get("retry-after") == "5"
    ocupada.close()
    assert client.get("/api/suppliers/", headers=tres["sur"]).status_code == 200


def test_el_mantenimiento_recorre_a_todos_sin_dejar_un_motor_por_cliente(client, tres):
    """Una vuelta abre la base de cada cliente DE PASO: al terminar quedan
    abiertos los motores que ya lo estaban (hay gente usándolos) y ninguno más."""
    import app.main as principal
    from sqlalchemy import text

    from app import clientes

    esperar_mantenimiento()
    clientes.soltar_todos_los_motores()
    db = clientes.sesion_de(clientes.buscar("sur"))  # «sur» está en uso
    db.execute(text("select 1"))
    db.close()
    resumen = principal._run_lease_maintenance()
    assert resumen["clientes"] == 4 and resumen["con_falla"] == 0
    assert clientes.motores_abiertos() == ["sur"]
    with clientes._lugar:
        assert clientes._vivas() == clientes._vivas("sur")  # ninguna de otro cliente


def test_la_cola_de_correos_no_abre_la_base_de_quien_no_tiene_nada(client, tres, monkeypatch):
    import app.main as principal
    from app import clientes

    esperar_mantenimiento()
    clientes.tocados_recien()
    principal._con_correos.clear()
    abiertos = []
    real = clientes.sesion_de_paso
    monkeypatch.setattr(clientes, "sesion_de_paso", lambda c: (abiertos.append(c.slug), real(c))[1])
    principal._despachar_correos()
    assert abiertos == []
    # Un pedido de «oeste» lo pone en la lista de la próxima pasada, y sólo a él.
    assert client.get("/api/suppliers/", headers=tres["oeste"]).status_code == 200
    principal._despachar_correos()
    assert abiertos == ["oeste"]
    principal._despachar_correos()
    assert abiertos == ["oeste"]


# ════════════════════════════════════════════════════════════════════════════
# 6. Los topes del alta
# ════════════════════════════════════════════════════════════════════════════

def test_el_tope_de_supermercados_por_cuenta_se_configura_y_dice_que_paso(client, monkeypatch):
    _usar_verificador(client, {"uid-a": _claims("uid-a", "ana@x.co")})
    monkeypatch.setenv("ALTAS_POR_USUARIO", "1")
    assert _fundar(client, "primero", uid="uid-a").status_code == 200
    r = _fundar(client, "segundo", uid="uid-a")
    assert r.status_code == 403
    assert r.json()["detail"] == (
        "Con esta cuenta ya creaste 1 supermercado, que es el máximo. Si necesitas otro, avísale a RECABRA."
    )
    monkeypatch.setenv("ALTAS_POR_USUARIO", "2")
    assert _fundar(client, "segundo", uid="uid-a").status_code == 200


def test_el_tope_por_conexion_deja_en_espera_y_avisa_sin_gastar_el_del_dia(client, monkeypatch):
    """Cuatro cuentas nuevas desde la misma conexión: la cuarta queda en lista
    de espera (no se crea su base), a la operadora le llega el aviso y queda en
    la consola. Desde otra conexión se sigue pudiendo fundar."""
    import app.routers.alta as alta
    from app.clientes import buscar, sesion_registro
    from app.models.plataforma import AltaEnEspera

    monkeypatch.setenv("OPERADOR_EMAILS", "op@recabra.co")
    enviados = []
    monkeypatch.setattr(alta, "_avisar_al_operador",
                        lambda _t, asunto, nombre, slug, email, pie: enviados.append((asunto, slug, pie)))
    _usar_verificador(client, {f"uid-{i}": _claims(f"uid-{i}", f"p{i}@x.co") for i in range(6)})
    oficina = {"X-Forwarded-For": "190.24.10.7"}
    for i in range(3):
        assert _fundar(client, f"tienda{i}", uid=f"uid-{i}", headers=oficina).status_code == 200
    enviados.clear()
    r = _fundar(client, "tienda3", uid="uid-3", headers=oficina)
    assert r.status_code == 429
    assert r.json()["detail"].startswith("Desde esta conexión ya se crearon varios supermercados hoy")
    assert buscar("tienda3") is None
    assert len(enviados) == 1 and enviados[0][0] == "RECABRA · alta en espera" and "tope por conexión es 3" in enviados[0][2]
    reg = sesion_registro()
    try:
        assert [(a.slug, a.email) for a in reg.query(AltaEnEspera).all()] == [("tienda3", "p3@x.co")]
    finally:
        reg.close()
    # Otra conexión no está frenada, y el tope se apaga con 0.
    assert _fundar(client, "tienda4", uid="uid-4", headers={"X-Forwarded-For": "181.50.3.9"}).status_code == 200
    monkeypatch.setenv("ALTAS_POR_IP_DIA", "0")
    assert _fundar(client, "tienda5", uid="uid-5", headers=oficina).status_code == 200


# ════════════════════════════════════════════════════════════════════════════
# 7. La consola con muchos clientes y las cuentas sin uso
# ════════════════════════════════════════════════════════════════════════════

def _operadora(client, monkeypatch):
    from app.services.firebase_tokens import get_verificador

    monkeypatch.setenv("OPERADOR_EMAILS", "op@recabra.co")
    actual = client.app.dependency_overrides.get(get_verificador)
    mapa = dict(actual().mapa) if actual else {}
    mapa["uid-op"] = _claims("uid-op", "op@recabra.co")
    _usar_verificador(client, mapa)
    r = client.post("/api/auth/oauth", json={"id_token": "uid-op"})
    assert r.status_code == 200, r.text
    return _cab(r.json()["token"])


def _ultimo_login(email, hace_dias):
    from app.clientes import sesion_registro
    from app.models.identidad import Usuario

    reg = sesion_registro()
    try:
        u = reg.query(Usuario).filter(Usuario.email == email).first()
        u.ultimo_login = datetime.now(timezone.utc) - timedelta(days=hace_dias) if hace_dias is not None else None
        reg.commit()
    finally:
        reg.close()


def _alta_hace(slug, dias):
    from app.clientes import sesion_registro
    from app.models.plataforma import Fundacion

    reg = sesion_registro()
    try:
        f = reg.query(Fundacion).filter(Fundacion.cliente_slug == slug).first()
        f.creado_en = datetime.now(timezone.utc) - timedelta(days=dias)
        reg.commit()
    finally:
        reg.close()


def test_la_consola_dice_el_ultimo_ingreso_y_marca_las_cuentas_sin_uso(client, tres, monkeypatch):
    """`GET /plataforma/clientes`: el alta, el último día que entró alguien y
    si la cuenta está sin uso. Del registro, en consultas que no crecen con la
    cantidad de clientes, y sin abrir la base de nadie."""
    from sqlalchemy import event

    from app import clientes
    from app.database import engine

    for slug in SLUGS:
        _alta_hace(slug, 200)
    _ultimo_login("duenia@norte.co", 2)
    _ultimo_login("duenia@sur.co", 120)
    _ultimo_login("duenia@oeste.co", None)
    cab = _operadora(client, monkeypatch)
    esperar_mantenimiento()
    clientes.soltar_todos_los_motores()

    consultas = []
    escuchar = lambda *a: consultas.append(a[2])  # noqa: E731
    event.listen(engine, "before_cursor_execute", escuchar)
    try:
        r = client.get("/api/plataforma/clientes", headers=cab)
    finally:
        event.remove(engine, "before_cursor_execute", escuchar)
    assert r.status_code == 200, r.text
    filas = {c["slug"]: c for c in r.json()["clientes"]}
    # El día es el de Colombia, como todo «hoy» del sistema: a las 8 p. m. de
    # Colombia (ya «mañana» en UTC) un ingreso de hace 2 días sigue siendo 2.
    hoy = hoy_en_colombia()
    assert filas["norte"]["ultimo_ingreso"] == (hoy - timedelta(days=2)).isoformat()
    assert filas["norte"]["sin_uso"] is False and filas["norte"]["dias_sin_ingreso"] == 2
    assert filas["sur"]["sin_uso"] is True and filas["sur"]["dias_sin_ingreso"] == 120
    assert filas["oeste"]["ultimo_ingreso"] is None and filas["oeste"]["dias_sin_ingreso"] == 200
    assert filas["oeste"]["sin_uso"] is True and filas["oeste"]["archivar_desde"] is None
    assert filas["galerias"]["sin_uso"] is False  # el de la base principal nunca
    # No abrió la base de ningún supermercado, y no hizo una consulta por cliente.
    assert clientes.motores_abiertos() == []
    assert len([c for c in consultas if "usuarios" in c or "fundaciones" in c]) <= 4, consultas


def test_la_salud_de_la_consola_trae_la_capacidad_y_las_altas_en_espera(client, tres, monkeypatch):
    from app.clientes import sesion_registro
    from app.models.plataforma import AltaEnEspera

    reg = sesion_registro()
    try:
        reg.add(AltaEnEspera(email="espera@x.co", nombre="La Esperanza", slug="esperanza"))
        reg.commit()
    finally:
        reg.close()
    cab = _operadora(client, monkeypatch)
    esperar_mantenimiento()
    cuerpo = client.get("/api/plataforma/salud", headers=cab).json()
    assert set(cuerpo["motores"]) == {"abiertos", "tope_motores", "conexiones", "tope_conexiones"}
    assert cuerpo["motores"]["tope_motores"] == 300
    assert [(a["email"], a["slug"]) for a in cuerpo["altas_en_espera"]] == [("espera@x.co", "esperanza")]
    # No es para cualquiera: una dueña no la ve.
    assert client.get("/api/plataforma/salud", headers=tres["norte"]).status_code == 403


def _senales(client, slugs):
    """Lo que el mantenimiento junta de cada base, sin correr la vuelta entera."""
    from app import clientes
    from app.services import cuentas_inactivas

    salida = {}
    for slug in slugs:
        with clientes.sesion_de_paso(clientes.buscar(slug)) as db:
            salida[slug] = cuentas_inactivas.senales_de_la_base(db)
    return salida


def _vaciar_bitacora(slug):
    from app import clientes
    from app.models.models import AuditEntry

    with clientes.sesion_de_paso(clientes.buscar(slug)) as db:
        db.query(AuditEntry).delete()
        db.commit()


def _en_plan_gratis(*slugs):
    """Lo que deja el alta por autoservicio: la fila de plan que dice «gratis».
    La suite funda completos (sin fila), y a ésos esto no los toca nunca."""
    from app.clientes import sesion_registro
    from app.models.plan import PlanDeCliente

    reg = sesion_registro()
    try:
        for slug in slugs:
            reg.merge(PlanDeCliente(slug=slug, plan="gratis", cambiado_en=datetime.now(timezone.utc), cambiado_por="alta"))
        reg.commit()
    finally:
        reg.close()


def _sin_uso(dias_sin_entrar=20, slugs=None):
    for slug in slugs or SLUGS:
        _alta_hace(slug, 200)
        _ultimo_login(f"duenia@{slug}.co", dias_sin_entrar)
        _vaciar_bitacora(slug)


def test_las_cuentas_sin_uso_no_se_tocan_con_el_interruptor_apagado(client, tres, monkeypatch):
    """El valor por defecto: sólo ensaya. Dice qué haría y no manda un correo
    ni borra a nadie. Y la variable de antes ya no prende nada."""
    from app import clientes
    from app.services import cuentas_inactivas, mailer

    monkeypatch.delenv("ELIMINAR_INACTIVAS", raising=False)
    monkeypatch.setenv("ARCHIVAR_INACTIVAS", "1")  # la de cuando esto archivaba
    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to", lambda para, asunto, cuerpo: enviados.append((para, asunto)) or True)
    _en_plan_gratis(*SLUGS)
    _sin_uso()
    plan = cuentas_inactivas.correr(_senales(client, SLUGS))
    assert plan.ensayo and sorted(plan.sin_uso) == sorted(SLUGS) and sorted(plan.avisadas) == sorted(SLUGS)
    assert "ENSAYO (ELIMINAR_INACTIVAS apagado)" in plan.resumen() and "3 recibirían el aviso" in plan.resumen()
    assert enviados == [] and all(clientes.buscar(s) is not None for s in SLUGS)
    # La vuelta de mantenimiento lo deja dicho en su resumen.
    import app.main as principal

    assert principal._run_lease_maintenance()["cuentas_sin_uso"]["ensayo"] is True


def test_los_plazos_son_los_que_decidio_el_duenio(monkeypatch):
    """Aviso el día 15 sin uso, borrado 15 días después (el día 30). Y un
    número tecleado por error no los acorta."""
    from app.services import cuentas_inactivas

    for variable in ("INACTIVIDAD_DIAS", "INACTIVIDAD_AVISO_DIAS"):
        monkeypatch.delenv(variable, raising=False)
    assert (cuentas_inactivas.dias_sin_uso(), cuentas_inactivas.dias_de_aviso()) == (15, 15)
    monkeypatch.setenv("INACTIVIDAD_DIAS", "1")
    monkeypatch.setenv("INACTIVIDAD_AVISO_DIAS", "0")
    assert (cuentas_inactivas.dias_sin_uso(), cuentas_inactivas.dias_de_aviso()) == (15, 15)
    monkeypatch.setenv("INACTIVIDAD_DIAS", "60")
    assert cuentas_inactivas.dias_sin_uso() == 60


def test_prendido_avisa_espera_y_elimina(client, admin, tres, monkeypatch):
    """El ciclo entero: a quién alcanza y a quién no, el correo de aviso, la
    cuenta que vuelve, la que se elimina (su base y su registro), y la
    constancia."""
    from app import clientes
    from app.clientes import nombre_de_base, sesion_registro, url_para
    from app.models.identidad import Membresia
    from app.models.inactividad import AvisoDeInactividad
    from app.models.models import ClienteRow
    from app.models.plan import PlanDeCliente
    from app.models.plataforma import BitacoraPlataforma
    from app.services import cuentas_inactivas, mailer

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setenv("OPERADOR_EMAILS", "op@recabra.co")
    enviados = []
    monkeypatch.setattr(mailer, "send_mail_to", lambda para, asunto, cuerpo: enviados.append((para, asunto, cuerpo)) or True)
    esperar_mantenimiento()

    # «norte» y «sur»: en plan gratis, nadie entra hace 20 días y no tienen
    # nada. «oeste» tampoco entra, pero tiene un contrato: NO se toca.
    _sembrar(client, tres["oeste"], "Postobon")   # antes de pasar a gratis: en gratis no se hacen contratos
    _en_plan_gratis(*SLUGS)
    for slug in SLUGS:
        _alta_hace(slug, 200)
        _ultimo_login(f"duenia@{slug}.co", 20)
    for slug in ("norte", "sur"):
        _vaciar_bitacora(slug)
    hoy = hoy_en_colombia()

    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy)
    assert sorted(plan.avisadas) == ["norte", "sur"] and plan.eliminadas == []
    assert sorted(p for p, _a, _c in enviados) == [["duenia@norte.co"], ["duenia@sur.co"]]
    asunto, cuerpo = next((a, c) for p, a, c in enviados if p == ["duenia@norte.co"])
    assert asunto == "RECABRA · Su cuenta de Supermercado norte lleva 20 días sin uso y se va a eliminar"
    assert "no se puede recuperar" in cuerpo and "basta con entrar" in cuerpo and "Se elimina el" in cuerpo
    enviados.clear()

    # Al día siguiente: no se repite el aviso ni se borra antes de la fecha.
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=1))
    assert plan.avisadas == [] and plan.eliminadas == [] and sorted(plan.en_espera) == ["norte", "sur"]
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=14))
    assert plan.eliminadas == [] and enviados == []

    # La dueña de «sur» entra: el aviso se anula.
    _ultimo_login("duenia@sur.co", 0)
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=14))
    assert plan.volvieron == ["sur"]

    # Llegada la fecha (15 días después del aviso), «norte» se elimina. Nada más.
    base_de_norte = url_para(nombre_de_base("norte"))[len("sqlite:///"):]
    assert os.path.exists(base_de_norte)
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=15))
    assert plan.eliminadas == ["norte"] and plan.errores == [], plan.resumen()
    assert clientes.buscar("norte") is None and clientes.buscar("sur") is not None
    assert clientes.buscar("oeste") is not None and clientes.buscar("galerias") is not None
    assert client.get("/api/suppliers/", headers=tres["norte"]).status_code == 401
    assert not os.path.exists(base_de_norte), "la base de la cuenta eliminada sigue ahí"
    # A la dueña se le dice que se eliminó; a la operadora, cuáles.
    assert [p for p, a, _c in enviados if "fue eliminada por falta de uso" in a] == [["duenia@norte.co"]]
    assert [p for p, a, _c in enviados if "cuentas eliminadas" in a] == [["op@recabra.co"]]
    reg = sesion_registro()
    try:
        linea = reg.query(BitacoraPlataforma).filter(BitacoraPlataforma.accion == "borrado_por_inactividad").one()
        assert linea.email == "sistema:inactividad" and linea.periodo.startswith("norte:")
        # Del registro se fue todo lo que colgaba de su código: quien funde
        # «norte» otra vez no hereda equipo, plan ni aviso.
        assert reg.query(ClienteRow).filter_by(slug="norte").count() == 0
        assert reg.query(Membresia).filter_by(cliente_slug="norte").count() == 0
        assert reg.query(PlanDeCliente).filter_by(slug="norte").count() == 0
        assert reg.query(AvisoDeInactividad).filter_by(cliente_slug="norte").count() == 0
    finally:
        reg.close()
    # Y no se repite: la vuelta siguiente no encuentra nada que hacer con ella.
    enviados.clear()
    plan = cuentas_inactivas.correr(_senales(client, ("sur", "oeste")), hoy + timedelta(days=16))
    assert plan.eliminadas == [] and plan.errores == [] and enviados == []


def test_solo_el_plan_gratis_dicho_por_su_fila(client, tres, monkeypatch):
    """Un cliente SIN fila de plan es «completo» —Galerías, los de antes, los
    que se fundan a mano— y no se avisa ni se elimina jamás, por más que nadie
    entre. Tampoco el que tiene el plan pago puesto a mano."""
    from app.clientes import sesion_registro
    from app.models.plan import PlanDeCliente
    from app.services import cuentas_inactivas, mailer

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: True)
    esperar_mantenimiento()
    _sin_uso(dias_sin_entrar=400)
    _en_plan_gratis("sur")
    reg = sesion_registro()
    try:
        reg.merge(PlanDeCliente(slug="norte", plan="pago", cambiado_en=datetime.now(timezone.utc), cambiado_por="op@recabra.co"))
        reg.commit()
    finally:
        reg.close()
    hoy = hoy_en_colombia()
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy)
    assert plan.sin_uso == ["sur"] and plan.avisadas == ["sur"]      # «oeste» no tiene fila; «norte» es de pago
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=400))
    assert plan.eliminadas == ["sur"]


def test_una_cuenta_que_alguna_vez_tuvo_un_contrato_no_se_elimina(client, tres, monkeypatch):
    """«Sin contratos» es ninguno, ni vivo ni pasado: quien tuvo uno fue cliente
    de pago y su historia no se borra sola. Los de la sede de ejemplo, que
    siembra el alta, no cuentan."""
    from app import clientes
    from app.models.models import SpaceLease
    from app.services import cuentas_inactivas, mailer, sede_de_ejemplo

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: True)
    esperar_mantenimiento()
    # «norte»: un contrato de hace años, ya vencido y cancelado.
    _sembrar(client, tres["norte"], "Postobon")
    _en_plan_gratis(*SLUGS)
    with clientes.sesion_de_paso(clientes.buscar("norte")) as db:
        for c in db.query(SpaceLease).all():
            c.start_date, c.end_date, c.is_active = date(2020, 1, 1), date(2020, 3, 31), False
        db.commit()
    # «sur»: sólo la sede de ejemplo, con sus contratos sembrados.
    with clientes.sesion_de_paso(clientes.buscar("sur")) as db:
        sede_de_ejemplo.sembrar(db)
        db.commit()
        assert db.query(SpaceLease).count() > 0
    _sin_uso()
    senales = _senales(client, SLUGS)
    assert senales["norte"]["contratos"] == 1 and senales["sur"]["contratos"] == 0
    plan = cuentas_inactivas.correr(senales)
    assert sorted(plan.avisadas) == ["oeste", "sur"] and "norte" not in plan.sin_uso
    # Y una señal sin el dato (de una versión vieja del mantenimiento) no autoriza nada.
    plan = cuentas_inactivas.correr({s: {"ultima_actividad": None} for s in SLUGS}, hoy_en_colombia() + timedelta(days=60))
    assert plan.eliminadas == [] and plan.sin_uso == []


def test_quien_paga_o_tiene_la_cuenta_cortada_no_entra_en_esto(client, tres, monkeypatch):
    """Sólo el plan gratis con la cuenta al día: con suscripción lo que pase es
    de la cobranza, y un estado que no es «activo» lo puso alguien."""
    from app import plataforma_estado
    from app.clientes import sesion_registro
    from app.models.cobro import Suscripcion
    from app.models.plataforma import EstadoCliente
    from app.services import cuentas_inactivas, mailer

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: True)
    esperar_mantenimiento()
    _en_plan_gratis(*SLUGS)
    _sin_uso()
    reg = sesion_registro()
    try:
        reg.add(Suscripcion(cliente_slug="norte", modo="manual", valor_cop=1_800_000, creado_por="op@x.co",
                            actualizado_por="op@x.co"))
        reg.add(EstadoCliente(slug="sur", estado="solo_lectura", motivo="a mano", cambiado_por="op@x.co",
                              cambiado_en=datetime.now(timezone.utc)))
        reg.commit()
    finally:
        reg.close()
    plataforma_estado.limpiar_cache_estado()
    plan = cuentas_inactivas.correr(_senales(client, SLUGS))
    assert plan.sin_uso == ["oeste"] and plan.avisadas == ["oeste"]


def test_sin_poder_leer_su_base_o_sin_a_quien_escribirle_no_se_elimina(client, tres, monkeypatch):
    from app.clientes import buscar, sesion_registro
    from app.models.identidad import Membresia
    from app.services import cuentas_inactivas, mailer

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: False)  # el correo está caído
    esperar_mantenimiento()
    _en_plan_gratis(*SLUGS)
    _sin_uso()
    reg = sesion_registro()
    try:
        reg.query(Membresia).filter(Membresia.cliente_slug == "oeste").update({"activo": False})
        reg.commit()
    finally:
        reg.close()
    senales = _senales(client, ("norte", "oeste"))  # la base de «sur» no se pudo leer
    hoy = hoy_en_colombia()
    for dias in (0, 31, 62):
        plan = cuentas_inactivas.correr(senales, hoy + timedelta(days=dias))
        assert plan.eliminadas == [] and plan.avisadas == []
        assert plan.sin_mandar == ["norte"] and plan.sin_destino == ["oeste"] and "sur" not in plan.sin_uso
    assert all(buscar(s) is not None for s in SLUGS)


def test_si_el_borrado_falla_queda_archivada_y_se_reintenta(client, tres, monkeypatch):
    """El `DROP` puede fallar. La cuenta no queda a medias: archivada, con su
    base intacta, y la vuelta siguiente lo intenta de nuevo. Si la operadora la
    reactiva en el medio, no se borra."""
    from app import clientes
    from app.services import baja, cuentas_inactivas, mailer

    monkeypatch.setenv("ELIMINAR_INACTIVAS", "1")
    monkeypatch.setattr(mailer, "send_mail_to", lambda *a, **k: True)
    esperar_mantenimiento()
    _en_plan_gratis("norte", "sur")
    _sin_uso()
    hoy = hoy_en_colombia()
    assert sorted(cuentas_inactivas.correr(_senales(client, SLUGS), hoy).avisadas) == ["norte", "sur"]

    de_verdad = baja.borrar_archivado

    def falla(slug):
        raise baja.NoSeBorra("base", "No se pudo borrar la base del cliente.")

    monkeypatch.setattr(baja, "borrar_archivado", falla)
    plan = cuentas_inactivas.correr(_senales(client, SLUGS), hoy + timedelta(days=15))
    assert sorted(plan.errores) == ["norte", "sur"] and plan.eliminadas == []
    assert clientes.buscar("norte") is None                       # archivada: nadie entra
    assert {c.slug for c in clientes.listar(solo_activos=False)} >= {"norte", "sur"}   # pero siguen ahí

    # La operadora reactiva «sur»: deja de ser de esto.
    cab = _operadora(client, monkeypatch)
    assert client.post("/api/plataforma/clientes/sur/reactivar", headers=cab, json={"motivo": "pidió volver"}).status_code == 200
    monkeypatch.setattr(baja, "borrar_archivado", de_verdad)
    plan = cuentas_inactivas.correr(_senales(client, ("sur", "oeste")), hoy + timedelta(days=16))
    assert plan.eliminadas == ["norte"] and plan.errores == []
    assert clientes.buscar("sur") is not None
    # Y a «sur» no se le vuelve a avisar enseguida.
    plan = cuentas_inactivas.correr(_senales(client, ("sur", "oeste")), hoy + timedelta(days=17))
    assert "sur" not in plan.avisadas and plan.eliminadas == []


def test_las_metricas_de_la_consola_abren_cada_base_de_paso(client, tres, monkeypatch):
    """El cálculo recorre a todos; al terminar no queda un motor por cliente."""
    from app import clientes

    cab = _operadora(client, monkeypatch)
    esperar_mantenimiento()
    clientes.soltar_todos_los_motores()
    r = client.get("/api/plataforma/metricas", headers=cab)
    assert r.status_code == 200 and r.json()["consolidado"]["clientes_total"] == 4
    assert clientes.motores_abiertos() == []
    r = client.get("/api/plataforma/adopcion", headers=cab)
    assert r.status_code == 200 and len(r.json()["clientes"]) == 4


def test_un_calculo_caro_de_metricas_se_sirve_del_cache_y_se_recalcula_aparte(client, tres, monkeypatch):
    """Con cientos de clientes recalcular tarda segundos: un caché vencido se
    sirve igual (con su hora de verdad) y se recalcula en segundo plano. Con un
    cálculo rápido —pocos clientes— nada cambia: se recalcula en el pedido."""
    import time

    from app import plataforma_metricas as pm

    esperar_mantenimiento()
    pm.limpiar_cache_metricas()
    periodo = pm.periodo_actual()
    primera = pm.metricas_del_periodo(periodo)
    assert primera["de_cache"] is False

    def vencer():
        with pm._cache_candado:
            cuerpo, _expira = pm._cache[periodo]
            pm._cache[periodo] = (cuerpo, time.monotonic() - 1)

    # Rápido y vencido: se recalcula ahí mismo, como siempre.
    vencer()
    assert pm.metricas_del_periodo(periodo)["de_cache"] is False

    # Caro y vencido: sale lo guardado y el recálculo corre aparte.
    vencer()
    pm._costo[periodo] = pm.UMBRAL_LENTO_S + 1
    calculos = []
    real = pm._calcular
    monkeypatch.setattr(pm, "_calcular", lambda *a, **k: (calculos.append(a), real(*a, **k))[1])
    segunda = pm.metricas_del_periodo(periodo)
    assert segunda["de_cache"] is True and segunda["generado_en"] == primera["generado_en"] or segunda["de_cache"] is True
    for _ in range(100):
        if calculos and periodo not in pm._refrescando:
            break
        time.sleep(0.05)
    assert len(calculos) == 1 and periodo not in pm._refrescando
    # Lo demasiado viejo no se sirve: se espera el cálculo.
    with pm._cache_candado:
        cuerpo, _expira = pm._cache[periodo]
        pm._cache[periodo] = (cuerpo, time.monotonic() - pm.MAXIMO_VIEJO_S - 10)
    pm._costo[periodo] = pm.UMBRAL_LENTO_S + 1
    assert pm.metricas_del_periodo(periodo)["de_cache"] is False


# ════════════════════════════════════════════════════════════════════════════
# 8. En Postgres: el dialecto compartido, el tope y el arranque de verdad
# ════════════════════════════════════════════════════════════════════════════
#
# Lo de arriba corre en SQLite, donde cada motor sale de `create_engine`. En
# Postgres los motores de cliente comparten dialecto y caché de consultas
# (`clientes._motor_de_postgres`), que es código que SQLite no pisa: se prueba
# contra un Postgres descartable, como las carreras de las partes.
#
#     DATABASE_URL_PG_PRUEBA=postgresql://…/prueba python -m pytest tests/test_varios_supermercados.py

import os  # noqa: E402
import sys  # noqa: E402

PG = os.environ.get("DATABASE_URL_PG_PRUEBA", "")


@pytest.mark.xdist_group("postgres")
@pytest.mark.skipif(not PG.startswith("postgresql"), reason="los motores de Postgres se prueban contra un Postgres descartable")
def test_en_postgres_los_motores_comparten_dialecto_respetan_el_tope_y_no_rompen_lo_que_esta_en_vuelo(monkeypatch):
    for nombre in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
        del sys.modules[nombre]
    monkeypatch.setenv("DATABASE_URL", PG)
    monkeypatch.setenv("JWT_SECRET", "test-secret-de-treinta-y-dos-bytes-o-mas")
    monkeypatch.setenv("DB_CONEXIONES_CLIENTES", "2")
    monkeypatch.setenv("DB_ESPERA_CONEXION_S", "1")
    monkeypatch.setenv("DB_MOTORES_MAX", "3")
    slugs = [f"pgv{i}" for i in range(4)]
    try:
        import app.main  # noqa: F401 — registra todas las tablas
        from sqlalchemy import text

        from app import clientes
        from app.database import Base, engine
        from app.models.models import AppConfig, LayoutSnapshot, Space

        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        for slug in slugs:  # por si una corrida anterior se cortó a la mitad
            try:
                clientes.borrar_base(slug, clientes.nombre_de_base(slug))
            except Exception:
                pass
        varios = [clientes.crear_cliente(slug, f"Postgres {slug}") for slug in slugs]
        clientes.soltar_todos_los_motores()

        # Cada uno en su base, con el MISMO dialecto y una sola caché de consultas.
        bases = []
        for c in varios:
            db = clientes.sesion_de(c)
            db.add(Space(code=f"{c.slug.upper()}-A01", svg_id=f"svg-{c.slug}", name=c.nombre, zone="z", area_m2=1.0))
            db.add(LayoutSnapshot(sede="NAVE", fixtures_json=json.dumps([{"de": c.slug}])))
            db.commit()
            bases.append(db.execute(text("select current_database()")).scalar())
            assert db.execute(text("show statement_timeout")).scalar() == "30s"
            assert db.query(AppConfig).count() > 0  # su configuración por defecto, de la preparación
            db.close()
            assert clientes.conexiones_abiertas() <= 2 and len(clientes.motores_abiertos()) <= 3
        assert bases == [f"recabra_{s}" for s in slugs]
        vivos = [clientes._motores[s] for s in clientes.motores_abiertos()]
        assert len(vivos) == 3 and all(m.dialect is vivos[0].dialect for m in vivos)
        assert vivos[0].dialect.server_version_info[0] >= 13
        consultas = len(clientes._consultas_compiladas)
        for c in varios:  # las mismas consultas, otra vuelta: no se compila nada nuevo
            db = clientes.sesion_de(c)
            assert [s.code for s in db.query(Space).all()] == [f"{c.slug.upper()}-A01"]
            assert json.loads(db.query(LayoutSnapshot).one().fixtures_json) == [{"de": c.slug}]
            db.close()
        assert len(clientes._consultas_compiladas) <= consultas + 3

        # El tope: dos en la mano, la tercera espera y da 503; devuelta una, entra.
        tomadas = [clientes.sesion_de(c) for c in varios[:2]]
        for db in tomadas:
            db.execute(text("select 1"))
        tercera = clientes.sesion_de(varios[2])
        with pytest.raises(clientes.SinConexiones):
            tercera.execute(text("select 1"))
        tercera.close()
        # Soltar el motor de una sesión en vuelo no la rompe, y su conexión se
        # cierra al devolverla.
        clientes.soltar_motor(varios[0].slug)
        assert tomadas[0].execute(text("select current_database()")).scalar() == "recabra_pgv0"
        tomadas[0].close()
        assert clientes.conexiones_abiertas() == 1
        tercera = clientes.sesion_de(varios[2])
        assert tercera.execute(text("select current_database()")).scalar() == "recabra_pgv2"
        tercera.close()
        tomadas[1].close()

        # Un motor sin uso se suelta, y con él sus conexiones en Postgres.
        monkeypatch.setenv("DB_MOTOR_OCIOSO_S", "300")
        for slug in list(clientes._ultimo_uso):
            clientes._ultimo_uso[slug] -= 600
        assert len(clientes.soltar_motores_ociosos()) >= 1
        assert clientes.motores_abiertos() == [] and clientes.conexiones_abiertas() == 0
        with engine.connect() as cx:
            abiertas = cx.execute(text(
                "select count(*) from pg_stat_activity where datname like 'recabra_pgv%'")).scalar()
        assert abiertas == 0
    finally:
        try:
            from app import clientes

            clientes.olvidar_motores()
            for slug in slugs:
                try:
                    clientes.borrar_base(slug, clientes.nombre_de_base(slug))
                except Exception:
                    pass
            from app.database import engine

            engine.dispose()
        except Exception:
            pass
        for nombre in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
            del sys.modules[nombre]
