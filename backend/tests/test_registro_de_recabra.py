"""El registro de accesos es sólo de RECABRA (decisión del dueño, 2026-11-25).

El dueño preguntó por qué cada consulta del operador «deja reporte en el
cliente» y decidió: «déjalo con seguir guardando el registro pero sólo para
mí». Lo que estas pruebas vigilan:

* cada acceso del operador a los datos de un cliente se SIGUE guardando en
  ``bitacora_plataforma`` (quién, qué, qué periodo, qué cliente) y ninguna
  lectura de la base de un cliente pasa en silencio;
* el reporte de transparencia del DUEÑO ya no trae ``accesos`` (ni la lista
  ni el conteo), pero conserva el catálogo, los valores y la política;
* el OPERADOR lo ve: el reporte en modo operador (con el conteo por operador)
  y la ficha del cliente;
* nadie que no sea operador lo ve: ni el dueño, ni una administradora, ni
  alguien de la tienda, ni sin sesión.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
from plan_ayudas import fundar, miembro, operadora


def _bitacora(slug: str) -> list[tuple[str, str, str]]:
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma

    reg = sesion_registro()
    try:
        return [(b.email, b.accion, b.periodo or "") for b in reg.query(BitacoraPlataforma).all()
                if (b.periodo or "").startswith(f"{slug}:")]
    finally:
        reg.close()


def test_el_dueno_ya_no_ve_los_accesos_pero_conserva_lo_demas(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    # Tres lecturas del operador sobre este cliente: la ficha, el detalle y el reporte.
    assert gratis.get("/api/plataforma/clientes/mercadonuevo/ficha", headers=op).status_code == 200
    assert gratis.get("/api/plataforma/clientes/mercadonuevo/detalle", headers=op).status_code == 200
    assert gratis.get("/api/plataforma/clientes/mercadonuevo/reporte", headers=op).status_code == 200

    r = gratis.get("/api/clientes/mi-reporte-plataforma", headers=duena)
    assert r.status_code == 200, r.text
    cuerpo = r.json()
    assert "accesos" not in cuerpo
    # Ni una línea ni un correo del operador: el registro es de RECABRA.
    assert "@" not in r.text and "operadora" not in r.text
    # Lo demás sigue: el catálogo (con las lecturas nuevas), los valores y la política.
    claves = {c["clave"] for c in cuerpo["catalogo"]}
    assert "espacio_estado" in claves
    assert len(cuerpo["valores"]) == 12
    assert cuerpo["politica"]["version_vigente"]

    # Y las tres lecturas quedaron guardadas, con el correo de quien las hizo.
    acciones = [a for _e, a, _p in _bitacora("mercadonuevo")]
    assert {"ficha", "detalle", "reporte"} <= set(acciones)


def test_el_operador_ve_el_registro_por_cliente_y_por_operador(gratis, monkeypatch):
    op = operadora(gratis, monkeypatch)
    fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    fundar(gratis, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    assert gratis.get("/api/plataforma/clientes/mercadonuevo/detalle", headers=op).status_code == 200
    assert gratis.get("/api/plataforma/clientes/otromercado/detalle", headers=op).status_code == 200

    r = gratis.get("/api/plataforma/clientes/mercadonuevo/reporte", headers=op)
    assert r.status_code == 200, r.text
    accesos = r.json()["accesos"]
    detalles = [l for l in accesos["lineas"] if l["accion"] == "detalle"]
    assert [l["periodo"].split(":")[0] for l in detalles] == ["mercadonuevo"]
    assert accesos["total"] == len(accesos["lineas"])
    assert sum(p["accesos"] for p in accesos["por_operador"]) == accesos["total"]
    assert {p["operador"] for p in accesos["por_operador"]} == {l["operador"] for l in accesos["lineas"]}

    # La ficha también lo trae (lo último que la plataforma hizo de él).
    f = gratis.get("/api/plataforma/clientes/mercadonuevo/ficha", headers=op).json()
    assert "detalle" in [l["accion"] for l in f["historia"]["lineas"]]


def test_nadie_que_no_opere_ve_el_registro(gratis, monkeypatch):
    operadora(gratis, monkeypatch)
    duena = fundar(gratis, "uid-a", "ana@mercado.example", "mercadonuevo", "Mercado Nuevo")
    admin = miembro(gratis, "mercadonuevo", "luis@mercado.example", "admin")
    tienda = miembro(gratis, "mercadonuevo", "pia@mercado.example", "worker")
    for ruta in ("/api/plataforma/clientes/mercadonuevo/reporte", "/api/plataforma/clientes/mercadonuevo/ficha"):
        assert gratis.get(ruta).status_code == 401, ruta
        for cabecera in (duena, admin, tienda):
            assert gratis.get(ruta, headers=cabecera).status_code == 403, ruta
    # La administradora y la tienda tampoco tienen el reporte del dueño.
    for cabecera in (admin, tienda):
        assert gratis.get("/api/clientes/mi-reporte-plataforma", headers=cabecera).status_code == 403
