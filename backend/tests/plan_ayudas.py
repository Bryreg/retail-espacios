"""Lo que comparten las pruebas del plan gratis: fundar un supermercado por el
alta de verdad (con el verificador de mentira de ``test_alta.py``), entrar como
operadora y armar a su gente. Todos los ``import app.*`` van adentro de las
funciones (el fixture ``client`` purga ``sys.modules`` entre pruebas)."""
from datetime import timedelta
from types import SimpleNamespace

OPERADORA = "op@plataforma.co"


class FakeVerificador:
    def __init__(self, mapa: dict):
        self.mapa = mapa

    def verificar(self, id_token):
        return self.mapa.get(id_token)


def cab(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def fundar(client, uid: str, email: str, slug: str, nombre: str) -> dict:
    """El alta self-service: devuelve la cabecera del dueño."""
    from app.services.firebase_tokens import get_verificador

    claims = SimpleNamespace(uid=uid, email=email, email_verificado=True, proveedor="google.com", nombre=None)
    client.app.dependency_overrides[get_verificador] = lambda: FakeVerificador({uid: claims})
    r = client.post("/api/clientes/alta",
                    json={"id_token": uid, "slug": slug, "nombre": nombre, "acepta_politica": True})
    assert r.status_code == 200, r.text
    return cab(r.json()["token"])


def operadora(client, monkeypatch) -> dict:
    """La cabecera de quien opera la plataforma (funda su propio cliente,
    completo, y queda en ``OPERADOR_EMAILS``)."""
    monkeypatch.setenv("PLAN_AL_FUNDAR", "pago")
    cabecera = fundar(client, "uid-op", OPERADORA, "consola", "Consola")
    monkeypatch.delenv("PLAN_AL_FUNDAR", raising=False)
    monkeypatch.setenv("OPERADOR_EMAILS", OPERADORA)
    return cabecera


def miembro(client, slug: str, email: str, rol: str) -> dict:
    """Una persona con membresía ``rol`` (``admin`` o ``worker``) en ``slug``,
    y la cabecera de su sesión."""
    from app.auth import create_token, epoca_de, rol_de_token_para
    from app.clientes import buscar, sesion_de, sesion_registro
    from app.models.identidad import Membresia, Usuario

    reg = sesion_registro()
    try:
        usuario = Usuario(firebase_uid=f"uid-{email}", email=email, nombre=email.split("@")[0].title())
        reg.add(usuario)
        reg.flush()
        reg.add(Membresia(usuario_id=usuario.id, cliente_slug=slug, rol=rol, activo=True))
        reg.commit()
        sub = usuario.id
    finally:
        reg.close()
    del_token = rol_de_token_para(rol)
    db = sesion_de(buscar(slug))
    try:
        epoca = epoca_de(db, del_token)
    finally:
        db.close()
    return cab(create_token(del_token, epoca, slug, sub=sub, email=email))


def hoy():
    from app.fechas import hoy as hoy_en_colombia

    return hoy_en_colombia()


def pedido(sede: str, espacio: str, *, tipo: str = "contrato", proveedor: str = "Proveedor Uno",
           desde=None, hasta=None, valor: int = 1_800_000) -> dict:
    """Un contrato (o una reserva) de una cara entera, como lo manda Contratos."""
    dia = hoy()
    desde = desde or dia
    hasta = hasta or dia + timedelta(days=89)
    cuerpo = {"sede": sede, "proveedor": proveedor, "marca": "Marca Uno", "tipo": tipo,
              "desde": desde.isoformat(), "hasta": hasta.isoformat(),
              "lineas": [{"espacio": espacio, "valor": valor, "modo_precio": "total", "valor_tecleado": valor}]}
    if tipo == "reserva":
        cuerpo["caduca"] = (dia + timedelta(days=5)).isoformat()
    return cuerpo


def plano(client, cabecera: dict, sede: str = "NAVE", codigos=("PUN-01", "PUN-02")) -> None:
    """Un plano mínimo con puntas enteras, y la sede en la lista."""
    muebles = [{"id": f"f-{sede}-{c}", "code": c, "sede": sede, "type": "punta", "label": "Punta de góndola",
                "cx": 3 + 3 * i, "cz": 3, "rotY": 0, "w": 1.6, "d": 1.0, "h": 1.8} for i, c in enumerate(codigos)]
    r = client.put(f"/api/layout/{sede}", headers=cabecera, json={"fixtures": muebles, "base_updated_at": None})
    assert r.status_code == 200, r.text
