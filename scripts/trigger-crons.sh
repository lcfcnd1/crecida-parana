#!/usr/bin/env bash
# Dispara las 4 tareas de cron en producción (una invocación Worker por tarea).
# Uso: CRON_TRIGGER_TOKEN=... ./scripts/trigger-crons.sh https://crecida-parana.example.workers.dev
set -euo pipefail

BASE_URL="${1:?Falta URL base, ej. https://crecida-parana.lcfcndw.workers.dev}"
TOKEN="${CRON_TRIGGER_TOKEN:?Definí CRON_TRIGGER_TOKEN en el entorno (no lo imprimas)}"

BASE_URL="${BASE_URL%/}"
TASKS=(ina-alturas ina-pronostico clima-represas noticias)

for task in "${TASKS[@]}"; do
  echo "→ POST /__cron/${task}"
  http_code=$(curl -sS -o /tmp/cron-trigger-body.json -w '%{http_code}' \
    -X POST "${BASE_URL}/__cron/${task}" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Accept: application/json")
  echo "HTTP ${http_code}"
  cat /tmp/cron-trigger-body.json
  echo
  if [[ "${http_code}" -ge 400 ]]; then
    exit 1
  fi
  sleep 2
done