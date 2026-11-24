# Dónde está cada cosa. Todo se puede pisar desde afuera con variables de entorno.
_AQUI="$(cd "$(dirname "$0")" && pwd)"
export VIDEO_RAIZ="${VIDEO_RAIZ:-$(cd "$_AQUI/../../../.." && pwd)}"  # el repositorio de la app (backend/ + frontend/dist + frontend/e2e/app_e2e.py)
# Carpeta de trabajo (cuadros, tmp, entrega): pesa cerca de 2 GB, así que va FUERA del repositorio.
export VIDEO_DIR="${VIDEO_DIR:-${TMPDIR:-/tmp}/recabra-video}"
mkdir -p "$VIDEO_DIR"
export VIDEO_TMP="${VIDEO_TMP:-$VIDEO_DIR/tmp}"            # base descartable, log del servidor y la sesión fundada
export VIDEO_PUERTO="${VIDEO_PUERTO:-8941}"
export VIDEO_ESCENAS="${VIDEO_ESCENAS:-$_AQUI/escenas.json}"  # ← EL archivo que se toca para regrabar
export PYTHON="${PYTHON:-python3}"   # el Python (3.11) con las dependencias del backend
export VIDEO_NODE_MODULES="${VIDEO_NODE_MODULES:-$VIDEO_RAIZ/frontend/node_modules}"
export VIDEO_CHROMIUM="${VIDEO_CHROMIUM:-/opt/pw-browsers/chromium-1243/chrome-linux64/chrome}"
export VIDEO_OPERADORA="${VIDEO_OPERADORA:-operadora@recabra.example}"
# El secreto firma los tokens de la base DESCARTABLE del video (nunca es el de Render).
export VIDEO_JWT="${VIDEO_JWT:-video-solo-para-la-base-descartable-de-la-grabacion-xxxxxxxxxxxxxxxx}"
export TZ=America/Bogota
