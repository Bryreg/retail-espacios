#!/bin/sh
# Monta los entregables a partir de lo ya compuesto. Uso: sh montar.sh [--sin-video]
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
exec node "$AQUI/montar.cjs" "$@"
