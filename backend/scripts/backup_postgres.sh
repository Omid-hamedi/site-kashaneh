#!/usr/bin/env bash
set -euo pipefail

# PostgreSQL-only encrypted/compressed backup script.
# IMPORTANT: Permanently purged property media in private_media/ is NEVER archived
# here so permanent physical deletion guarantees remain intact.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$(cd "${SCRIPT_DIR}/.." && pwd)"
ROOT_DIR="$(cd "${BACKEND_DIR}/.." && pwd)"

if [ -f "${BACKEND_DIR}/.env" ]; then
  set -a
  # shellcheck disable=SC1091
  source "${BACKEND_DIR}/.env"
  set +a
fi

BACKUP_DIR="${BACKUP_DIR:-/var/backups/kashaneh}"
LOG_FILE="${BACKUP_DIR}/backup.log"
RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-14}"
TIMESTAMP="$(date -u +%Y%m%dT%H%M%SZ)"
DB_USER="${POSTGRES_USER:-kashaneh_user}"
DB_NAME="${POSTGRES_DB:-kashaneh_db}"
ENC_KEY="${BACKUP_ENCRYPTION_KEY:-}"
DJANGO_ENV_VAL="${DJANGO_ENV:-development}"

if [ -z "${COMPOSE_FILE:-}" ]; then
  if [ "${DJANGO_ENV_VAL}" = "production" ] && [ -f "${ROOT_DIR}/docker-compose.prod.yml" ]; then
    COMPOSE_FILE="${ROOT_DIR}/docker-compose.prod.yml"
  else
    COMPOSE_FILE="${BACKEND_DIR}/docker-compose.yml"
  fi
fi

mkdir -p "${BACKUP_DIR}"
chmod 700 "${BACKUP_DIR}" || true
touch "${LOG_FILE}"
chmod 600 "${LOG_FILE}" || true

log_msg() {
  printf '[%s] %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$1" | tee -a "${LOG_FILE}"
}

compose_cmd() {
  if [ -f "${BACKEND_DIR}/.env" ]; then
    docker compose --env-file "${BACKEND_DIR}/.env" -f "${COMPOSE_FILE}" "$@"
  else
    docker compose -f "${COMPOSE_FILE}" "$@"
  fi
}

is_valid_key() {
  local key="$1"
  [ -n "${key}" ] && [[ "${key}" != CHANGE_ME* ]] && [ "${#key}" -ge 16 ]
}

trap 'log_msg "ERROR: Backup failed at step line ${LINENO} (compose=${COMPOSE_FILE})."' ERR

if is_valid_key "${ENC_KEY}"; then
  TARGET_FILE="${BACKUP_DIR}/kashaneh_db_${TIMESTAMP}.sql.gz.enc"
  export KASHANEH_BACKUP_PASS="${ENC_KEY}"
  compose_cmd exec -T db \
    pg_dump -U "${DB_USER}" "${DB_NAME}" \
    | gzip -9 \
    | openssl enc -aes-256-cbc -pbkdf2 -iter 100000 -salt -pass env:KASHANEH_BACKUP_PASS -out "${TARGET_FILE}"
  unset KASHANEH_BACKUP_PASS
  chmod 600 "${TARGET_FILE}"
else
  if [ "${DJANGO_ENV_VAL}" = "production" ]; then
    log_msg "ERROR: Valid non-placeholder BACKUP_ENCRYPTION_KEY (min 16 chars) is required in production."
    exit 1
  fi
  log_msg "WARNING: BACKUP_ENCRYPTION_KEY not configured; creating compressed-only backup (.sql.gz)."
  TARGET_FILE="${BACKUP_DIR}/kashaneh_db_${TIMESTAMP}.sql.gz"
  compose_cmd exec -T db \
    pg_dump -U "${DB_USER}" "${DB_NAME}" | gzip -9 > "${TARGET_FILE}"
  chmod 600 "${TARGET_FILE}"
fi

if [ ! -s "${TARGET_FILE}" ]; then
  log_msg "ERROR: Backup output file is empty: ${TARGET_FILE}"
  rm -f "${TARGET_FILE}"
  exit 1
fi

find "${BACKUP_DIR}" -type f \( -name "kashaneh_db_*.sql.gz" -o -name "kashaneh_db_*.sql.gz.enc" \) -mtime +"${RETENTION_DAYS}" -delete
SIZE_BYTES="$(wc -c < "${TARGET_FILE}" | tr -d ' ')"
log_msg "SUCCESS: Backup created (${TARGET_FILE}, bytes=${SIZE_BYTES}, retention_days=${RETENTION_DAYS})."
