#!/bin/sh
# Compone los cuadros y monta los entregables. Uso: sh componer.sh [--solo toma]
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/entorno.sh"
set -e
node "$AQUI/componer.cjs" "$@"
node "$AQUI/montar.cjs"
