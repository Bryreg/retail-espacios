#!/bin/sh
# Levanta la copia de la app para el video (base nueva) y funda el supermercado.
# Cada grabación arranca de un supermercado recién fundado: las fechas de la
# sede de ejemplo son relativas al día del alta.
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
sh "$AQUI/apagar.sh"
mkdir -p "$VIDEO_TMP"
[ -f "$VIDEO_RAIZ/frontend/dist/index.html" ] || { echo "Falta frontend/dist: cd $VIDEO_RAIZ/frontend && npm run build"; exit 1; }
setsid nohup sh "$AQUI/servidor.sh" > "$VIDEO_TMP/servidor-$VIDEO_PUERTO.log" 2>&1 < /dev/null &
for i in $(seq 1 60); do curl -sf "http://127.0.0.1:$VIDEO_PUERTO/api/health" >/dev/null && break; sleep 1; done
curl -sf "http://127.0.0.1:$VIDEO_PUERTO/api/health" >/dev/null || { echo "El servidor no levantó: ver $VIDEO_TMP/servidor-$VIDEO_PUERTO.log"; exit 1; }
node "$AQUI/fundar.cjs"
