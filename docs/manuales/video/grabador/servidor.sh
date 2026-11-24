#!/bin/sh
# El backend REAL de RECABRA para el video, sobre una base SQLite nueva y
# descartable, sirviendo `frontend/dist`. Es el servidor de los recorridos E2E
# con cuentas (`frontend/e2e/servidor.mjs` con E2E_ALTAS=1): `frontend/e2e/app_e2e.py`,
# la app de verdad con un verificador de identidad de prueba, para poder FUNDAR un
# supermercado por el alta sin Firebase. Nunca toca backend/retail_espacios.db.
# Nada sale de esta máquina: sin Sentry, sin respaldos, y el correo «configurado»
# contra un puerto cerrado de esta misma máquina (SMTP 127.0.0.1:9), como en los
# manuales: la app se comporta como en producción (no avisa «el correo no está
# configurado») y ningún mensaje puede salir.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
BASE="$VIDEO_TMP/bd-$VIDEO_PUERTO"
rm -rf "$BASE"; mkdir -p "$BASE"
cd "$VIDEO_RAIZ/backend"
ENV=test LOGIN_LEGADO=1 \
  DATABASE_URL="sqlite:///$BASE/recabra.db" \
  JWT_SECRET="$VIDEO_JWT" \
  ADMIN_PASSWORD=clave-admin-video WORKER_PASSWORD=clave-equipo-video \
  CLIENTE_POR_DEFECTO=base CLIENTE_POR_DEFECTO_NOMBRE="Base del video" \
  OPERADOR_EMAILS="$VIDEO_OPERADORA" \
  PLAN_AL_FUNDAR= SEDE_DE_EJEMPLO= PLAN_PRECIO_COP= PLAN_MOSTRAR_TRANSFERENCIA= \
  EMAIL_PROVIDER=smtp SMTP_HOST=127.0.0.1 SMTP_PORT=9 SMTP_USER=avisos@supermercado.example SMTP_PASSWORD=nada \
  EMAIL_API_KEY= SENTRY_DSN= LOG_FORMAT=texto \
  APP_URL="http://127.0.0.1:$VIDEO_PUERTO" \
  exec "$PYTHON" -m uvicorn --app-dir "$VIDEO_RAIZ/frontend/e2e" app_e2e:app --host 127.0.0.1 --port "$VIDEO_PUERTO"
