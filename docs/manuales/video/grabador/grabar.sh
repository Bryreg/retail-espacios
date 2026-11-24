#!/bin/sh
# Graba (node grabar.cjs con el entorno puesto). Uso: sh grabar.sh [--solo escena,escena]
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
exec node "$AQUI/grabar.cjs" "$@"
