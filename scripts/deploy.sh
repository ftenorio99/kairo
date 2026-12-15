#!/usr/bin/env bash
# Publica o commit atual na homologação do kairo (ADR 0007, ADR 0019).
# Uso: scripts/deploy.sh homolog, pelo `make homolog-deploy`.
# Gera a imagem arm64 aqui e a envia por SSH ao script fixo do servidor (deploy/server-deploy.sh),
# que migra com a imagem nova e só então troca o app.
#
# Roda igual da máquina do usuário (root@n8n, pela Tailscale) e do GitHub Actions (kairo-deploy).
# A produção saiu daqui: ela é publicada pelo `app-publish kairo-prod deploy`, do stoa (ADR 0021).
set -euo pipefail

ENV_NAME="${1:-}"
case "${ENV_NAME}" in
  homolog)
    HOST="${HOMOLOG_HOST:-root@n8n}"
    IMAGE_NAME=kairo
    ;;
  prod)
    echo "A produção é publicada pelo app-publish kairo-prod deploy, do stoa (ADR 0021)." >&2
    exit 1
    ;;
  *)
    echo "Uso: scripts/deploy.sh homolog" >&2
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

echo "==> Enviando ${IMAGE} para ${HOST}"
docker save "${IMAGE}" | gzip | ssh "${HOST}" "${REMOTE}" deploy "${TAG}"
