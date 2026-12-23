"""«Terminar contrato» avisa por correo (decisión del dueño, 22 y 23 dic 2026; ronda 15).

``services/aviso_de_fin.py`` y ``DELETE /api/spaces/{id}/leases/{id}``:

· al proveedor, siempre que tenga correo: sólo lo suyo, sin el motivo y sin precios;
· a quien monta, sin precios, sólo si ya le había llegado el armado: «Retira la
  exhibición» si ya estaba armado, «Ya no tienes que armarla» si no;
· la vista previa (``GET …/terminar``) dice lo mismo que sale;
· lo que guarda la baja no cambia (sigue siendo la de siempre).
"""
from tests import test_participaciones as tp
from tests import test_vender_contrato as tv

RELOJ = tp.RELOJ
D = tp.D
DESDE_HOY = {"desde": D(2026, 10, 17), "hasta": D(2026, 11, 30)}
FOTO = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"


def _correos(monkeypatch, client, admin):
    import app.routers.spaces as spaces
    import app.services.aviso_de_fin as fin

    enviados = tv._correos(monkeypatch, client, admin)
    monkeypatch.setattr(fin, "correo_configurado", lambda: True)
    monkeypatch.setattr(spaces, "send_mail_to_bg", lambda to, asunto, html: enviados.append((to, asunto, html)))
    return enviados


def _vendido(client, admin, espacio="GON-02", fechas=None, **extra):
    r = tv._vender(client, admin, tv._pedido(tv._entera(espacio, 130_000), **(fechas or DESDE_HOY), **extra))
    (lease_id,) = [c["lease_id"] for c in r["contratos"]]
    return lease_id


def _space_id(lease_id):
    from app.models.models import SpaceLease

    db = tp._bd()
    try:
        return db.get(SpaceLease, lease_id).space_id
    finally:
        db.close()


def _terminar(client, admin, lease_id, motivo=None, codigo=204):
    sid = _space_id(lease_id)
    r = client.delete(f"/api/spaces/{sid}/leases/{lease_id}", headers=admin,
                      params={"motivo": motivo} if motivo else None)
    assert r.status_code == codigo, r.text
    return r


def _vista(client, headers, lease_id, codigo=200):
    r = client.get(f"/api/spaces/{_space_id(lease_id)}/leases/{lease_id}/terminar", headers=headers)
    assert r.status_code == codigo, r.text
    return r.json()


def _de_fin(enviados, desde):
    return [(to, asunto, html) for to, asunto, html in enviados[desde:]]


@RELOJ
def test_al_proveedor_solo_lo_suyo_sin_motivo_ni_precio_y_quien_monta_sin_armado_no_recibe_nada(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin)
    otro = _vendido(client, admin, "NEV-03", proveedor="Snacks (ejemplo)", correo="ventas@snacks.ejemplo")
    vista = _vista(client, admin, lease_id)
    assert vista["proveedor_correo"] == "compras@valle.co"
    assert vista["quien_monta"] is None, "el armado todavía esperaba su planometría"
    antes = len(enviados)

    _terminar(client, admin, lease_id, motivo="El proveedor desistió")

    salieron = _de_fin(enviados, antes)
    assert [to for to, _a, _h in salieron] == [["compras@valle.co"]], salieron
    (_to, asunto, html), = salieron
    assert asunto == vista["al_proveedor"]["asunto"] and asunto.startswith("Tu contrato terminó")
    assert "desistió" not in html and "motivo" not in html.lower()
    assert "130.000" not in html and "$" not in html
    assert "Snacks" not in html and "NEV-03" not in html
    # El motivo sí queda en la bitácora.
    bit = client.get("/api/bitacora/", headers=admin)
    assert bit.status_code == 200, bit.text
    assert "motivo: El proveedor desistió" in bit.text
    assert otro


@RELOJ
def test_quien_monta_recibe_ya_no_tienes_que_armarla_si_le_llego_y_no_lo_armo(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin)
    tv._planometria(client, admin, lease_id)  # sale el armado a quien monta
    vista = _vista(client, admin, lease_id)
    assert vista["quien_monta"] == "Ya no tienes que armarla"
    antes = len(enviados)

    _terminar(client, admin, lease_id)

    a_montaje = [(to, a, h) for to, a, h in _de_fin(enviados, antes) if to == ["m@x.co"]]
    (_to, asunto, html), = a_montaje
    assert asunto.startswith("Ya no tienes que armar")
    assert "$" not in html and "130.000" not in html


@RELOJ
def test_si_ya_estaba_armado_retira_la_exhibicion(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin)
    tv._planometria(client, admin, lease_id)
    m = client.post("/api/mounts/", headers=admin, data={"space_code": "NAVE-GON-02", "estado": "montado", "sede": "NAVE"},
                    files={"foto": ("montaje.jpg", FOTO, "image/jpeg")})
    assert m.status_code == 201, m.text
    assert _vista(client, admin, lease_id)["quien_monta"] == "Retira la exhibición"
    antes = len(enviados)

    _terminar(client, admin, lease_id)

    (_to, asunto, html), = [(to, a, h) for to, a, h in _de_fin(enviados, antes) if to == ["m@x.co"]]
    assert asunto.startswith("Retira la exhibición")
    assert "Retira la exhibición desde hoy" in html and "$" not in html


@RELOJ
def test_un_proveedor_sin_correo_no_recibe_y_la_vista_lo_dice(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin, proveedor="Aseo (ejemplo)", correo=None)
    vista = _vista(client, admin, lease_id)
    assert vista["proveedor_correo"] is None and vista["al_proveedor"] is None
    antes = len(enviados)
    _terminar(client, admin, lease_id)
    assert _de_fin(enviados, antes) == []


@RELOJ
def test_quien_monta_no_ve_la_vista_previa(client, admin, worker, monkeypatch):
    tp._plano(client, admin)
    _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin)
    _vista(client, worker, lease_id, codigo=403)


@RELOJ
def test_terminar_dos_veces_no_manda_dos_veces(client, admin, monkeypatch):
    tp._plano(client, admin)
    enviados = _correos(monkeypatch, client, admin)
    lease_id = _vendido(client, admin)
    _terminar(client, admin, lease_id)
    antes = len(enviados)
    _terminar(client, admin, lease_id, codigo=409)
    assert _de_fin(enviados, antes) == []
