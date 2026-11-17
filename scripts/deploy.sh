#!/usr/bin/env bash
# Publica o commit atual num ambiente do kairo (ADR 0007, ADR 0019).
# Uso: scripts/deploy.sh <homolog|prod>, pelo `make homolog-deploy` ou pelo `make prod-deploy`.
# Gera a imagem arm64 aqui e a envia por SSH ao script fixo do servidor (deploy/server-deploy.sh),
# que migra com a imagem nova e só então troca o app.
#
# A homologação roda igual da máquina do usuário (root@n8n, pela Tailscale) e do GitHub Actions
# (kairo-deploy). A produção só roda da máquina do usuário, de origin/main, com confirmação:
# só código que já passou pelo PR e pelo CI vai para ela (SPEC-9, ADR 0019).
set -euo pipefail

ENV_NAME="${1:-}"
case "${ENV_NAME}" in
  homolog)
    HOST="${HOMOLOG_HOST:-root@n8n}"
    IMAGE_NAME=kairo
    ;;
  prod)
    HOST="${PROD_HOST:-root@n8n}"
    IMAGE_NAME=kairo-prod
    ;;
  *)
    echo "Uso: scripts/deploy.sh <homolog|prod>" >&2
    exit 1
    ;;
esac
REMOTE="/usr/local/lib/kairo-${ENV_NAME}/deploy"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "A árvore tem mudanças não commitadas: faça commit ou descarte antes do deploy." >&2
  exit 1
fi

TAG="$(git rev-parse --short HEAD)"
IMAGE="${IMAGE_NAME}:${TAG}"

if [[ ${ENV_NAME} == prod ]]; then
  # Antes de gerar a imagem ou abrir SSH: produção só recebe o que está em origin/main.
  git fetch --quiet origin main
  if [[ "$(git rev-parse HEAD)" != "$(git rev-parse origin/main)" ]]; then
    echo "O HEAD ($(git rev-parse --short HEAD)) não é o origin/main ($(git rev-parse --short origin/main)). Produção só recebe o que já está na main: faça o merge do PR e atualize a main." >&2
    exit 1
  fi
  printf 'Publicar %s em produção (%s)? [s/N] ' "${TAG}" "${HOST}"
  read -r answer || answer=""
  if [[ ${answer} != "s" && ${answer} != "sim" ]]; then
    echo "Produção não recebeu nada."
    exit 0
  fi
fi

# O script e o compose.yaml do servidor precisam ser os deste commit (instalados pelo root).
EXPECTED="$(cat deploy/server-deploy.sh "deploy/${ENV_NAME}/compose.yaml" | sha256sum | cut -d' ' -f1)"
if ! INSTALLED="$(ssh "${HOST}" "${REMOTE}" version)"; then
  echo "Não consegui consultar o script de deploy em ${HOST}: rode make ${ENV_NAME}-install." >&2
  exit 1
fi
if [[ ${INSTALLED} != "${EXPECTED}" ]]; then
  echo "O script de deploy ou o compose.yaml do servidor está diferente deste commit: rode make ${ENV_NAME}-install." >&2
  exit 1
fi

echo "==> Gerando ${IMAGE} para linux/arm64"
make --no-print-directory homolog-build

if [[ ${ENV_NAME} == prod ]]; then
  docker tag "kairo:${TAG}" "${IMAGE}"
fi

echo "==> Enviando ${IMAGE} para ${HOST}"
docker save "${IMAGE}" | gzip | ssh "${HOST}" "${REMOTE}" deploy "${TAG}"
