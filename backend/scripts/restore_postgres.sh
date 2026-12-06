#!/usr/bin/env bash
set -euo pipefail

# PostgreSQL-only restore script supporting both .sql.gz.enc (AES-256) and .sql.gz files.
# Optional second flag: --verify-schema to run post-restore table sanity check.

if [ "$#" -lt 1 ]; then
  echo "Usage: $0 <path-to-backup.sql.gz|path-to-backup.sql.gz.enc> [--verify-schema]" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ROOT_DIR="$(cd "${BACKEND_DIR}/.." && pwd)"

if [ -f "${BACKEND_DIR}/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${BACKEND_DIR}/.env"
  set +a
fi

BACKUP_FILE="$1"
VERIFY_SCHEMA="${2:-}"
if [ ! -f "${BACKUP_FILE}" ] || [ ! -s "${BACKUP_FILE}" ]; then
  echo "Backup file missing or empty: ${BACKUP_FILE}" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-/var/backups/kashaneh}"
LOG_FILE="${BACKUP_DIR}/backup.log"
DB_USER="${POSTGRES_USER:-kashaneh_user}"
DB_NAME="${POSTGRES_DB:-kashaneh_db}"
DJANGO_ENV_VAL="${DJANGO_ENV:-development}"

if [ -z "${COMPOSE_FILE:-}" ]; then
  if [ "${DJANGO_ENV_VAL}" = "production" ] && [ -f "${ROOT_DIR}/docker-compose.prod.yml" ]; then
    COMPOSE_FILE="${ROOT_DIR}/docker-compose.prod.yml"
  else
    COMPOSE_FILE="${BACKEND_DIR}/docker-compose.yml"
  fi
fi

compose_cmd() {
  if [ -f "${BACKEND_DIR}/.env" ]; then
    docker compose --env-file "${BACKEND_DIR}/.env" -f "${COMPOSE_FILE}" "$@"
  else
    docker compose -f "${COMPOSE_FILE}" "$@"
  fi
}

log_msg() {
  local msg="$1"
  if [ -d "${BACKUP_DIR}" ] && [ -w "${BACKUP_DIR}" ]; then
    touch "${LOG_FILE}" && chmod 600 "${LOG_FILE}" || true
    printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${msg}" | tee -a "${LOG_FILE}"
  else
    printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "${msg}"
  fi
}

if [[ "${BACKUP_FILE}" == *.enc ]]; then
  ENC_KEY="${BACKUP_ENCRYPTION_KEY:-}"
  if [ -z "${ENC_KEY}" ] || [[ "${ENC_KEY}" == CHANGE_ME* ]]; then
    log_msg "ERROR: Valid BACKUP_ENCRYPTION_KEY is required to decrypt ${BACKUP_FILE}."
    exit 1
  fi
  export KASHANEH_BACKUP_PASS="${ENC_KEY}"
  openssl enc -d -aes-256-cbc -pbkdf2 -iter 100000 -pass env:KASHANEH_BACKUP_PASS -in "${BACKUP_FILE}" \
    | gunzip -c \
    | compose_cmd exec -T db psql -v ON_ERROR_STOP=1 -U "${DB_USER}" -d "${DB_NAME}"
  unset KASHANEH_BACKUP_PASS
else
  gunzip -c "${BACKUP_FILE}" \
    | compose_cmd exec -T db psql -v ON_ERROR_STOP=1 -U "${DB_USER}" -d "${DB_NAME}"
fi

if [ "${VERIFY_SCHEMA}" = "--verify-schema" ]; then
  TABLE_COUNT="$(compose_cmd exec -T db psql -t -A -U "${DB_USER}" -d "${DB_NAME}" -c "SELECT count(*) FROM information_schema.tables WHERE table_schema='public';")"
  log_msg "SCHEMA_VERIFY: public_tables=${TABLE_COUNT}"
fi

log_msg "SUCCESS: Restore completed from ${BACKUP_FILE} (compose=${COMPOSE_FILE})."
