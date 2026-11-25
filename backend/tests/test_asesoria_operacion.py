"""Las lecturas nuevas de la asesoría (2026-11-25, «hazlos todos»).

``GET /api/plataforma/clientes/{slug}/operacion`` (``app/plataforma_operacion.py``):
montajes, equipo por rol, planogramas de la tienda, renovaciones y salidas. Y
en el detalle: la renovación ya firmada (no «se va»), la reserva provisional de
una participación (no es oferta) y el espacio que vence con el siguiente
firmado (no «se libera»).

Lo que se vigila, como en todas las lecturas de la consola: sólo operadores;
cada lectura queda anotada DESPUÉS de armar y en el registro de ESE cliente;
nada sin sanear (ni nombres, ni correos, ni notas, ni el detalle de la
bitácora, ni IPs); y cada dato nuevo está en el catálogo del reporte.

Todos los ``import app.*`` van adentro de las funciones (ver ``conftest.py``).
"""
import json
from datetime import datetime, time, timedelta, timezone

from plan_ayudas import fundar, hoy, miembro, operadora

SLUG = "mercadonuevo"
CORREO_SECRETO = "secreto.persona@correo.example"
PROVEEDOR_CON_CONTACTO = f"Lácteos Norte {CORREO_SECRETO} Cel 3005551234"
NOTA_SECRETA = "Nota libre: llamar a Juana al celular"
IP_SECRETA = "203.0.113.77"


def _instante(d, h=15):
    """Las 3 p. m. UTC (10 a. m. en Colombia) de un día, o de hoy + ``d`` días."""
    if isinstance(d, int):
        d = hoy() + timedelta(days=d)
    return datetime.combine(d, time(h, 0), tzinfo=timezone.utc)


def _sembrar():
    """Un supermercado con una sede: góndolas que se venden y otras de la
    tienda, contratos en varios estados de montaje, una renovación firmada,
    renovaciones del pasado, bajas y una reserva de participación."""
    from app.clientes import buscar, sesion_de
    from app.models.models import AuditEntry, LayoutSnapshot, MountConfirmation, Space, SpaceLease, Supplier
    from app.models.participaciones import Participacion
    from app.models.planogramas import MontajeDePlanograma, Planograma, RevisionDePlanograma, VersionDePlanograma
    from app.models.vender import BajaDeContrato, MontajePendiente, VerificacionDeMontaje
    from app.services.meses import meses_entre

    from app.plataforma_metricas import periodo_actual, rango_del_periodo

    d = lambda n: hoy() + timedelta(days=n)  # noqa: E731
    # Lo que vence lo hace DESPUÉS del fin del mes en curso (a 10 y 12 días),
    # para que la renovación no caiga dentro del período sea cual sea el día.
    fin_mes = rango_del_periodo(periodo_actual())[1]
    fx = lambda code, **kw: {"id": f"fx-{code}", "code": code, "type": "gondola", "gondolaType": "double",  # noqa: E731
                             "sede": "NAVE", "label": code, "cx": 1, "cz": 1, "rotY": 0, "w": 3.0, "d": 1.0,
                             "h": 1.8, **kw}
    muebles = [fx(f"GON-0{i}") for i in range(1, 8)] + [fx("GT-01", rentable=False), fx("GT-02", rentable=False),
                                                         fx("GT-03", rentable=False, gondolaType="wall")]
    db = sesion_de(buscar(SLUG))
    try:
        db.add(LayoutSnapshot(sede="NAVE", fixtures_json=json.dumps(muebles)))
        provs = {}
        espacios = {}

        def contrato(codigo, nombre, ini, fin, canon=600_000.0, activo=True, firmado=None, notas=None):
            if nombre not in provs:
                provs[nombre] = Supplier(name=nombre, email=CORREO_SECRETO, notes=NOTA_SECRETA)
                db.add(provs[nombre]); db.flush()
            if codigo not in espacios:
                espacios[codigo] = Space(code=codigo, svg_id=f"svg-{codigo}", name=codigo, zone="Salón",
                                         sede="NAVE", area_m2=3.0, notes=NOTA_SECRETA)
                db.add(espacios[codigo]); db.flush()
            lease = SpaceLease(space_id=espacios[codigo].id, supplier_id=provs[nombre].id, start_date=ini,
                               end_date=fin, monthly_rent=canon * meses_entre(ini, fin), is_active=activo,
                               notes=notas or NOTA_SECRETA)
            db.add(lease); db.flush()
            if firmado is not None:
                db.add(AuditEntry(at=_instante(firmado), rol="admin", ip=IP_SECRETA, accion="contrato.alta",
                                  entidad="contrato", entidad_id=str(lease.id),
                                  detalle=f"{codigo} · {nombre} · {CORREO_SECRETO}"))
            return lease

        def montaje(codigo, estado, dia, motivo=None, verif=None, dia_verif=None):
            m = MountConfirmation(space_code=codigo, sede="NAVE", estado=estado, motivo=motivo, nota=NOTA_SECRETA,
                                  reportado_por=CORREO_SECRETO, rol="worker", confirmado_en=_instante(dia))
            db.add(m); db.flush()
            if verif:
                db.add(VerificacionDeMontaje(montaje_id=m.id, resultado=verif, nota=NOTA_SECRETA,
                                             verificada_por=CORREO_SECRETO, verificada_en=_instante(dia_verif)))

        # Vigentes: verificado (2 días de montaje, 3 a la verificación), sin verificar,
        # no se pudo (sin material), sin montar, esperando planometría.
        contrato("NAVE-GON-01", PROVEEDOR_CON_CONTACTO, d(-30), d(200))
        montaje("NAVE-GON-01", "montado", -28, verif="coincide", dia_verif=-25)
        contrato("NAVE-GON-01-B", "Bebidas Sur", d(-20), d(200))
        montaje("NAVE-GON-01-B", "montado", -20)
        contrato("NAVE-GON-02", "Bebidas Sur", d(-10), d(200))
        montaje("NAVE-GON-02", "no_montado", -9, motivo="sin_material")
        contrato("NAVE-GON-02-B", "Bebidas Sur", d(-5), d(200))
        espera = contrato("NAVE-GON-03", "Bebidas Sur", d(-2), d(200))
        db.add(MontajePendiente(lease_id=espera.id, cara_space_id=espacios["NAVE-GON-03"].id))
        # Un reporte de ANTES del contrato vigente (del anterior) no cuenta.
        montaje("NAVE-GON-02-B", "montado", -200)

        # Vence pronto y ya tiene su renovación firmada (mismo proveedor).
        contrato("NAVE-GON-04", "Granos Andes", d(-300), fin_mes + timedelta(days=10), canon=900_000.0)
        contrato("NAVE-GON-04", "Granos Andes", fin_mes + timedelta(days=11), fin_mes + timedelta(days=376),
                 canon=950_000.0, firmado=-20)
        # Vence pronto, sin nada después: ése sí «se va».
        contrato("NAVE-GON-05", "Granos Andes", d(-300), fin_mes + timedelta(days=12), canon=700_000.0)
        # Renovaciones del pasado: firmadas 40 y 5 días antes del vencimiento.
        contrato("NAVE-GON-06", "Café Alto", d(-500), d(-100))
        contrato("NAVE-GON-06", "Café Alto", d(-99), d(300), firmado=-140)
        contrato("NAVE-GON-06-B", "Café Alto", d(-400), d(-60))
        contrato("NAVE-GON-06-B", "Café Alto", d(-59), d(300), firmado=-65)
        # Salidas: una venció sin renovar, otra se canceló, otra se fue con la sede.
        contrato("NAVE-GON-07", "Snacks Uno", d(-300), d(-30), canon=500_000.0)
        cancelado = contrato("NAVE-GON-07-B", "Snacks Uno", d(-300), d(100), canon=400_000.0, activo=False)
        db.add(BajaDeContrato(lease_id=cancelado.id, efectiva=d(-15), motivo="cancelado", por=CORREO_SECRETO))
        sede = contrato("NAVE-GON-05-B", "Snacks Uno", d(-300), d(100), canon=300_000.0, activo=False)
        db.add(BajaDeContrato(lease_id=sede.id, efectiva=d(-40), motivo="sede", por=CORREO_SECRETO))

        # Planogramas de la tienda: GT-01 A (montada y coincide), GT-01 B (sin montar),
        # GT-02 A (no se pudo); GT-02 B y GT-03 sin planograma.
        def planograma(fixture, cara, aviso=None, revision=None):
            p = Planograma(sede="NAVE", fixture_id=f"fx-{fixture}", cara=cara, codigo=fixture, version=1)
            db.add(p); db.flush()
            v = VersionDePlanograma(planograma_id=p.id, numero=1, rige_desde=d(-30))
            db.add(v); db.flush()
            if aviso:
                m = MontajeDePlanograma(version_id=v.id, estado=aviso, nota=NOTA_SECRETA, avisado_por=CORREO_SECRETO,
                                        motivo="sin_producto" if aviso == "no_se_pudo" else None)
                db.add(m); db.flush()
                if revision:
                    db.add(RevisionDePlanograma(version_id=v.id, montaje_id=m.id, resultado=revision,
                                                nota=NOTA_SECRETA, revisada_por=CORREO_SECRETO))
        planograma("GT-01", "A", "montada", "coincide")
        planograma("GT-01", "B")
        planograma("GT-02", "A", "no_se_pudo")

        # Una reserva provisional de participación sobre una cara libre (GON-07-B
        # quedó libre al cancelarse; GON-03-B nunca tuvo contrato).
        cara = Space(code="NAVE-GON-03-B", svg_id="svg-c", name="c", zone="Salón", sede="NAVE", area_m2=3.0)
        pc = Space(code="NAVE-GON-03-B-PC1", svg_id="svg-pc", name="pc", zone="Salón", sede="NAVE", area_m2=1.0)
        db.add(cara); db.add(pc); db.flush()
        db.add(Participacion(space_id=pc.id, cara_space_id=cara.id, numero=1, estado="reserva", puntos_basicos=2500,
                             supplier_id=provs["Café Alto"].id, desde=d(0), hasta=d(90), caduca=d(5),
                             notas=NOTA_SECRETA))

        # La bitácora del supermercado: lo que hizo cada rol en 30 días (y una
        # línea vieja que no cuenta).
        for rol, accion in [("owner", "login.ok"), ("admin", "login.ok"), ("admin", "contrato.alta"),
                            ("admin", "plano.guardado"), ("worker", "guia.foto"), ("worker", "login.ok"),
                            ("montaje", "guia.aviso"), ("plataforma", "titular.exportado"),
                            ("anónimo", "login.fallo")]:
            db.add(AuditEntry(at=_instante(d(-3)), rol=rol, ip=IP_SECRETA, accion=accion,
                              detalle=f"{CORREO_SECRETO} {NOTA_SECRETA}"))
        db.add(AuditEntry(at=_instante(d(-90)), rol="worker", ip=IP_SECRETA, accion="contrato.alta", detalle="x"))
        db.commit()
    finally:
        db.close()


def _escena(client, monkeypatch):
    op = operadora(client, monkeypatch)
    duena = fundar(client, "uid-a", "ana@mercado.example", SLUG, "Mercado Nuevo")
    miembro(client, SLUG, "luis@mercado.example", "admin")
    miembro(client, SLUG, "pia@mercado.example", "worker")
    miembro(client, SLUG, "teo@mercado.example", "worker")
    _sembrar()
    return op, duena


def _operacion(client, op, slug=SLUG, **params):
    r = client.get(f"/api/plataforma/clientes/{slug}/operacion", headers=op, params=params)
    assert r.status_code == 200, r.text
    return r.json()


def _lineas(accion):
    from app.clientes import sesion_registro
    from app.models.plataforma import BitacoraPlataforma

    reg = sesion_registro()
    try:
        return [b.periodo for b in reg.query(BitacoraPlataforma).filter(BitacoraPlataforma.accion == accion).all()]
    finally:
        reg.close()


def test_solo_el_operador_y_cada_lectura_queda_anotada_despues(client, monkeypatch):
    from conftest import registro_de

    op, duena = _escena(client, monkeypatch)
    admin = miembro(client, SLUG, "otra@mercado.example", "admin")
    ruta = f"/api/plataforma/clientes/{SLUG}/operacion"
    assert client.get(ruta).status_code == 401
    for cabecera in (duena, admin):
        assert client.get(ruta, headers=cabecera).status_code == 403
    assert client.get("/api/plataforma/clientes/no-existe/operacion", headers=op).status_code == 404
    assert client.get(ruta, headers=op, params={"periodo": "1999-01"}).status_code == 422
    assert _lineas("operacion") == [], "un 401/403/404/422 no deja línea"

    _operacion(client, op)
    assert len(_lineas("operacion")) == 1
    lineas = registro_de(client, op, SLUG)
    assert [l["periodo"].split(":")[0] for l in lineas if l["accion"] == "operacion"] == [SLUG]
    # El reporte del dueño no la trae (el registro es de RECABRA) pero el
    # catálogo sí declara lo que se leyó.
    del_dueno = client.get("/api/clientes/mi-reporte-plataforma", headers=duena).json()
    assert "accesos" not in del_dueno
    claves = {c["clave"]: c for c in del_dueno["catalogo"]}
    for clave in ("montajes_de_contratos", "uso_por_rol", "planogramas_de_la_tienda", "renovaciones",
                  "salidas_de_proveedores"):
        assert claves[clave]["endpoints"] == ["operacion"], clave
        assert claves[clave]["finalidad"] == "asesoria"
    assert claves["contrato_renovacion"]["endpoints"] == ["detalle"]
    assert "participaciones" in claves["espacio_estado"]["fuente"]


def test_nada_sin_sanear_sale_de_la_operacion(client, monkeypatch):
    op, _duena = _escena(client, monkeypatch)
    cuerpo = _operacion(client, op)
    crudo = json.dumps(cuerpo, ensure_ascii=False)
    for secreto in (CORREO_SECRETO, "@", NOTA_SECRETA, IP_SECRETA, "Lácteos", "Bebidas", "Granos", "Café",
                    "Snacks", "3005551234", "ana@", "luis@", "NAVE-GON", "Juana"):
        assert secreto not in crudo, secreto

    def claves(nodo):
        if isinstance(nodo, dict):
            for k, v in nodo.items():
                yield k
                yield from claves(v)
        elif isinstance(nodo, list):
            for v in nodo:
                yield from claves(v)
    prohibidas = {"email", "correo", "nombre_persona", "nota", "notas", "notes", "detalle", "ip",
                  "lease_id", "space_id", "supplier_id", "usuario_id", "proveedor", "codigo"}
    assert not (set(claves(cuerpo)) - {"nombre"}) & prohibidas


def test_montajes_cuantos_y_cuanto_tardan(client, monkeypatch):
    op, _d = _escena(client, monkeypatch)
    m = _operacion(client, op)["montajes"]
    # Vigentes hoy: GON-01, 01-B, 02, 02-B, 03, 04 (vence en 10), 05, 06 y 06-B.
    assert m["por_estado"] == {"verificado": 1, "no_coincide": 0, "sin_verificar": 1, "no_se_pudo": 1,
                               "sin_montar": 5, "esperando_planometria": 1}
    assert m["contratos"] == sum(m["por_estado"].values()) == 9
    assert m["motivos_no_se_pudo"] == {"sin_material": 1}
    # Del inicio al montaje: GON-01 a los 2 días, GON-01-B el mismo día.
    assert m["dias_hasta_montaje"]["contratos"] == 2
    assert m["dias_hasta_montaje"]["mediana"] == 1.0
    assert [t["contratos"] for t in m["dias_hasta_montaje"]["tramos"]] == [1, 1, 0, 0]
    assert m["dias_hasta_verificacion"] == {"mediana": 3.0, "contratos": 1,
                                            "tramos": [{"tramo": "0", "contratos": 0}, {"tramo": "1_3", "contratos": 1},
                                                       {"tramo": "4_7", "contratos": 0},
                                                       {"tramo": "mas_7", "contratos": 0}]}


def test_el_equipo_por_rol_solo_en_conteos(client, monkeypatch):
    op, _d = _escena(client, monkeypatch)
    e = _operacion(client, op)["equipo"]
    roles = {r["rol"]: r for r in e["roles"]}
    assert set(roles) == {"owner", "admin", "worker", "montaje"}, "ni plataforma, ni anónimo"
    assert roles["owner"]["personas"] == 1 and roles["admin"]["personas"] == 1 and roles["worker"]["personas"] == 2
    # «contratos»: la línea sembrada y la firma de la renovación de hace 20 días.
    assert roles["admin"]["acciones"] == {"contratos": 2, "ingresos": 1, "plano": 1}
    assert roles["worker"]["acciones"] == {"ingresos": 1, "montajes": 1}, "la línea de hace 90 días no cuenta"
    assert roles["montaje"]["personas"] is None and roles["montaje"]["acciones"] == {"montajes": 1}


def test_los_planogramas_de_los_muebles_que_no_se_venden(client, monkeypatch):
    op, _d = _escena(client, monkeypatch)
    p = _operacion(client, op)["planogramas"]
    # GT-01 y GT-02 dobles (4 caras) + GT-03 de pared (1): 5 caras.
    assert (p["caras"], p["con_planograma"], p["sin_planograma"]) == (5, 3, 2)
    assert p["guia"] == {"coincide": 1, "por_revisar": 0, "no_coincide": 0, "no_se_pudo": 1, "sin_montar": 1,
                         "no_rige": 0}
    assert p["por_sede"] == [{"sede": "NAVE", "caras": 5, "con_planograma": 3, "sin_planograma": 2}]


def test_renovaciones_y_salidas_por_causa(client, monkeypatch):
    op, _d = _escena(client, monkeypatch)
    cuerpo = _operacion(client, op)
    r = cuerpo["renovaciones"]
    assert r["renovadas"] == 2 and r["sin_fecha_de_firma"] == 0
    assert r["mediana_dias_antes"] == 22.5  # 40 y 5 días antes
    tramos = {t["tramo"]: t["contratos"] for t in r["tramos"]}
    assert tramos == {"despues": 0, "0_15": 1, "16_30": 0, "31_60": 1, "mas_60": 0}
    assert r["vencen_60d"] == {"total": 2, "renovados": 1, "reasignados": 0, "sin_siguiente": 1}

    s = cuerpo["salidas"]
    assert s["por_causa"]["vencio_sin_renovar"] == {"contratos": 1, "canon_mensual": 500_000.0}
    assert s["por_causa"]["cancelado"] == {"contratos": 1, "canon_mensual": 400_000.0}
    assert s["por_causa"]["sede_borrada"] == {"contratos": 1, "canon_mensual": 300_000.0}
    assert s["renovados"] == 2 and s["reasignados"] == 0


def test_el_detalle_no_cuenta_como_que_se_va_lo_ya_renovado_ni_ofrece_lo_reservado(client, monkeypatch):
    op, _d = _escena(client, monkeypatch)
    det = client.get(f"/api/plataforma/clientes/{SLUG}/detalle", headers=op).json()
    espacios = {e["codigo"]: e for e in det["espacios"]}
    renovado = espacios["NAVE-GON-04"]["contrato"]
    from app.plataforma_metricas import periodo_actual, rango_del_periodo

    fin_mes = rango_del_periodo(periodo_actual())[1]
    assert renovado["renovacion"] == {"inicio": (fin_mes + timedelta(days=11)).isoformat(), "mismo_proveedor": True}
    assert "renovacion" not in espacios["NAVE-GON-05"]["contrato"]
    por_vencer = {r["datos"]["codigo"] for r in det["recomendaciones"] if r["tipo"] == "contrato_por_vencer"}
    assert "NAVE-GON-04" not in por_vencer, "lo ya renovado no es un hallazgo de «por vencer»"
    assert "NAVE-GON-05" in por_vencer
    # La reserva provisional de una participación reserva su cara: no es oferta.
    assert espacios["NAVE-GON-03-B"]["estado"] == "reservado"
    assert "NAVE-GON-03-B" not in {o["codigo"] for o in det["oportunidades"]}
    crudo = json.dumps(det, ensure_ascii=False)
    assert CORREO_SECRETO not in crudo and NOTA_SECRETA not in crudo


def test_un_contrato_que_termina_en_el_periodo_con_el_siguiente_firmado_no_se_libera(client, monkeypatch):
    """El caso que el detalle publicaba mal: termina el último día del mes y el
    siguiente empieza el primero del otro; antes salía «se libera» y entraba a
    las oportunidades."""
    from app.clientes import buscar, sesion_de
    from app.models.models import LayoutSnapshot, Space, SpaceLease, Supplier
    from app.plataforma_metricas import rango_del_periodo, periodo_actual

    op = operadora(client, monkeypatch)
    fundar(client, "uid-b", "bea@otro.example", "otromercado", "Otro Mercado")
    _desde, hasta = rango_del_periodo(periodo_actual())
    db = sesion_de(buscar("otromercado"))
    try:
        db.add(LayoutSnapshot(sede="SUR", fixtures_json=json.dumps([{
            "id": "fx-1", "code": "PUN-01", "type": "punta", "sede": "SUR", "label": "p", "cx": 1, "cz": 1,
            "rotY": 0, "w": 2.0, "d": 1.0, "h": 1.8}])))
        prov = Supplier(name="Uno"); esp = Space(code="SUR-PUN-01", svg_id="s", name="s", zone="z", sede="SUR", area_m2=2.0)
        db.add(prov); db.add(esp); db.flush()
        db.add(SpaceLease(space_id=esp.id, supplier_id=prov.id, start_date=hasta - timedelta(days=200),
                          end_date=hasta, monthly_rent=1_000_000.0, is_active=True))
        db.add(SpaceLease(space_id=esp.id, supplier_id=prov.id, start_date=hasta + timedelta(days=1),
                          end_date=hasta + timedelta(days=200), monthly_rent=1_000_000.0, is_active=True))
        db.commit()
    finally:
        db.close()
    det = client.get("/api/plataforma/clientes/otromercado/detalle", headers=op).json()
    (espacio,) = det["espacios"]
    assert espacio["estado"] == "ocupado" and espacio["contrato"]["renovacion"]["mismo_proveedor"] is True
    assert det["oportunidades"] == []
