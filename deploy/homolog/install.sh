#!/usr/bin/env bash
# Instala no servidor o script de deploy, o compose.yaml e o usuário kairo-deploy (SPEC-44).
# Roda como root, pelo `make homolog-install`, que copia esta pasta para o servidor.
# É idempotente. Uso: install.sh [arquivo .pub da chave de deploy]
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
LIB=/usr/local/lib/kairo-homolog
DIR=/opt/kairo-homolog
DEPLOY_USER=kairo-deploy
PUBKEY_FILE="${1:-}"

die() {
  echo "$*" >&2
  exit 1
}

[[ ${EUID} -eq 0 ]] || die "Rode como root."

echo "==> Script de deploy e compose.yaml"
install -d -m 755 -o root -g root "${LIB}" "${DIR}"
install -m 755 -o root -g root "${SRC}/server-deploy.sh" "${LIB}/deploy"
install -m 644 -o root -g root "${SRC}/compose.yaml" "${DIR}/compose.yaml"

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

echo "Instalado. Versão: $("${LIB}/deploy" version)"
