"""Dos ventas que crean A LA VEZ el mismo proveedor nuevo (2026-12-01).

``proveedor_por_nombre`` mira si el proveedor existe y, si no, lo crea. Entre
una cosa y la otra, otra persona del mismo supermercado puede guardar un
contrato del mismo proveedor nuevo: la segunda alta chocaba con la unicidad de
``suppliers.name`` y la pantalla recibía «Internal Server Error» (500), con la
venta sin guardar. Lo encontraron los recorridos E2E repetidos en paralelo.

Ahora la segunda se queda con el proveedor que creó la primera.
"""


def _sesion():
    from app.database import SessionLocal

    return SessionLocal()


def test_si_otro_crea_el_proveedor_en_el_medio_se_usa_el_suyo(client):
    from app.models.models import Supplier
    from app.services.alta_de_contrato import cache_de_proveedores, proveedor_por_nombre

    mia = _sesion()
    otra = _sesion()
    try:
        # Yo miro: «Lácteos Nuevos» no existe.
        cache = cache_de_proveedores(mia)
        assert "lácteos nuevos" not in cache
        # Otra persona lo crea y guarda antes que yo.
        otra.add(Supplier(name="Lácteos Nuevos", email="ventas@lacteos.example"))
        otra.commit()
        suyo = otra.query(Supplier).filter(Supplier.name == "Lácteos Nuevos").one().id

        # Mi alta no choca: me quedo con el que ya está, y no le piso el correo.
        s = proveedor_por_nombre(mia, "Lácteos Nuevos", "otro@lacteos.example", cache)
        mia.commit()
        assert s.id == suyo and s.email == "ventas@lacteos.example"
        assert cache["lácteos nuevos"].id == suyo
        assert mia.query(Supplier).filter(Supplier.name == "Lácteos Nuevos").count() == 1
    finally:
        mia.close()
        otra.close()


def test_si_el_que_ya_estaba_no_tenia_correo_se_le_completa(client):
    from app.models.models import Supplier
    from app.services.alta_de_contrato import cache_de_proveedores, proveedor_por_nombre

    mia = _sesion()
    otra = _sesion()
    try:
        cache = cache_de_proveedores(mia)
        otra.add(Supplier(name="Aseo del Sur"))
        otra.commit()
        s = proveedor_por_nombre(mia, "Aseo del Sur", "compras@aseo.example", cache)
        mia.commit()
        assert s.email == "compras@aseo.example"
    finally:
        mia.close()
        otra.close()


def test_un_proveedor_nuevo_se_sigue_creando_con_su_correo(client):
    from app.models.models import Supplier
    from app.services.alta_de_contrato import proveedor_por_nombre

    db = _sesion()
    try:
        s = proveedor_por_nombre(db, "  Bebidas del Norte ", "ventas@bebidas.example")
        db.commit()
        assert s.id is not None and s.name == "Bebidas del Norte" and s.email == "ventas@bebidas.example"
        # Y la segunda vez (con otras mayúsculas) es el mismo, sin pisarle el correo.
        t = proveedor_por_nombre(db, "BEBIDAS DEL NORTE", "otro@bebidas.example")
        assert t.id == s.id and t.email == "ventas@bebidas.example"
        assert db.query(Supplier).filter(Supplier.name.ilike("bebidas del norte")).count() == 1
    finally:
        db.close()
