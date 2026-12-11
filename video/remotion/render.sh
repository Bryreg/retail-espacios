#!/usr/bin/env sh
# Renderiza una composición (por defecto V2-Largo, la de la portada) a out/<id>.mp4.
#   sh render.sh [V2-Largo|V2-Largo-Vertical|V2-Corto|V2-Corto-Vertical|V2-Largo-SinLetras]
# CHROME: el Chromium a usar. En las sesiones en la nube está en /opt/pw-browsers; en otra
# máquina, sin la variable, Remotion baja el suyo.
cd "$(dirname "$0")"
C=${1:-V2-Largo}
if [ -z "$CHROME" ]; then CHROME=$(ls -d /opt/pw-browsers/chromium-*/chrome-linux64/chrome 2>/dev/null | tail -1); fi
npx remotion render "$C" "out/$C.mp4" ${CHROME:+--browser-executable="$CHROME"} --codec=h264 --crf=20
