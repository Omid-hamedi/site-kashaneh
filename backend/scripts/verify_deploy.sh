#!/usr/bin/env bash
set -euo pipefail

# Stage 10 pre-deploy and post-deploy verification script for Kashaneh Backend.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ROOT_DIR="$(cd "${BACKEND_DIR}/.." && pwd)"
HEALTH_URL="${HEALTH_URL:-http://localhost:8000/api/v1/health/}"

cd "${BACKEND_DIR}"

if [ ! -f ".env" ]; then
  echo "ERROR: .env file not found in ${BACKEND_DIR}. Copy .env.prod.example (for production) or .env.example to .env first." >&2
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "${BACKEND_DIR}/.env"
set +a

if [ -z "${COMPOSE_FILE:-}" ]; then
  if [ "${DJANGO_ENV:-development}" = "production" ] && [ -f "${ROOT_DIR}/docker-compose.prod.yml" ]; then
    COMPOSE_FILE="${ROOT_DIR}/docker-compose.prod.yml"
  else
    COMPOSE_FILE="${BACKEND_DIR}/docker-compose.yml"
  fi
fi

compose_cmd() {
  docker compose --env-file "${BACKEND_DIR}/.env" -f "${COMPOSE_FILE}" "$@"
}

echo "[1/6] Checking Python compilation and standard unit tests..."
python3 -m compileall -q .
python3 -m unittest discover -s tests -t . -v

if command -v docker >/dev/null 2>&1 && compose_cmd ps --status running web >/dev/null 2>&1; then
  echo "[2/6] Inspecting running container statuses (${COMPOSE_FILE})..."
  compose_cmd ps

  echo "[3/6] Running Django system checks inside web container..."
  if [ "${DJANGO_ENV:-development}" = "production" ]; then
    compose_cmd exec -T web python manage.py check --deploy --settings=config.settings.prod
  else
    compose_cmd exec -T web python manage.py check
  fi

  echo "[4/6] Checking pending migrations..."
  compose_cmd exec -T web python manage.py migrate --check

  echo "[5/6] Running pytest integration suite and ruff lint..."
  compose_cmd exec -T web ruff check .
  compose_cmd exec -T web pytest

  echo "[6/6] Verifying live health endpoint (${HEALTH_URL})..."
  curl -fsS "${HEALTH_URL}"
  echo ""
else
  echo "[2/6] Running local Django/ruff/pytest checks when installed..."
  if command -v ruff >/dev/null 2>&1; then
    ruff check .
  fi
  if command -v pytest >/dev/null 2>&1; then
    pytest
  fi
  echo "Note: Docker web container is not running; skipped container status, migration, and live HTTP check."
fi

echo "Deployment verification checks completed."
