#!/usr/bin/env bash
# Sube el código al servidor y reinicia el servicio. Uso: ./deploy.sh usuario@servidor
set -euo pipefail
HOST="${1:?uso: ./deploy.sh usuario@servidor}"
rsync -az --delete --exclude .git --exclude .env --exclude data/ ./ "$HOST:/opt/tablero/"
ssh "$HOST" 'systemctl restart tablero && systemctl --no-pager --lines=5 status tablero'
