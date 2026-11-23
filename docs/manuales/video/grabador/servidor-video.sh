#!/bin/sh
# Copia de docs/manuales/herramientas/servidor.sh para el VIDEO: el backend real
# sobre una base SQLite nueva y descartable, sirviendo frontend/dist del worktree.
# Única diferencia: el supermercado se llama con un nombre neutro (VIDEO_SUPERMERCADO)
# y los correos del sistema usan example.com. Nada sale de esta máquina (SMTP → puerto cerrado).
#
# Uso: VIDEO_RAIZ=<worktree de la app> PYTHON=<python con el backend> VIDEO_PUERTO=8815 \
#      VIDEO_TMP=<carpeta> VIDEO_SUPERMERCADO="Supermercado Ejemplo" sh servidor-video.sh
set -e
PUERTO="${VIDEO_PUERTO:-8815}"
RAIZ="${VIDEO_RAIZ:?falta VIDEO_RAIZ (el worktree con backend/ y frontend/dist)}"
BASE="${VIDEO_TMP:?falta VIDEO_TMP}/bd-$PUERTO"
mkdir -p "$BASE"
rm -f "$BASE/manual.db"
cd "$RAIZ/backend"
ENV=test LOGIN_LEGADO=1 \
  DATABASE_URL="sqlite:///$BASE/manual.db" \
  JWT_SECRET="manual-solo-para-la-base-descartable-de-las-capturas-xxxxxxxxxxxx" \
  ADMIN_PASSWORD=admin-manual WORKER_PASSWORD=trabajador-manual \
  CLIENTE_POR_DEFECTO_NOMBRE="${VIDEO_SUPERMERCADO:-Supermercado Ejemplo}" \
  EMAIL_PROVIDER=smtp SMTP_HOST=127.0.0.1 SMTP_PORT=9 SMTP_USER=avisos@example.com SMTP_PASSWORD=nada \
  EMAIL_API_KEY= SENTRY_DSN= LOG_FORMAT=texto \
  APP_URL="http://127.0.0.1:$PUERTO" \
  exec "${PYTHON:-python3}" -m uvicorn app.main:app --host 127.0.0.1 --port "$PUERTO"
