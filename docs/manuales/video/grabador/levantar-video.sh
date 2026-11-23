#!/bin/sh
# Levanta la copia de la app para el video (base nueva) y la siembra con los
# datos de ejemplo de escenas.json. Cada grabación arranca de una siembra nueva.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
pkill -f "uvicorn app.main:app --host 127.0.0.1 --port $VIDEO_PUERTO" 2>/dev/null || true
sleep 1
mkdir -p "$VIDEO_TMP"
VIDEO_SUPERMERCADO="$(node -e 'console.log(require(process.argv[1]).datos.supermercado)' "$VIDEO_ESCENAS")" \
  setsid nohup sh "$AQUI/servidor-video.sh" > "$VIDEO_TMP/servidor-$VIDEO_PUERTO.log" 2>&1 < /dev/null &
for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$VIDEO_PUERTO/api/health" >/dev/null && break; sleep 1; done
TZ=America/Bogota "$PYTHON" "$AQUI/sembrar-video.py" "http://127.0.0.1:$VIDEO_PUERTO" admin-manual "$VIDEO_ESCENAS" "$VIDEO_RAIZ/docs/manuales/herramientas"
