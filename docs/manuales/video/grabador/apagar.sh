#!/bin/sh
# Apaga el servidor del video (si está).
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
pkill -f "app_e2e:app --host 127.0.0.1 --port $VIDEO_PUERTO" 2>/dev/null || true
sleep 1
