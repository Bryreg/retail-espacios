"""El backend de los recorridos E2E que necesitan CUENTAS (plan gratis).

Los recorridos no tienen Firebase: la copia de siempre entra con la clave de la
instalación (`LOGIN_LEGADO=1`), que sólo abre el supermercado de la base
principal y no tiene dueño. El plan gratis es de un supermercado que se FUNDA
por el alta, con su dueño, su gente y la operadora de la plataforma: hace falta
`POST /api/clientes/alta` y `POST /api/auth/oauth`, que piden un ID token de
Firebase.

Esto es la app DE VERDAD (`app.main:app`, sin tocar) con el verificador de
identidad reemplazado por uno de prueba, igual que hacen las pruebas del
backend (`tests/test_alta.py`: `dependency_overrides[get_verificador]`). El
token de mentira dice quién es: ``e2e:<uid>:<correo>``.

**No es código del producto**: vive en `frontend/e2e/`, que no entra a la imagen
de Docker (lleva `backend/` y `frontend/dist`), y lo lanza sólo
`e2e/servidor.mjs` con `E2E_ALTAS=1`, contra una base descartable. El servidor
de los demás recorridos sigue siendo `app.main:app`, sin esto.
"""
from types import SimpleNamespace

from app.main import app
from app.services.firebase_tokens import get_verificador


class VerificadorDeLosRecorridos:
    """``e2e:<uid>:<correo>`` → una cuenta de Google con el correo verificado."""

    def verificar(self, id_token):
        partes = (id_token or "").split(":")
        if len(partes) != 3 or partes[0] != "e2e" or not partes[1] or "@" not in partes[2]:
            return None
        return SimpleNamespace(uid=partes[1], email=partes[2], email_verificado=True,
                               proveedor="google.com", nombre=None, segundo_factor=None)


app.dependency_overrides[get_verificador] = lambda: VerificadorDeLosRecorridos()
