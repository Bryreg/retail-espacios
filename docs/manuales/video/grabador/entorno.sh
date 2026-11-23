# Dónde está cada cosa. Todo se puede pisar desde afuera con variables de entorno.
_AQUI="$(cd "$(dirname "$0")" && pwd)"
_S="$(cd "$_AQUI/../.." && pwd)"
export VIDEO_DIR="${VIDEO_DIR:-$_S/video}"                 # carpeta de trabajo y entregables
export VIDEO_RAIZ="${VIDEO_RAIZ:-$_S/lz-v}"                # worktree de la app (backend/ + frontend/dist)
export VIDEO_TMP="${VIDEO_TMP:-$VIDEO_DIR/tmp}"            # base descartable y log del servidor
export VIDEO_PUERTO="${VIDEO_PUERTO:-8815}"
export VIDEO_ESCENAS="${VIDEO_ESCENAS:-$_AQUI/escenas.json}"  # ← EL archivo que se toca para regrabar
export PYTHON="${PYTHON:-$_S/venv/bin/python}"
export VIDEO_NODE_MODULES="${VIDEO_NODE_MODULES:-/home/user/retail-espacios/frontend/node_modules}"
export VIDEO_CHROMIUM="${VIDEO_CHROMIUM:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}"
export TZ=America/Bogota
