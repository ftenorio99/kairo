#!/usr/bin/env bash
# Teste de integração do backup da produção (deploy/prod/backup.sh, SPEC-9: CA7 a CA12).
# Sobe um Postgres 19 descartável na máquina local, aplica as migrações, insere uma tarefa e
# exercita run, retenção, falha, verify, status e execuções simultâneas. Cada passo imprime
# `ok` ou `FALHOU`, e o script sai com erro se algum falhar. Uso: make backup-test (precisa do Docker).
#
# Usa um container, um diretório e um banco próprios, passados ao backup.sh por variável: nada
# disso toca no ambiente de produção (SPEC-9, "Riscos e dúvidas").
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP="${ROOT}/deploy/prod/backup.sh"
CT="kairo-backup-test-$$"
WORK="$(mktemp -d)"
BDIR="${WORK}/backups"
FAILED=0

cleanup() {
  docker rm -f "${CT}" >/dev/null 2>&1 || true
  rm -rf -- "${WORK}"
}
trap cleanup EXIT

ok() { echo "ok: $1"; }
falhou() {
  echo "FALHOU: $1"
  FAILED=1
}

# check <descrição> <comando...>: o comando tem de sair com 0. A saída fica em $WORK/out.
check() {
  local desc="$1"
  shift
  if "$@" >"${WORK}/out" 2>&1; then
    ok "${desc}"
  else
    falhou "${desc}"
    sed 's/^/    /' "${WORK}/out" | tail -n 8
  fi
}

# check_fail <descrição> <comando...>: o comando tem de sair com erro. A saída fica em $WORK/out.
check_fail() {
  local desc="$1"
  shift
  if "$@" >"${WORK}/out" 2>&1; then
    falhou "${desc} (saiu com 0)"
    sed 's/^/    /' "${WORK}/out" | tail -n 8
  else
    ok "${desc}"
  fi
}

bk() {
  BACKUP_DIR="${BDIR}" DB_CONTAINER="${CT}" DB_USER=kairo DB_NAME=kairo \
    RESTORE_DB=kairo_restore_check "${BACKUP}" "$@"
}

psql_test() {
  docker exec "${CT}" psql -U kairo -d "$1" -X -At -v ON_ERROR_STOP=1 -c "$2"
}

wait_db() {
  local _
  for _ in $(seq 60); do
    docker exec "${CT}" pg_isready -h 127.0.0.1 -U kairo -d kairo >/dev/null 2>&1 && return 0
    sleep 1
  done
  return 1
}

pg19() {
  psql_test kairo 'show server_version' | grep -q '^19\.'
}

restore_db_exists() {
  psql_test kairo "select 1 from pg_database where datname = 'kairo_restore_check'" | grep -q 1
}

restore_db_absent() {
  ! restore_db_exists
}

# Dumps da pasta de backups, um por linha, em ordem alfabética.
dumps() {
  find "${BDIR}" -maxdepth 1 -name 'kairo-*.dump' 2>/dev/null | sort
}

latest_dump() {
  find "${BDIR}" -maxdepth 1 -name 'kairo-*.dump' -printf '%T@ %p\n' | sort -rn | head -n 1 | cut -d' ' -f2-
}

# Cria um dump de teste com a data de modificação de N dias atrás (touch -d).
old_dump() {
  local name="$1" days="$2"
  cp -- "${DUMP_TEMPLATE}" "${BDIR}/${name}"
  touch -d "${days} days ago" "${BDIR}/${name}"
}

corrupt() {
  local size
  size="$(stat -c %s "$1")"
  dd if=/dev/urandom of="$1" bs=1 seek=$((size / 2)) count=64 conv=notrunc status=none
}

echo "==> Subindo Postgres 19 descartável (${CT})"
if ! docker run -d --name "${CT}" -e POSTGRES_USER=kairo -e POSTGRES_PASSWORD=teste \
  -e POSTGRES_DB=kairo -p 127.0.0.1::5432 postgres:19.0-alpine >/dev/null; then
  echo "FALHOU: subir o container do Postgres 19" >&2
  exit 1
fi
if ! wait_db; then
  echo "FALHOU: o Postgres 19 não ficou pronto em 60 s" >&2
  docker logs "${CT}" 2>&1 | tail -n 20 >&2
  exit 1
fi
check "o banco é Postgres 19" pg19

PORT="$(docker port "${CT}" 5432/tcp | head -n 1 | awk -F: '{print $NF}')"
check "aplicar migrações (pnpm db:migrate)" \
  env DATABASE_URL="postgres://kairo:teste@127.0.0.1:${PORT}/kairo" pnpm -C "${ROOT}" db:migrate
check "inserir uma tarefa de teste" psql_test kairo "
  insert into \"user\" (id, name, email) values ('teste-backup', 'Teste', 'teste-backup@example.invalid');
  insert into task (id, user_id, title) values ('tarefa-backup', 'teste-backup', 'Tarefa do teste de backup');
"

echo "==> CA7: run e conferência do arquivo"
check "run gera o dump" bk run
DUMP="$(latest_dump)"
check "nome no formato kairo-AAAAMMDD-HHMMSS.dump" bash -c '[[ $(basename "$1") =~ ^kairo-[0-9]{8}-[0-9]{6}\.dump$ ]]' _ "${DUMP}"
check "arquivo com permissão 600" test "$(stat -c %a "${DUMP}")" = 600
check "diretório de backups com permissão 700" test "$(stat -c %a "${BDIR}")" = 700
check "pg_restore --list termina sem erro" bash -c 'docker exec -i "$1" pg_restore --list <"$2" >/dev/null' _ "${CT}" "${DUMP}"
check "nenhum arquivo .tmp sobrou" bash -c '[[ -z $(find "$1" -name "*.tmp") ]]' _ "${BDIR}"
DUMP_TEMPLATE="${WORK}/modelo.dump"
cp -- "${DUMP}" "${DUMP_TEMPLATE}"

echo "==> CA8: retenção de 30 dias"
old_dump kairo-20200101-000029.dump 29
old_dump kairo-20200101-000030.dump 30
old_dump kairo-20200101-000031.dump 31
check "run bom com dumps de 29, 30 e 31 dias" bk run
check "dump de 29 dias fica" test -f "${BDIR}/kairo-20200101-000029.dump"
check "dump de 30 dias exatos fica" test -f "${BDIR}/kairo-20200101-000030.dump"
check "dump de 31 dias é apagado" test ! -e "${BDIR}/kairo-20200101-000031.dump"

echo "==> CA8: falha com o banco parado não apaga nada"
old_dump kairo-20200101-000032.dump 31
docker stop "${CT}" >/dev/null
check_fail "run com o banco parado sai com erro" bk run
check "run com o banco parado não apaga dump antigo" test -f "${BDIR}/kairo-20200101-000032.dump"
check "run com o banco parado não deixa arquivo parcial" bash -c '[[ -z $(find "$1" -name "*.tmp") ]]' _ "${BDIR}"
docker start "${CT}" >/dev/null
check "banco volta depois do restart" wait_db

echo "==> CA9 e CA10: verify"
DUMP="$(latest_dump)"
bk verify "${DUMP}" >"${WORK}/verify.out" 2>&1
if [[ $? -eq 0 ]]; then
  ok "verify do dump bom termina com sucesso"
else
  falhou "verify do dump bom termina com sucesso"
  sed 's/^/    /' "${WORK}/verify.out" | tail -n 8
fi
check "verify imprime a tarefa inserida (public.task: 1)" grep -q 'public.task: 1' "${WORK}/verify.out"
check "banco temporário removido depois do verify bom" restore_db_absent
cp -- "${DUMP}" "${WORK}/corrompido.dump"
corrupt "${WORK}/corrompido.dump"
check_fail "verify do dump corrompido sai com erro" bk verify "${WORK}/corrompido.dump"
check "banco temporário removido depois do verify corrompido" restore_db_absent

psql_test kairo 'create table tabela_depois_do_backup (id int)' >/dev/null
if bk verify "${DUMP}" >"${WORK}/tabela.out" 2>&1; then
  falhou "verify com tabela criada depois do backup sai com erro (saiu com 0)"
else
  ok "verify com tabela criada depois do backup sai com erro"
fi
check "verify aponta a tabela que o banco vivo tem a mais" grep -q 'tabela_depois_do_backup' "${WORK}/tabela.out"
psql_test kairo 'drop table tabela_depois_do_backup' >/dev/null

psql_test kairo "insert into drizzle.__drizzle_migrations (hash, created_at) values ('migracao-de-teste', 0)" >/dev/null
if bk verify "${DUMP}" >"${WORK}/migracao.out" 2>&1; then
  falhou "verify com migração aplicada depois do backup sai com erro (saiu com 0)"
else
  ok "verify com migração aplicada depois do backup sai com erro"
fi
check "verify diz que o número de migrações difere" grep -q 'Migrações diferentes' "${WORK}/migracao.out"
psql_test kairo "delete from drizzle.__drizzle_migrations where hash = 'migracao-de-teste'" >/dev/null

echo "==> CA11: status"
check "status com dump recente sai com 0" bk status
find "${BDIR}" -maxdepth 1 -name 'kairo-*.dump' -exec touch -d '27 hours ago' {} +
check_fail "status com o dump mais recente de mais de 26 h sai com erro" bk status
mkdir -p "${WORK}/vazio"
check_fail "status sem nenhum dump sai com erro" env BACKUP_DIR="${WORK}/vazio" "${BACKUP}" status
find "${BDIR}" -maxdepth 1 -name 'kairo-*.dump' -exec touch {} +

echo "==> CA12: duas execuções simultâneas"
dumps >"${WORK}/antes.txt"
bk run >"${WORK}/a.out" 2>&1 &
PID_A=$!
bk run >"${WORK}/b.out" 2>&1 &
PID_B=$!
wait "${PID_A}"
RC_A=$?
wait "${PID_B}"
RC_B=$?
if { [[ ${RC_A} -eq 0 && ${RC_B} -ne 0 ]] || [[ ${RC_A} -ne 0 && ${RC_B} -eq 0 ]]; }; then
  ok "uma execução conclui e a outra sai com erro"
  if [[ ${RC_A} -ne 0 ]]; then LOSER_LOG="${WORK}/a.out"; else LOSER_LOG="${WORK}/b.out"; fi
  check "a execução que perdeu diz que já há um backup" grep -q 'Já há um backup rodando' "${LOSER_LOG}"
else
  falhou "uma execução conclui e a outra sai com erro (saídas ${RC_A} e ${RC_B})"
fi
dumps >"${WORK}/depois.txt"
check "o diretório ganha só um dump novo" test "$(comm -13 "${WORK}/antes.txt" "${WORK}/depois.txt" | wc -l)" -eq 1
check "nenhum arquivo .tmp sobrou depois das duas execuções" bash -c '[[ -z $(find "$1" -name "*.tmp") ]]' _ "${BDIR}"

echo
if [[ ${FAILED} -ne 0 ]]; then
  echo "Teste de backup: houve falhas."
  exit 1
fi
echo "Teste de backup: todos os passos ok."
