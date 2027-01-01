#!/bin/bash
# Arma el prototipo y corre la revisión. Rehecho el 23 dic 2026, después de perder el disco: lo esencial del todo.sh de antes.
# Necesita playwright (NODE_PATH) y axe-core 4.11.4, la versión del frontend (AXE=ruta a axe.min.js; por defecto, la del scratchpad).
set -e
cd "$(dirname "$0")"
export NODE_PATH=${NODE_PATH:-/opt/node22/lib/node_modules}
python3 construir.py
node revisar.js | tee revisar.out | tail -3
if [ -f ronda16.js ]; then node ronda16.js | tee ronda16.out | tail -2; fi
if [ -f comparar16.js ]; then node comparar16.js antes > comparar16.out && node comparar16.js despues >> comparar16.out && python3 comparar16.py >> comparar16.out; fi
if [ -f ronda17.js ]; then node ronda17.js | tee ronda17.out | tail -2; fi
if [ -f comparar17.js ]; then node comparar17.js antes > comparar17.out && node comparar17.js despues >> comparar17.out && python3 comparar17.py >> comparar17.out; fi
if [ -f ronda18.js ]; then node ronda18.js | tee ronda18.out | tail -2; fi
if [ -f comparar18.js ]; then node comparar18.js antes > comparar18.out && node comparar18.js despues >> comparar18.out && python3 comparar18.py >> comparar18.out; fi
if [ -f ronda19.js ]; then node ronda19.js | tee ronda19.out | tail -2; python3 comparar19.py >> ronda19.out; fi
if [ -f ronda20.js ]; then node ronda20.js | tee ronda20.out | tail -2; python3 comparar20.py >> ronda20.out; fi
if [ -f ronda21.js ]; then node ronda21.js | tee ronda21.out | tail -2; python3 comparar21.py >> ronda21.out; fi
echo FIN
