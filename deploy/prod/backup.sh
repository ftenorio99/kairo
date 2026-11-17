#!/usr/bin/env bash
# Backup diário do Postgres de produção do kairo (ADR 0019, SPEC-9). Instalado em
# /usr/local/lib/kairo-prod/backup.sh pelo make prod-install; o timer do systemd roda `run`.
#
# Comandos:
#   run              pg_dump -Fc para kairo-<AAAAMMDD-HHMMSS>.dump, conferido com pg_restore --list.
#                    Só depois de um backup bom apaga os dumps com mais de RETENTION_DAYS dias.
#   verify [arquivo] restaura o dump (o mais recente, sem argumento) num banco temporário do mesmo
#                    Postgres, compara tabelas e migrações com o banco vivo e remove o temporário.
#   status           imprime o dump mais recente e a idade dele; sai com erro sem dump ou com o
#                    mais recente mais velho que MAX_AGE_HOURS.
#
# Os parâmetros vêm de variáveis de ambiente, com o padrão de produção. O teste
# (scripts/test-backup.sh) os sobrescreve para não tocar no banco de produção.
set -euo pipefail

BACKUP_DIR="${BACKUP_DIR:-/var/backups/kairo-prod}"
DB_CONTAINER="${DB_CONTAINER:-kairo-prod-db}"
DB_USER="${DB_USER:-kairo}"
DB_NAME="${DB_NAME:-kairo}"
RETENTION_DAYS="${RETENTION_DAYS:-30}"
MAX_AGE_HOURS="${MAX_AGE_HOURS:-26}"
RESTORE_DB="${RESTORE_DB:-kairo_restore_check}"

# Arquivo temporário do `run`, removido se o script sair antes do mv.
TMP_FILE=""

die() {
  echo "$*" >&2
  exit 1
}

cleanup_tmp() {
  if [[ -n ${TMP_FILE} ]]; then
    rm -f -- "${TMP_FILE}"
  fi
}

# Dump mais recente pela data de modificação, ou vazio se não houver nenhum.
latest_dump() {
  find "${BACKUP_DIR}" -maxdepth 1 -name 'kairo-*.dump' -printf '%T@ %p\n' 2>/dev/null |
    sort -rn | head -n 1 | cut -d' ' -f2- || true
}

run() {
  mkdir -p "${BACKUP_DIR}"
  chmod 700 "${BACKUP_DIR}"

  # Trava: uma segunda execução ao mesmo tempo sai com erro e não faz nada.
  exec 9>"${BACKUP_DIR}/.backup.lock"
  flock -n 9 || die "Já há um backup rodando em ${BACKUP_DIR}: esta execução não fez nada."

  umask 077
  local name
  name="kairo-$(date +%Y%m%d-%H%M%S).dump"
  TMP_FILE="${BACKUP_DIR}/${name}.tmp"
  trap cleanup_tmp EXIT

  if ! docker exec "${DB_CONTAINER}" pg_dump -U "${DB_USER}" -Fc "${DB_NAME}" >"${TMP_FILE}"; then
    die "pg_dump falhou: nada foi gravado e nenhum dump antigo foi apagado."
  fi
  if ! docker exec -i "${DB_CONTAINER}" pg_restore --list <"${TMP_FILE}" >/dev/null; then
    die "O dump não passou em pg_restore --list: descartado, e nenhum dump antigo foi apagado."
  fi

  chmod 600 "${TMP_FILE}"
  mv -- "${TMP_FILE}" "${BACKUP_DIR}/${name}"
  TMP_FILE=""

  # Retenção só depois de um backup bom. -mtime +N apaga com N dias completos e mais um.
  find "${BACKUP_DIR}" -maxdepth 1 -name 'kairo-*.dump' -mtime +"${RETENTION_DAYS}" -delete
  echo "Backup gravado: ${name}"
}

# Roda uma consulta SQL num banco do container e imprime só o resultado.
psql_in() {
  docker exec "${DB_CONTAINER}" psql -U "${DB_USER}" -d "$1" -X -At -v ON_ERROR_STOP=1 -c "$2"
}

table_list() {
  psql_in "$1" "select table_schema || '.' || table_name from information_schema.tables
    where table_schema not in ('pg_catalog', 'information_schema') and table_type = 'BASE TABLE'
    order by 1"
}

migration_count() {
  psql_in "$1" 'select count(*) from drizzle.__drizzle_migrations'
}

drop_restore_db() {
  docker exec "${DB_CONTAINER}" dropdb -U "${DB_USER}" --if-exists "${RESTORE_DB}" >/dev/null 2>&1 || true
}

verify() {
  local file="${1:-}"
  if [[ -z ${file} ]]; then
    file="$(latest_dump)"
    [[ -n ${file} ]] || die "Nenhum dump em ${BACKUP_DIR}."
  fi
  [[ -f ${file} ]] || die "Dump não encontrado: ${file}"

  # O banco temporário sai no fim, também quando algum passo falha.
  trap drop_restore_db EXIT
  drop_restore_db
  docker exec "${DB_CONTAINER}" createdb -U "${DB_USER}" "${RESTORE_DB}" ||
    die "Não consegui criar o banco temporário ${RESTORE_DB}."

  echo "Restaurando $(basename "${file}") em ${RESTORE_DB}..."
  docker exec -i "${DB_CONTAINER}" pg_restore -U "${DB_USER}" -d "${RESTORE_DB}" --no-owner --exit-on-error <"${file}" ||
    die "pg_restore falhou: o dump não restaura."

  local live dumped live_migrations dumped_migrations table rows
  live="$(table_list "${DB_NAME}")"
  dumped="$(table_list "${RESTORE_DB}")"
  live_migrations="$(migration_count "${DB_NAME}")"
  dumped_migrations="$(migration_count "${RESTORE_DB}")"

  echo "Linhas por tabela no dump restaurado (para conferir; não entra na comparação):"
  while IFS= read -r table; do
    [[ -n ${table} ]] || continue
    rows="$(psql_in "${RESTORE_DB}" "select count(*) from \"${table%%.*}\".\"${table#*.}\"")"
    echo "  ${table}: ${rows}"
  done <<<"${dumped}"

  local failed=0
  if [[ ${live} != "${dumped}" ]]; then
    echo "Tabelas diferentes entre o banco vivo e o dump (< banco vivo, > dump):" >&2
    diff <(printf '%s\n' "${live}") <(printf '%s\n' "${dumped}") >&2 || true
    failed=1
  fi
  if [[ ${live_migrations} != "${dumped_migrations}" ]]; then
    echo "Migrações diferentes: banco vivo ${live_migrations}, dump ${dumped_migrations}." >&2
    failed=1
  fi
  if ((failed)); then
    die "verify falhou: o dump não corresponde ao banco vivo."
  fi
  echo "verify ok: $(basename "${file}") restaura e bate com o banco vivo (tabelas e migrações)."
}

status() {
  local file now mtime age_hours
  file="$(latest_dump)"
  [[ -n ${file} ]] || die "Nenhum dump em ${BACKUP_DIR}."
  now="$(date +%s)"
  mtime="$(stat -c %Y "${file}")"
  age_hours=$(((now - mtime) / 3600))
  echo "Dump mais recente: $(basename "${file}"), com ${age_hours} h."
  if ((now - mtime > MAX_AGE_HOURS * 3600)); then
    die "O dump mais recente tem mais de ${MAX_AGE_HOURS} h: o backup não está rodando."
  fi
}

case "${1:-}" in
  run)
    [[ $# -eq 1 ]] || die "Uso: backup.sh run"
    run
    ;;
  verify)
    [[ $# -le 2 ]] || die "Uso: backup.sh verify [arquivo]"
    verify "${2:-}"
    ;;
  status)
    [[ $# -eq 1 ]] || die "Uso: backup.sh status"
    status
    ;;
  *) die "Uso: backup.sh run | verify [arquivo] | status" ;;
esac
