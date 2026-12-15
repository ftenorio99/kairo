#!/usr/bin/env bash
# Instala no servidor, para a homologação, o script de deploy, o compose.yaml e o env.conf
# (SPEC-44, ADR 0019). Roda como root, pelo `make homolog-install`, que copia os arquivos para uma
# pasta temporária. É idempotente.
#
# Uso: install.sh homolog [arquivo .pub da chave de deploy]
#
# A homologação também instala o usuário kairo-deploy, usado pelo GitHub Actions. A produção
# saiu daqui: ela é instalada pelo `app-publish kairo-prod install`, do stoa (ADR 0021), e o
# backup diário dela pelo `make prod-backup-install`.
set -euo pipefail

ENV_NAME="${1:-}"
PUBKEY_FILE="${2:-}"
SRC="$(cd "$(dirname "$0")" && pwd)"
DEPLOY_USER=kairo-deploy

die() {
  echo "$*" >&2
  exit 1
}

case "${ENV_NAME}" in
  homolog) IMAGE_NAME=kairo ;;
  prod) die "A produção é instalada pelo app-publish kairo-prod install, do stoa (ADR 0021); o backup, pelo make prod-backup-install." ;;
  *) die "Uso: install.sh homolog [arquivo .pub da chave de deploy]" ;;
esac

[[ ${EUID} -eq 0 ]] || die "Rode como root."

LIB="/usr/local/lib/kairo-${ENV_NAME}"
DIR="/opt/kairo-${ENV_NAME}"

echo "==> Script de deploy, compose.yaml e env.conf (${ENV_NAME})"
install -d -m 755 -o root -g root "${LIB}" "${DIR}"
install -m 755 -o root -g root "${SRC}/server-deploy.sh" "${LIB}/deploy"
install -m 644 -o root -g root "${SRC}/compose.yaml" "${DIR}/compose.yaml"
printf '%s\n' \
  "KAIRO_ENV=${ENV_NAME}" \
  "DIR=${DIR}" \
  "IMAGE_NAME=${IMAGE_NAME}" \
  "SERVICE=app" >"${LIB}/env.conf"
chown root:root "${LIB}/env.conf"
chmod 644 "${LIB}/env.conf"

if [[ ${ENV_NAME} == homolog ]]; then
  echo "==> Usuário ${DEPLOY_USER}"
  if ! id -u "${DEPLOY_USER}" >/dev/null 2>&1; then
    useradd --system --create-home --shell /bin/sh "${DEPLOY_USER}"
  fi
  # Sem senha (`*`), mas sem conta bloqueada, para o login por chave funcionar.
  usermod -p '*' "${DEPLOY_USER}"
  # Fora do grupo docker, que daria poder de root: o Docker só é usado pelo script, via sudo.
  if id -nG "${DEPLOY_USER}" | tr ' ' '\n' | grep -qx docker; then
    gpasswd -d "${DEPLOY_USER}" docker >/dev/null
  fi

  SUDOERS="$(mktemp)"
  trap 'rm -f "${SUDOERS}"' EXIT
  echo "${DEPLOY_USER} ALL=(root) NOPASSWD: ${LIB}/deploy" >"${SUDOERS}"
  visudo -cqf "${SUDOERS}" || die "O sudoers gerado é inválido; nada foi gravado."
  install -m 440 -o root -g root "${SUDOERS}" "/etc/sudoers.d/${DEPLOY_USER}"

  if [[ -n ${PUBKEY_FILE} ]]; then
    echo "==> Chave de deploy"
    [[ $(wc -l <"${PUBKEY_FILE}") -le 1 ]] && grep -qE '^ssh-ed25519 [A-Za-z0-9+/=]+( .*)?$' "${PUBKEY_FILE}" ||
      die "A chave precisa ser uma única linha ssh-ed25519."
    HOME_DIR="$(getent passwd "${DEPLOY_USER}" | cut -d: -f6)"
    # Dono root: o kairo-deploy não consegue trocar a própria chave nem as restrições.
    install -d -m 755 -o root -g root "${HOME_DIR}/.ssh"
    echo "restrict,command=\"${LIB}/deploy\" $(cat "${PUBKEY_FILE}")" >"${HOME_DIR}/.ssh/authorized_keys"
    chown root:root "${HOME_DIR}/.ssh/authorized_keys"
    chmod 644 "${HOME_DIR}/.ssh/authorized_keys"
  fi
fi

echo "Instalado (${ENV_NAME}). Versão: $("${LIB}/deploy" version)"
