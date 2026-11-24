"""La sede de ejemplo de un supermercado que nace en plan gratis (2026-11-23).

Reglas del dueño: claramente rotulada, con muebles, proveedores y marcas «de
ejemplo» y contratos en distintos estados; **no manda un solo correo**; **no
cuenta** en las métricas de la plataforma; **se borra con un botón**, de
verdad; sus contratos **no se editan en plan gratis**; las fechas son relativas
al día de la siembra (el de Colombia).

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
from datetime import timedelta

import pytest

from plan_ayudas import fundar, hoy, operadora, pedido, plano


def _db(slug):
    from app.clientes import buscar, sesion_de

    return sesion_de(buscar(slug))


@pytest.fixture()
def duena(gratis):
    return fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")


# ════════════════════════════════════════════════════════════════════════════
# Lo que trae
# ════════════════════════════════════════════════════════════════════════════

def test_trae_un_plano_rotulado_y_proveedores_que_dicen_ejemplo(gratis, duena):
    sedes = gratis.get("/api/layout/settings", headers=duena).json()["sedes"]
    assert sedes == ["EJEMPLO"]
    muebles = gratis.get("/api/layout/EJEMPLO", headers=duena).json()["fixtures"]
    assert len(muebles) >= 12
    assert {m["sede"] for m in muebles} == {"EJEMPLO"}
    # El plano no guarda nada comercial (regla dura: una sola verdad).
    assert not any(k in m for m in muebles for k in ("supplierName", "status", "negotiatedValue"))

    proveedores = [p["name"] for p in gratis.get("/api/suppliers/", headers=duena).json()]
    assert len(proveedores) == 6 and all(p.endswith("(ejemplo)") for p in proveedores)
    # Sin correo ni teléfono: no hay a quién escribirle.
    db = _db("mercadonuevo")
    try:
        from app.models.models import Supplier

        assert all(not s.email and not s.phone for s in db.query(Supplier).all())
    finally:
        db.close()
    # Sus tarifas son sólo de esa sede: las generales quedan para el supermercado.
    tarifas = gratis.get("/api/layout/rates", headers=duena).json()
    assert tarifas["default"] == {} and tarifas["by_sede"]["EJEMPLO"]["punta"] == 600_000


def test_tiene_contratos_en_todos_los_estados_con_fechas_relativas_a_hoy(gratis, duena):
    from app.models.models import MountConfirmation, Space, SpaceLease
    from app.models.participaciones import Participacion
    from app.models.vender import ReservaDeEspacio

    dia = hoy()
    db = _db("mercadonuevo")
    try:
        leases = db.query(SpaceLease).join(Space).filter(Space.sede == "EJEMPLO").all()
        assert all(l.notes and "ejemplo" in l.notes.lower() for l in leases)
        vigentes = [l for l in leases if l.start_date <= dia <= l.end_date]
        por_vencer = [l for l in vigentes if (l.end_date - dia).days <= 30]
        vencidos = [l for l in leases if l.end_date < dia]
        futuros = [l for l in leases if l.start_date > dia]
        assert len(vigentes) >= 6 and len(por_vencer) == 2 and len(vencidos) == 1 and len(futuros) == 1
        # Por participación: contratos de un porcentaje y una reserva provisional.
        terminos = db.query(Participacion).all()
        assert sorted(t.estado for t in terminos) == ["contrato"] * 4 + ["reserva"]
        # Una reserva de una punta entera, viva y con su caducidad adelante.
        reserva = db.query(ReservaDeEspacio).one()
        assert reserva.estado == "viva" and dia <= reserva.caduca <= reserva.hasta
        # Montajes: montados con foto y uno que no se pudo, con su motivo.
        montajes = db.query(MountConfirmation).filter(MountConfirmation.sede == "EJEMPLO").all()
        assert sorted(m.estado for m in montajes) == ["montado", "montado", "no_montado"]
        assert all(m.file_id for m in montajes if m.estado == "montado")
        assert next(m for m in montajes if m.estado == "no_montado").motivo == "sin_material"
    finally:
        db.close()


def test_las_pantallas_la_leen_por_sus_rutas_de_siempre(gratis, duena):
    """Contratos, Indicadores, Montajes y Pendientes leen el ejemplo con las
    mismas rutas que cualquier sede."""
    comercial = gratis.get("/api/spaces/comercial", headers=duena).json()
    assert comercial["EJEMPLO-PUN-01"]["status"] == "occupied"
    assert comercial["EJEMPLO-PUN-01"]["supplierName"] == "Galletas (ejemplo)"
    assert comercial.get("EJEMPLO-PUN-05", {}).get("status") in (None, "free")  # vencido: libre
    assert gratis.get("/api/reservas", headers=duena, params={"sede": "EJEMPLO"}).status_code == 200
    assert len(gratis.get("/api/reservas", headers=duena, params={"sede": "EJEMPLO"}).json()) >= 1
    montajes = gratis.get("/api/mounts/", headers=duena, params={"sede": "EJEMPLO"})
    assert montajes.status_code == 200 and len(montajes.json()) == 3
    pendientes = gratis.get("/api/montajes/pendientes", headers=duena, params={"sede": "EJEMPLO"})
    assert pendientes.status_code == 200 and len(pendientes.json()) >= 1
    assert gratis.get("/api/participaciones/resumen", headers=duena, params={"sede": "EJEMPLO"}).status_code == 200
    assert gratis.get("/api/spaces/historial", headers=duena, params={"sede": "EJEMPLO"}).status_code == 200
    assert gratis.get("/api/dashboard/serie", headers=duena, params={"sede": "EJEMPLO"}).status_code == 200
    foto = next(m for m in montajes.json() if m["estado"] == "montado")
    assert foto["file_id"]


def test_la_imagen_de_ejemplo_es_un_png_de_verdad_y_chico(client):
    from app.services.sede_de_ejemplo import imagen_de_ejemplo

    datos = imagen_de_ejemplo()
    assert datos[:8] == b"\x89PNG\r\n\x1a\n" and len(datos) < 20_000


def test_no_se_siembra_dos_veces_ni_encima_de_una_sede_que_ya_existe(gratis, admin, duena):
    from app.services import sede_de_ejemplo

    db = _db("mercadonuevo")
    try:
        assert sede_de_ejemplo.sembrar(db) == {"sembrada": False, "motivo": "ya_tiene"}
    finally:
        db.close()
    # Galerías tiene una sede propia que se llama EJEMPLO: no se le pisa.
    plano(gratis, admin, sede="EJEMPLO", codigos=("PUN-01",))
    db = _db("galerias")
    try:
        assert sede_de_ejemplo.sembrar(db) == {"sembrada": False, "motivo": "sede_ocupada"}
        assert sede_de_ejemplo.nombre(db) is None
    finally:
        db.close()


def test_si_la_siembra_falla_el_alta_no_falla(gratis, monkeypatch):
    from app.services import sede_de_ejemplo

    def rota(db, dia=None):
        raise RuntimeError("boom")

    monkeypatch.setattr(sede_de_ejemplo, "sembrar", rota)
    cabecera = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    cuerpo = gratis.get("/api/clientes/mi-plan", headers=cabecera).json()
    assert cuerpo["plan"] == "gratis" and cuerpo["sede_de_ejemplo"] is None
    assert gratis.get("/api/layout/settings", headers=cabecera).json()["sedes"] == []


def test_con_la_variable_apagada_nace_sin_sede_de_ejemplo(gratis, monkeypatch):
    monkeypatch.setenv("SEDE_DE_EJEMPLO", "0")
    cabecera = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    cuerpo = gratis.get("/api/clientes/mi-plan", headers=cabecera).json()
    assert cuerpo["plan"] == "gratis" and cuerpo["sede_de_ejemplo"] is None


# ════════════════════════════════════════════════════════════════════════════
# No manda un solo correo
# ════════════════════════════════════════════════════════════════════════════

def test_no_manda_un_solo_correo(gratis, duena, monkeypatch):
    from app.models.models import NotificationLog, Supplier
    from app.routers import bulk_leases, spaces
    from app.services import mailer, reminders
    from app.services.contacts import recipients_for

    enviados = []
    falso = lambda a, asunto, html: enviados.append((list(a), asunto)) or True  # noqa: E731
    for modulo in (mailer, bulk_leases, spaces):
        monkeypatch.setattr(modulo, "send_mail_to_bg", falso, raising=False)
    monkeypatch.setattr(mailer, "send_mail_to", falso)
    monkeypatch.setattr(reminders, "send_mail_to", falso)
    monkeypatch.setattr(bulk_leases, "correo_configurado", lambda: True)
    monkeypatch.setattr(spaces, "correo_configurado", lambda: True)

    # El supermercado cargó sus contactos, también para la sede de ejemplo.
    r = gratis.put("/api/notifications/contacts", headers=duena, json={
        "gerente": ["gerente@mercado.example"],
        "by_sede": {"EJEMPLO": {"admin": ["sede@mercado.example"], "mercaderista": ["monta@mercado.example"]}},
    })
    assert r.status_code == 200, r.text
    db = _db("mercadonuevo")
    try:
        assert recipients_for(db, "EJEMPLO") == {"comercial": [], "montaje": []}
        assert recipients_for(db, "ejemplo ") == {"comercial": [], "montaje": []}
        assert recipients_for(db, "OTRA")["comercial"] == ["gerente@mercado.example"]
        # Los avisos de vencimiento: hay dos contratos por vencer, y no sale nada.
        assert reminders.check_expiring_leases(db) == 0
        assert db.query(NotificationLog).count() == 0
        # Aunque alguien le cargue un correo a un proveedor de ejemplo.
        db.query(Supplier).update({Supplier.email: "ventas@proveedor.example"})
        db.commit()
    finally:
        db.close()
    assert enviados == []

    # Con el plan activo se puede vender en la sede de ejemplo: tampoco escribe.
    from app.services import plan as plan_srv

    plan_srv.activar_plan("mercadonuevo", origen="operadora", referencia_pago="TRF-1", actor="op@x.example")
    enviados.clear()
    lo = pedido("EJEMPLO", "EJEMPLO-PUN-07", proveedor="Galletas (ejemplo)")
    r = gratis.post("/api/contratos/vender", headers=duena, json=lo)
    assert r.status_code == 200, r.text
    assert r.json()["avisos"]["comercial"] == [] and r.json()["avisos"]["proveedor"] == []
    # Y la pantalla sabe por qué: no es que falten contactos ni que el
    # proveedor no tenga correo (los dos están cargados), es la sede de ejemplo.
    assert r.json()["avisos"]["sede_de_ejemplo"] is True
    lease_id = r.json()["contratos"][0]["lease_id"]
    # Editarlo, tampoco.
    editado = {**pedido("EJEMPLO", "EJEMPLO-PUN-07", proveedor="Galletas (ejemplo)", valor=2_100_000),
               "edita": {"lease_id": lease_id, "esperado": {
                   "valor": 1_800_000, "desde": lo["desde"], "hasta": lo["hasta"],
                   "proveedor": "Galletas (ejemplo)", "marca": "Marca Uno",
                   "cobro": {"modo": "fijo", "porcentaje": None, "corte": None}, "puntos_basicos": None}}}
    r = gratis.post("/api/contratos/vender", headers=duena, json=editado)
    assert r.status_code == 200, r.text
    assert r.json()["avisos"]["sede_de_ejemplo"] is True
    # Y un contrato en una sede PROPIA sí avisa: la regla es del ejemplo.
    plano(gratis, duena)
    r = gratis.post("/api/contratos/vender", headers=duena, json=pedido("NAVE", "NAVE-PUN-01"))
    assert r.status_code == 200 and r.json()["avisos"]["comercial"] == ["gerente@mercado.example"]
    assert r.json()["avisos"]["sede_de_ejemplo"] is False
    assert [a for a, _asunto in enviados] == [["gerente@mercado.example"]]


# ════════════════════════════════════════════════════════════════════════════
# No cuenta en la plataforma
# ════════════════════════════════════════════════════════════════════════════

def test_no_cuenta_en_las_metricas_ni_en_el_detalle_de_la_plataforma(gratis, duena, monkeypatch):
    op = operadora(gratis, monkeypatch)
    r = gratis.get("/api/plataforma/metricas", headers=op)
    assert r.status_code == 200, r.text
    fila = next(c for c in r.json()["clientes"] if c["slug"] == "mercadonuevo")["metricas"]
    assert fila["sedes_con_plano"] == 0 and fila["espacios_comercializables"] == 0
    assert fila["ingreso_contratado_mes"] == 0 and fila["top_proveedores"] == []
    assert fila["tarifa_configurada"] is False
    detalle = gratis.get("/api/plataforma/clientes/mercadonuevo/detalle", headers=op)
    assert detalle.status_code == 200, detalle.text
    assert "EJEMPLO" not in detalle.text and "(ejemplo)" not in detalle.text
    adopcion = gratis.get("/api/plataforma/adopcion", headers=op)
    assert adopcion.status_code == 200
    suya = next(c for c in adopcion.json()["clientes"] if c["slug"] == "mercadonuevo")
    assert suya["con_contratos_activos"] is False

    # Su primera sede propia sí cuenta, y sólo ella.
    plano(gratis, duena)
    from app.plataforma_metricas import limpiar_cache_metricas

    limpiar_cache_metricas()
    fila = next(c for c in gratis.get("/api/plataforma/metricas", headers=op).json()["clientes"]
                if c["slug"] == "mercadonuevo")["metricas"]
    assert fila["sedes_con_plano"] == 1 and fila["espacios_comercializables"] == 2


# ════════════════════════════════════════════════════════════════════════════
# En plan gratis no se edita; se borra con un botón
# ════════════════════════════════════════════════════════════════════════════

def test_sus_contratos_no_se_tocan_en_plan_gratis(gratis, duena):
    from app.models.models import Space, SpaceLease
    from app.models.participaciones import Participacion
    from app.models.vender import ReservaDeEspacio

    db = _db("mercadonuevo")
    try:
        lease = db.query(SpaceLease).join(Space).filter(Space.code == "EJEMPLO-PUN-01").one()
        lease_id, space_id = lease.id, lease.space_id
        reserva_id = db.query(ReservaDeEspacio.id).scalar()
        provisional = db.query(Participacion.id).filter(Participacion.estado == "reserva").scalar()
    finally:
        db.close()
    intentos = [
        ("delete", f"/api/spaces/{space_id}/leases/{lease_id}", None),
        ("post", "/api/contratos/vender", pedido("EJEMPLO", "EJEMPLO-PUN-07")),
        ("post", f"/api/reservas/{reserva_id}/confirmar", {}),
        ("delete", f"/api/reservas/{reserva_id}", None),
        ("post", f"/api/participaciones/{provisional}/confirmar", {}),
        ("post", f"/api/participaciones/{provisional}/cancelar", {}),
        ("put", f"/api/spaces/{space_id}/nota", {"nota": "otra"}),
    ]
    for metodo, ruta, cuerpo in intentos:
        r = gratis.request(metodo.upper(), ruta, headers=duena, json=cuerpo)
        assert r.status_code == 402 and r.headers.get("x-plan") == "gratis", (metodo, ruta, r.status_code, r.text)
    # El plano de la sede de ejemplo sí se puede tocar: es gratis.
    muebles = gratis.get("/api/layout/EJEMPLO", headers=duena).json()
    r = gratis.put("/api/layout/EJEMPLO", headers=duena,
                   json={"fixtures": muebles["fixtures"], "base_updated_at": muebles["updated_at"]})
    assert r.status_code == 200, r.text
    # Y no se renombra: dejaría de reconocerse como ejemplo.
    r = gratis.post("/api/layout/EJEMPLO/renombrar", headers=duena, json={"nuevo": "CENTRO", "base_updated_at": None})
    assert r.status_code == 409 and "ejemplo" in r.json()["detail"].lower()


def _cuentas(slug) -> dict:
    """Cuántas filas tiene cada tabla de negocio de ese supermercado."""
    from sqlalchemy import func, select

    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE

    db = _db(slug)
    try:
        return {t: db.execute(select(func.count()).select_from(Base.metadata.tables[t])).scalar()
                for t in sorted(TABLAS_DEL_CLIENTE)}
    finally:
        db.close()


def test_se_borra_con_un_boton_y_no_queda_nada(gratis, monkeypatch):
    """Antes y después: todas las tablas de negocio vuelven a como estaban
    antes de la siembra (salvo la bitácora, que no se reescribe)."""
    monkeypatch.setenv("SEDE_DE_EJEMPLO", "0")
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    antes = _cuentas("mercadonuevo")
    config_antes = gratis.get("/api/layout/rates", headers=duena).json()

    from app.services import sede_de_ejemplo

    db = _db("mercadonuevo")
    try:
        assert sede_de_ejemplo.sembrar(db)["sembrada"] is True
        db.commit()
    finally:
        db.close()
    sembrado = _cuentas("mercadonuevo")
    assert sembrado["space_leases"] >= 10 and sembrado["space_files"] == 2 and sembrado["lease_files"] == 4

    r = gratis.post("/api/clientes/sede-de-ejemplo/borrar", headers=duena)
    assert r.status_code == 200, r.text
    assert r.json()["borrada"] is True and r.json()["contratos"] == sembrado["space_leases"]
    despues = _cuentas("mercadonuevo")
    # `app_config` queda con las claves de sedes y tarifas (vacías) que la
    # siembra creó; la bitácora suma la línea del borrado.
    ignorar = {"audit_log", "app_config"}
    assert {k: v for k, v in despues.items() if k not in ignorar} == {k: v for k, v in antes.items() if k not in ignorar}
    assert despues["audit_log"] == antes["audit_log"] + 1

    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["sede_de_ejemplo"] is None
    assert gratis.get("/api/layout/settings", headers=duena).json()["sedes"] == []
    assert gratis.get("/api/layout/rates", headers=duena).json()["by_sede"] == config_antes["by_sede"] == {}
    assert gratis.get("/api/suppliers/", headers=duena).json() == []
    assert gratis.get("/api/layout/papelera", headers=duena).json()["sedes"] == []
    lineas = gratis.get("/api/bitacora/", headers=duena, params={"limite": 20}).json()
    assert [l["accion"] for l in lineas][0] == "ejemplo.baja"
    # Ya no hay qué borrar.
    assert gratis.post("/api/clientes/sede-de-ejemplo/borrar", headers=duena).status_code == 404


def test_otra_pestania_con_la_copia_vieja_no_la_resucita(gratis, duena):
    """El navegador sube solo las sedes que tiene guardadas y el servidor «no
    conoce»: con la sede de ejemplo ya borrada, esa subida se rechaza como
    cualquier sede eliminada desde otro equipo. Una sede propia con el mismo
    nombre, dibujada a mano, sí entra."""
    copia = gratis.get("/api/layout/EJEMPLO", headers=duena).json()["fixtures"]
    assert gratis.post("/api/clientes/sede-de-ejemplo/borrar", headers=duena).status_code == 200
    r = gratis.put("/api/layout/EJEMPLO", headers=duena, json={"fixtures": copia, "base_updated_at": None})
    assert r.status_code == 409 and r.json()["detail"]["code"] == "layout_deleted"
    assert gratis.get("/api/layout/", headers=duena).json() == []
    plano(gratis, duena, sede="EJEMPLO", codigos=("PUN-01",))
    assert [l["sede"] for l in gratis.get("/api/layout/", headers=duena).json()] == ["EJEMPLO"]
    assert gratis.get("/api/clientes/mi-plan", headers=duena).json()["sede_de_ejemplo"] is None


def test_borrarla_no_toca_lo_propio(gratis, duena):
    """Con el plan activo, el supermercado ya tiene su sede y sus contratos, y
    usó un proveedor de ejemplo en un contrato propio: borrar el ejemplo no se
    lleva nada de eso."""
    from app.services import plan as plan_srv

    plan_srv.activar_plan("mercadonuevo", origen="operadora", referencia_pago="TRF-1", actor="op@x.example")
    plano(gratis, duena)
    assert gratis.post("/api/contratos/vender", headers=duena,
                       json=pedido("NAVE", "NAVE-PUN-01", proveedor="Proveedor Propio")).status_code == 200
    assert gratis.post("/api/contratos/vender", headers=duena,
                       json=pedido("NAVE", "NAVE-PUN-02", proveedor="Galletas (ejemplo)")).status_code == 200
    assert gratis.put("/api/layout/rates", headers=duena,
                      json={"default": {"punta": 700_000}, "by_sede": {"NAVE": {"punta": 750_000},
                                                                      "EJEMPLO": {"punta": 600_000}}}).status_code == 200

    # Por el camino de «Borrar sede» de siempre también se borra de verdad.
    assert gratis.delete("/api/layout/EJEMPLO", headers=duena).status_code == 204
    assert gratis.get("/api/layout/papelera", headers=duena).json()["sedes"] == []

    comercial = gratis.get("/api/spaces/comercial", headers=duena).json()
    assert set(comercial) == {"NAVE-PUN-01", "NAVE-PUN-02"}
    assert sorted(p["name"] for p in gratis.get("/api/suppliers/", headers=duena).json()) == [
        "Galletas (ejemplo)", "Proveedor Propio"]
    tarifas = gratis.get("/api/layout/rates", headers=duena).json()
    assert tarifas["default"] == {"punta": 700_000} and tarifas["by_sede"] == {"NAVE": {"punta": 750_000}}
    assert "EJEMPLO" not in gratis.get("/api/layout/settings", headers=duena).json()["sedes"]
    assert [l["sede"] for l in gratis.get("/api/layout/", headers=duena).json()] == ["NAVE"]
    cuentas = _cuentas("mercadonuevo")
    assert cuentas["space_leases"] == 2 and cuentas["mount_confirmations"] == 0 and cuentas["participaciones"] == 0


def test_galerias_no_tiene_sede_de_ejemplo_ni_boton_que_borre_nada(gratis, admin):
    """Una sede propia que se llame EJEMPLO es una sede como cualquiera: manda
    sus correos, se renombra y, borrada, va a la papelera."""
    from app.services.contacts import recipients_for

    plano(gratis, admin, sede="EJEMPLO", codigos=("PUN-01",))
    assert gratis.post("/api/clientes/sede-de-ejemplo/borrar", headers=admin).status_code == 404
    assert gratis.get("/api/layout/EJEMPLO", headers=admin).status_code == 200
    assert gratis.put("/api/notifications/contacts", headers=admin,
                      json={"gerente": ["gerente@galerias.example"], "by_sede": {}}).status_code == 200
    db = _db("galerias")
    try:
        assert recipients_for(db, "EJEMPLO")["comercial"] == ["gerente@galerias.example"]
    finally:
        db.close()
    assert gratis.delete("/api/layout/EJEMPLO", headers=admin).status_code == 204
    assert [s["sede"] for s in gratis.get("/api/layout/papelera", headers=admin).json()["sedes"]] == ["EJEMPLO"]


# ════════════════════════════════════════════════════════════════════════════
# La guarda: una tabla nueva con sede, o que cuelgue de un contrato
# ════════════════════════════════════════════════════════════════════════════

#: Tablas con una columna ``sede`` que el borrado del ejemplo NO toca, con su
#: porqué. Una tabla nueva con ``sede`` hace fallar la prueba hasta que alguien
#: decida: entra a ``TABLAS_POR_SEDE`` (se borra con el ejemplo) o acá.
CON_SEDE_QUE_NO_SE_BORRA: dict[str, str] = {}


def test_toda_tabla_con_sede_esta_decidida_para_el_borrado_del_ejemplo(client):
    from app.database import Base
    from app.services.sede_de_ejemplo import TABLAS_POR_SEDE
    from app.services.traspaso import TABLAS_DEL_CLIENTE

    con_sede = {t.name for t in Base.metadata.tables.values() if "sede" in t.columns and t.name in TABLAS_DEL_CLIENTE}
    decididas = set(TABLAS_POR_SEDE) | set(CON_SEDE_QUE_NO_SE_BORRA)
    assert con_sede - decididas == set(), f"tablas con sede sin decidir: {sorted(con_sede - decididas)}"
    assert decididas - con_sede == set(), f"se nombran tablas que no tienen sede: {sorted(decididas - con_sede)}"


def test_todo_lo_que_cuelga_de_un_espacio_o_de_un_contrato_se_alcanza_por_claves_foraneas(client):
    """El borrado baja por las claves foráneas desde ``spaces``: toda tabla de
    negocio con una columna que nombre un espacio, un contrato, una
    participación o una versión tiene que tener SU clave foránea, o el borrado
    no la encuentra. (Las que se enlazan por nombre de sede van aparte.)"""
    from app.database import Base
    from app.services.traspaso import TABLAS_DEL_CLIENTE

    sueltas = []
    for t in Base.metadata.tables.values():
        if t.name not in TABLAS_DEL_CLIENTE:
            continue
        for c in t.columns:
            if c.name in ("space_id", "lease_id", "cara_space_id", "participacion_space_id", "participacion_id",
                          "distribucion_id", "planograma_id", "version_id", "montaje_id") and not c.foreign_keys:
                sueltas.append(f"{t.name}.{c.name}")
    assert sueltas == [], f"columnas sin clave foránea: el borrado del ejemplo no las alcanza: {sueltas}"
    # Y el borrado junta y borra por la clave primaria de cada tabla: una tabla
    # de negocio con clave foránea y clave primaria compuesta quedaría afuera.
    compuestas = [t.name for t in Base.metadata.tables.values()
                  if t.name in TABLAS_DEL_CLIENTE and len(list(t.primary_key.columns)) != 1
                  and any(c.foreign_keys for c in t.columns)]
    assert compuestas == [], f"tablas con clave foránea y sin clave primaria de una columna: {compuestas}"
