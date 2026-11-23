"""Mudar al cliente de la base principal a una base propia (`services/mudanza.py`,
auditoría P2-4).

Galerías vive en la base de `DATABASE_URL`, que es también la del registro de
toda la plataforma. La mudanza copia sus tablas de negocio a `recabra_galerias`
y recién entonces apunta su fila a esa base.

Lo que estas pruebas fijan:

* los datos llegan IDÉNTICOS, tabla por tabla, archivos incluidos, y un alta
  nueva después de la mudanza no choca con los `id` copiados;
* nada del registro cambia: las mismas personas, el mismo código, y quien
  estaba adentro sigue adentro con el token que tenía (no se sube la época);
* sigue siendo «el de siempre»: no baja a gratis, no se borra desde la consola,
  la clave de emergencia sigue abriendo el suyo;
* un reinicio NO lo devuelve a la base principal (`registrar_el_de_siempre`);
* el criterio de la auditoría: ninguna fila de `clientes` apunta a la base
  principal;
* todo o nada: una falla a la mitad, o alguien que escribe mientras se copia,
  no cambia nada y no deja una base a medias;
* la base principal queda como estaba (es el respaldo), y los demás clientes
  no se enteran.
"""
import datetime as dt
import io
import os
import sys
from types import SimpleNamespace

import pytest
from sqlalchemy import select, text


class FakeVerificador:
    def __init__(self, mapa: dict):
        self.mapa = mapa

    def verificar(self, id_token):
        return self.mapa.get(id_token)


def _claims(uid, email):
    return SimpleNamespace(uid=uid, email=email, email_verificado=True, proveedor="google.com", nombre=None)


def _fundar(client, uid, email, slug, nombre):
    from app.services.firebase_tokens import get_verificador

    client.app.dependency_overrides[get_verificador] = lambda: FakeVerificador({uid: _claims(uid, email)})
    r = client.post(
        "/api/clientes/alta",
        json={"id_token": uid, "slug": slug, "nombre": nombre, "acepta_politica": True},
    )
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['token']}"}


def _contenido(motor):
    """Tabla → filas ordenadas, de TODAS las tablas de negocio."""
    from app.services.traspaso import _tablas_del_cliente

    fuera = {}
    with motor.connect() as cx:
        for tabla in _tablas_del_cliente():
            fuera[tabla.name] = sorted((tuple(f) for f in cx.execute(select(tabla)).all()), key=repr)
    return fuera


def _motor_de(slug):
    from app import clientes

    return clientes.motor_de(clientes.buscar(slug))


def _fila(slug):
    from app.clientes import sesion_registro
    from app.models.models import ClienteRow

    reg = sesion_registro()
    try:
        f = reg.query(ClienteRow).filter(ClienteRow.slug == slug).first()
        return None if f is None else SimpleNamespace(slug=f.slug, db_name=f.db_name, activo=f.activo, nombre=f.nombre)
    finally:
        reg.close()


def _sembrar(client, cab, marca="Postobon"):
    """Un plano, un espacio, un proveedor, un contrato y un archivo."""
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
    hoy = dt.date.today()
    r = client.post(f"/api/spaces/{esp}/leases", headers=cab, json={
        "supplier_id": prov, "marca": f"Marca de {marca}",
        "start_date": (hoy - dt.timedelta(days=1)).isoformat(), "end_date": (hoy + dt.timedelta(days=60)).isoformat(),
        "monthly_rent": 1_800_000,
    })
    assert r.status_code == 201, r.text
    r = client.post(
        f"/api/spaces/{esp}/files", headers=cab,
        files={"file": ("planometria.pdf", io.BytesIO(b"%PDF-1.4 la planometria de la punta"), "application/pdf")},
    )
    assert r.status_code == 201, r.text
    return esp


@pytest.fixture()
def galerias(client, admin):
    """Galerías, en la base principal, con datos; y otro supermercado al lado."""
    from conftest import esperar_mantenimiento

    espacio = _sembrar(client, admin)
    cab_norte = _fundar(client, "uid-n", "duenia@norte.co", "norte", "Supermercado norte")
    _sembrar(client, cab_norte, "Alpina")
    esperar_mantenimiento()
    return SimpleNamespace(admin=admin, norte=cab_norte, espacio=espacio)


def _mudar(slug="galerias"):
    from app.services.mudanza import mudar_a_base_propia

    return mudar_a_base_propia(slug, espera_s=0)


# ─── El caso ──────────────────────────────────────────────────────────────────

def test_los_datos_llegan_identicos_y_el_registro_no_cambia(client, galerias):
    from app import clientes
    from app.clientes import sesion_registro
    from app.database import engine as motor_principal
    from app.models.identidad import Membresia
    from app.models.models import ClienteRow

    antes = _contenido(motor_principal)
    assert antes["spaces"] and antes["space_leases"] and antes["space_files"] and antes["app_config"]
    miembros_antes = sorted((m.usuario_id, m.rol) for m in sesion_registro().query(Membresia).filter_by(cliente_slug="galerias"))
    norte_antes = _contenido(_motor_de("norte"))
    assert clientes.vive_en_la_base_principal(_fila("galerias"))

    r = _mudar()
    assert r["slug"] == "galerias" and r["base"] == "recabra_galerias"
    assert r["filas"]["spaces"] == len(antes["spaces"]) and r["filas"]["space_files"] == 1

    # La fila apunta a su base propia, activa; y el criterio de la auditoría:
    # ninguna fila de `clientes` apunta a la base principal.
    fila = _fila("galerias")
    assert (fila.db_name, fila.activo, fila.nombre) == ("recabra_galerias", True, "Galerías")
    reg = sesion_registro()
    try:
        assert all(not clientes.vive_en_la_base_principal(f) for f in reg.query(ClienteRow).all())
        assert sorted((m.usuario_id, m.rol) for m in reg.query(Membresia).filter_by(cliente_slug="galerias")) == miembros_antes
    finally:
        reg.close()

    # Idénticos, tabla por tabla, con los archivos; en OTRA base.
    motor_nuevo = _motor_de("galerias")
    assert motor_nuevo is not motor_principal
    assert _contenido(motor_nuevo) == antes
    # La base principal quedó como estaba: es el respaldo.
    assert _contenido(motor_principal) == antes
    # Y al vecino no le pasó nada.
    assert _contenido(_motor_de("norte")) == norte_antes
    assert client.get("/api/suppliers/", headers=galerias.norte).json()[0]["name"] == "Alpina"


def test_quien_estaba_adentro_sigue_adentro_y_trabaja_en_la_base_nueva(client, galerias):
    """El contenido es el mismo, así que la época de las sesiones no se toca:
    el token de antes sigue valiendo, y lo que se escribe después va a la base
    nueva (la principal ya no lo ve)."""
    from app.database import engine as motor_principal

    antes = [s["name"] for s in client.get("/api/suppliers/", headers=galerias.admin).json()]
    _mudar()
    r = client.get("/api/suppliers/", headers=galerias.admin)
    assert r.status_code == 200 and [s["name"] for s in r.json()] == antes
    # Un alta después de la mudanza: no choca con los `id` copiados…
    r = client.post("/api/suppliers/find-or-create", json={"name": "Colombina"}, headers=galerias.admin)
    assert r.status_code == 200, r.text
    nombres = {s["name"] for s in client.get("/api/suppliers/", headers=galerias.admin).json()}
    assert nombres == set(antes) | {"Colombina"}
    # …y no llegó a la base principal, que quedó congelada.
    with motor_principal.connect() as cx:
        assert "Colombina" not in {n for (n,) in cx.execute(text("select name from suppliers"))}
    # El archivo se descarga desde la base nueva.
    archivos = client.get(f"/api/spaces/{galerias.espacio}/files", headers=galerias.admin).json()
    assert [a["filename"] for a in archivos] == ["planometria.pdf"]


def test_sigue_siendo_el_de_siempre(client, galerias, monkeypatch):
    """Mudarlo le cambia la base, no quién es."""
    from app import clientes
    from app.services import baja, plan

    _mudar()
    fila = _fila("galerias")
    assert clientes.es_el_de_siempre(fila) and not clientes.vive_en_la_base_principal(fila)
    assert not clientes.es_el_de_siempre(_fila("norte"))
    assert clientes.el_de_siempre().slug == "galerias"
    # No baja a plan gratis…
    with pytest.raises(plan.Conflicto):
        plan.cambiar_plan("galerias", "gratis", "prueba", "op@recabra.co")
    # …ni se borra desde la consola, ni archivado.
    reg = clientes.sesion_registro()
    try:
        from app.models.models import ClienteRow

        reg.query(ClienteRow).filter_by(slug="galerias").update({"activo": False})
        reg.commit()
    finally:
        reg.close()
    with pytest.raises(baja.NoSeBorra) as e:
        baja.borrar_archivado("galerias")
    assert e.value.codigo == "principal"
    assert os.path.exists(clientes.url_para("recabra_galerias")[len("sqlite:///"):])


def test_un_reinicio_no_lo_devuelve_a_la_base_principal(client, galerias):
    """`registrar_el_de_siempre` seguía a `DATABASE_URL`: sin la excepción, el
    primer arranque después de la mudanza lo habría apuntado otra vez a la base
    principal, a la copia vieja de sus datos."""
    from app import clientes
    from app.migraciones import migrar_todas

    _mudar()
    client.post("/api/suppliers/find-or-create", json={"name": "Colombina"}, headers=galerias.admin)
    por_defecto = clientes.registrar_el_de_siempre()
    assert (por_defecto.slug, por_defecto.db_name) == ("galerias", "recabra_galerias")
    migrar_todas()   # lo que corre el predeploy
    assert _fila("galerias").db_name == "recabra_galerias"
    clientes.olvidar_motores()
    nombres = {s["name"] for s in client.get("/api/suppliers/", headers=galerias.admin).json()}
    assert "Colombina" in nombres


def test_la_segunda_vez_dice_que_ya_esta_y_no_toca_nada(client, galerias):
    from app.services.mudanza import ErrorDeMudanza

    _mudar()
    antes = _contenido(_motor_de("galerias"))
    with pytest.raises(ErrorDeMudanza, match="ya tiene su base propia"):
        _mudar()
    with pytest.raises(ErrorDeMudanza, match="ya tiene su base propia"):
        _mudar("norte")
    with pytest.raises(LookupError):
        _mudar("noexiste")
    assert _contenido(_motor_de("galerias")) == antes and _fila("galerias").activo


def test_una_falla_a_la_mitad_no_cambia_nada(client, galerias, monkeypatch):
    from app import clientes
    from app.database import engine as motor_principal
    from app.services import mudanza, traspaso

    antes = _contenido(motor_principal)
    real = traspaso._copiar

    def falla(origen, destino, tabla):
        if tabla.name == "space_leases":
            raise RuntimeError("se cortó la conexión")
        return real(origen, destino, tabla)

    monkeypatch.setattr(traspaso, "_copiar", falla)
    with pytest.raises(RuntimeError):
        _mudar()
    fila = _fila("galerias")
    assert clientes.vive_en_la_base_principal(fila) and fila.activo
    assert _contenido(motor_principal) == antes
    assert not os.path.exists(clientes.url_para("recabra_galerias")[len("sqlite:///"):]), "quedó una base a medias"
    assert client.get("/api/suppliers/", headers=galerias.admin).status_code == 200
    # Y se puede intentar de nuevo.
    monkeypatch.setattr(traspaso, "_copiar", real)
    assert _mudar()["base"] == "recabra_galerias"
    assert _contenido(_motor_de("galerias")) == antes


def test_si_alguien_escribe_mientras_se_copia_no_se_cambia_nada(client, galerias, monkeypatch):
    """La comprobación cuenta el origen OTRA vez después de copiar."""
    from app import clientes
    from app.database import engine as motor_principal
    from app.services import mudanza, traspaso
    from app.services.mudanza import ErrorDeMudanza

    real = traspaso._copiar

    def copia_y_alguien_escribe(origen, destino, tabla):
        n = real(origen, destino, tabla)
        if tabla.name == "suppliers":
            with motor_principal.begin() as cx:
                cx.execute(text("insert into suppliers (name) values ('Llegó tarde')"))
        return n

    monkeypatch.setattr(traspaso, "_copiar", copia_y_alguien_escribe)
    with pytest.raises(ErrorDeMudanza, match="alguien escribió"):
        _mudar()
    fila = _fila("galerias")
    assert clientes.vive_en_la_base_principal(fila) and fila.activo
    assert not os.path.exists(clientes.url_para("recabra_galerias")[len("sqlite:///"):])


def test_rechazos_antes_de_tocar_nada(client, galerias, monkeypatch):
    from app import clientes
    from app.services import mudanza, traspaso
    from app.services.mudanza import ErrorDeMudanza

    # Una tabla sin clasificar.
    monkeypatch.setattr(traspaso, "TABLAS_DEL_CLIENTE", traspaso.TABLAS_DEL_CLIENTE - {"suppliers"})
    with pytest.raises(ErrorDeMudanza, match="suppliers"):
        _mudar()
    monkeypatch.undo()
    # El código de siempre configurado tiene que ser el suyo.
    monkeypatch.setattr(clientes, "SLUG_POR_DEFECTO", "otro")
    with pytest.raises(ErrorDeMudanza, match="CLIENTE_POR_DEFECTO"):
        _mudar()
    monkeypatch.undo()
    # Sin lugar en el disco no se empieza.
    monkeypatch.setattr(mudanza, "_hay_lugar", lambda: (False, {"ocupado_mb": 900.0, "cuota_mb": 1024, "principal_mb": 400.0}))
    with pytest.raises(ErrorDeMudanza, match="No hay lugar"):
        _mudar()
    monkeypatch.undo()
    # Archivado no se muda.
    reg = clientes.sesion_registro()
    try:
        from app.models.models import ClienteRow

        reg.query(ClienteRow).filter_by(slug="galerias").update({"activo": False})
        reg.commit()
    finally:
        reg.close()
    with pytest.raises(ErrorDeMudanza, match="archivado"):
        _mudar()
    assert clientes.vive_en_la_base_principal(_fila("galerias"))


def test_un_resto_de_un_intento_anterior_no_estorba(client, galerias):
    """Si un intento se cortó (el proceso murió) y dejó la base nueva a medio
    llenar, el siguiente la descarta: ninguna fila de `clientes` la usa y
    lleva la marca de «en curso»."""
    from app import clientes
    from app.database import Base, engine as motor_principal
    from app.services.mudanza import MARCA_EN_CURSO
    from sqlalchemy import create_engine

    ruta = clientes.url_para("recabra_galerias")
    resto = create_engine(ruta)
    Base.metadata.create_all(resto)
    with resto.begin() as cx:
        cx.execute(text("insert into app_config (key, value) values (:k, '1')"), {"k": MARCA_EN_CURSO})
        cx.execute(text("insert into suppliers (name) values ('Basura de antes')"))
    resto.dispose()
    antes = _contenido(motor_principal)
    _mudar()
    assert _contenido(_motor_de("galerias")) == antes


def test_una_base_ya_mudada_que_alguien_desengancho_no_se_borra(client, galerias):
    """El peor error posible: después de mudar se trabaja en la base nueva,
    alguien vuelve a apuntar la fila a la base principal a mano y aprieta
    «Pasar a base propia» otra vez. La base nueva tiene lo trabajado desde la
    mudanza y NO es un resto: no se borra, y la mudanza no corre."""
    from app import clientes
    from app.clientes import sesion_registro
    from app.database import engine as motor_principal
    from app.models.models import ClienteRow
    from app.services.mudanza import ErrorDeMudanza

    _mudar()
    client.post("/api/suppliers/find-or-create", json={"name": "Trabajado después"}, headers=galerias.admin)
    despues = _contenido(_motor_de("galerias"))
    reg = sesion_registro()
    try:
        reg.query(ClienteRow).filter_by(slug="galerias").first().db_name = clientes._db_por_defecto()
        reg.commit()
    finally:
        reg.close()
    clientes.olvidar_motores()
    with pytest.raises(ErrorDeMudanza, match="no es de un intento a medias"):
        _mudar()
    from sqlalchemy import create_engine

    nueva = create_engine(clientes.url_para("recabra_galerias"))
    try:
        assert _contenido(nueva) == despues
    finally:
        nueva.dispose()
    assert _fila("galerias").activo


# ─── La consola ───────────────────────────────────────────────────────────────

def _operadora(client, monkeypatch):
    cab = _fundar(client, "uid-op", "op@plataforma.co", "consola", "Consola")
    monkeypatch.setenv("OPERADOR_EMAILS", "op@plataforma.co")
    monkeypatch.setenv("OPERADOR_SIN_2FA", "1")
    return cab


def test_desde_la_consola_con_el_codigo_escrito(client, galerias, monkeypatch):
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma

    monkeypatch.setenv("MUDANZA_ESPERA_S", "0")
    cab = _operadora(client, monkeypatch)
    # No es para cualquiera.
    assert client.post("/api/plataforma/clientes/galerias/mudar-a-base-propia", headers=galerias.norte,
                       json={"confirmacion": "galerias"}).status_code == 403
    # La lista dice quién vive en la base principal.
    filas = {c["slug"]: c for c in client.get("/api/plataforma/clientes", headers=cab).json()["clientes"]}
    assert filas["galerias"]["en_base_principal"] is True and filas["norte"]["en_base_principal"] is False
    assert filas["galerias"]["base_principal"] is True
    # Sin el código exacto, nada.
    r = client.post("/api/plataforma/clientes/galerias/mudar-a-base-propia", headers=cab, json={"confirmacion": "galeria"})
    assert r.status_code == 422 and _fila("galerias").db_name != "recabra_galerias"
    r = client.post("/api/plataforma/clientes/galerias/mudar-a-base-propia", headers=cab, json={"confirmacion": "galerias"})
    assert r.status_code == 200, r.text
    assert r.json()["base"] == "recabra_galerias" and r.json()["filas"]["suppliers"] == 1
    # Queda en la bitácora de la plataforma, y la lista ya no ofrece mudarlo.
    reg = sesion_registro()
    try:
        assert reg.query(BitacoraPlataforma).filter(BitacoraPlataforma.accion == "mudanza").count() == 1
    finally:
        reg.close()
    filas = {c["slug"]: c for c in client.get("/api/plataforma/clientes", headers=cab).json()["clientes"]}
    assert filas["galerias"]["en_base_principal"] is False
    assert filas["galerias"]["base_principal"] is True       # sigue siendo el de siempre
    # La segunda vez: 409, y a otro cliente también.
    assert client.post("/api/plataforma/clientes/galerias/mudar-a-base-propia", headers=cab,
                       json={"confirmacion": "galerias"}).status_code == 409
    assert client.post("/api/plataforma/clientes/norte/mudar-a-base-propia", headers=cab,
                       json={"confirmacion": "norte"}).status_code == 409
    assert client.get("/api/suppliers/", headers=galerias.admin).status_code == 200


# ─── En Postgres de verdad ────────────────────────────────────────────────────
#
# Lo de arriba corre en SQLite. `CREATE DATABASE`, los contadores de `id`
# (`setval`), el cursor del lado del servidor para los archivos y el `DROP … WITH
# (FORCE)` de un intento fallido son código que SQLite no pisa.
#
#     DATABASE_URL_PG_PRUEBA=postgresql://…/prueba python -m pytest tests/test_mudanza.py

PG = os.environ.get("DATABASE_URL_PG_PRUEBA", "")


@pytest.mark.xdist_group("postgres")
@pytest.mark.skipif(not PG.startswith("postgresql"), reason="la mudanza se prueba contra un Postgres descartable")
def test_en_postgres_la_mudanza_copia_reinicia_los_contadores_y_limpia_si_falla(monkeypatch):
    for nombre in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
        del sys.modules[nombre]
    monkeypatch.setenv("DATABASE_URL", PG)
    monkeypatch.setenv("JWT_SECRET", "test-secret-de-treinta-y-dos-bytes-o-mas")
    monkeypatch.setenv("CUOTA_BASE_MB", "100000")
    try:
        import app.main  # noqa: F401 — registra todas las tablas
        from sqlalchemy.orm import Session

        from app import clientes
        from app.database import Base, engine
        from app.models.models import LayoutSnapshot, Space, SpaceFile, Supplier
        from app.services import mudanza, traspaso

        def base_existe(nombre):
            with engine.connect() as cx:
                return bool(cx.execute(text("select 1 from pg_database where datname = :n"), {"n": nombre}).scalar())

        mudanza._borrar_base_nueva("recabra_galerias")   # por si una corrida anterior se cortó
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        principal = clientes.registrar_el_de_siempre()
        assert principal.slug == "galerias" and clientes.vive_en_la_base_principal(principal)
        clientes.preparar_esquema(principal)
        with Session(engine) as db:
            db.add_all([Supplier(name=f"Proveedor {i}") for i in range(7)])
            db.add(Space(code="NAVE-A01", svg_id="svg-a01", name="A01", zone="z", area_m2=1.0))
            db.add(LayoutSnapshot(sede="NAVE", fixtures_json="[]"))
            db.flush()
            espacio = db.query(Space).one().id
            for i in range(25):   # más que un lote de los que llevan archivos
                db.add(SpaceFile(space_id=espacio, filename=f"foto-{i}.jpg", content_type="image/jpeg",
                                 data=bytes([i]) * 4096, size=4096))
            db.commit()
        antes = _contenido(engine)
        assert len(antes["space_files"]) == 25

        # Una falla a mitad de la copia: no queda la base nueva ni cambia la fila.
        real = traspaso._copiar

        def falla(origen, destino, tabla):
            if tabla.name == "space_files":
                raise RuntimeError("se cortó")
            return real(origen, destino, tabla)

        monkeypatch.setattr(traspaso, "_copiar", falla)
        with pytest.raises(RuntimeError):
            mudanza.mudar_a_base_propia("galerias", espera_s=0)
        monkeypatch.setattr(traspaso, "_copiar", real)
        assert not base_existe("recabra_galerias")
        assert clientes.vive_en_la_base_principal(clientes.buscar("galerias"))

        r = mudanza.mudar_a_base_propia("galerias", espera_s=0)
        assert r["base"] == "recabra_galerias" and r["filas"]["space_files"] == 25 and r["principal_mb"] > 0
        cliente = clientes.buscar("galerias")
        assert cliente.db_name == "recabra_galerias" and cliente.activo
        motor = clientes.motor_de(cliente)
        with motor.connect() as cx:
            assert cx.execute(text("select current_database()")).scalar() == "recabra_galerias"
        assert _contenido(motor) == antes
        assert _contenido(engine) == antes                       # el respaldo, intacto
        # Los contadores quedaron después del último `id` copiado.
        db = clientes.sesion_de(cliente)
        try:
            nuevo = Supplier(name="Después de la mudanza")
            db.add(nuevo)
            db.commit()
            assert nuevo.id == max(f[0] for f in antes["suppliers"]) + 1
        finally:
            db.close()
        # Un reinicio no lo devuelve.
        assert clientes.registrar_el_de_siempre().db_name == "recabra_galerias"
        assert clientes.es_el_de_siempre(clientes.buscar("galerias"))
        with pytest.raises(mudanza.ErrorDeMudanza):
            mudanza.mudar_a_base_propia("galerias", espera_s=0)
    finally:
        try:
            from app import clientes as c
            from app.services import mudanza as m

            c.soltar_todos_los_motores()
            m._borrar_base_nueva("recabra_galerias")
            from app.database import Base as B, engine as e

            B.metadata.drop_all(e)
            e.dispose()
        except Exception:
            pass
        for nombre in [m for m in sys.modules if m == "app" or m.startswith("app.")]:
            del sys.modules[nombre]
