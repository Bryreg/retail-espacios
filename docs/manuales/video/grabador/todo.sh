#!/bin/sh
# EL COMANDO ÚNICO: de cero a los entregables.
#   sh todo.sh              graba a calidad final (capturas a escala 3)
#   VIDEO_ESCALA=1 sh todo.sh   borrador rápido (capturas chicas: sirve para revisar tiempos y encuadres)
# Pasos: 1) levanta la app sobre una base nueva y funda el supermercado (levantar.sh)
#        2) graba todas las escenas de escenas.json (grabar.cjs)
#        3) compone los cuadros (componer.cjs) y monta los entregables (montar.cjs)
#        4) apaga el servidor
set -e
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
trap 'sh "$AQUI/apagar.sh"' EXIT
if [ "${VIDEO_CONSTRUIR:-0}" = "1" ] || [ ! -f "$VIDEO_RAIZ/frontend/dist/index.html" ]; then
  (cd "$VIDEO_RAIZ/frontend" && npm run build)
fi
sh "$AQUI/levantar.sh"
node "$AQUI/grabar.cjs"
sh "$AQUI/apagar.sh"
node "$AQUI/componer.cjs"
node "$AQUI/montar.cjs"
