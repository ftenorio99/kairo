#!/usr/bin/env bash
# Publica o commit atual na homologação (ADR 0007). Uso: make homolog-deploy.
# Gera a imagem arm64 aqui e a envia por SSH ao script fixo do servidor
# (deploy/homolog/server-deploy.sh), que migra com a imagem nova e só então troca o app.
# Roda igual da máquina do usuário (root@n8n, pela Tailscale) e do GitHub Actions (kairo-deploy).
set -euo pipefail

HOST="${HOMOLOG_HOST:-root@n8n}"
REMOTE=/usr/local/lib/kairo-homolog/deploy

if [[ -n "$(git status --porcelain)" ]]; then
  echo "A árvore tem mudanças não commitadas: faça commit ou descarte antes do deploy." >&2
  exit 1
fi

# O script e o compose.yaml do servidor precisam ser os deste commit (instalados pelo root).
EXPECTED="$(cat deploy/homolog/server-deploy.sh deploy/homolog/compose.yaml | sha256sum | cut -d' ' -f1)"
if ! INSTALLED="$(ssh "${HOST}" "${REMOTE}" version)"; then
  echo "Não consegui consultar o script de deploy em ${HOST}: rode make homolog-install." >&2
  exit 1
fi
if [[ ${INSTALLED} != "${EXPECTED}" ]]; then
  echo "O script de deploy ou o compose.yaml do servidor está diferente deste commit: rode make homolog-install." >&2
  exit 1
fi

TAG="$(git rev-parse --short HEAD)"
IMAGE="kairo:${TAG}"

echo "==> Gerando ${IMAGE} para linux/arm64"
make --no-print-directory homolog-build

echo "==> Enviando ${IMAGE} para ${HOST}"
docker save "${IMAGE}" | gzip | ssh "${HOST}" "${REMOTE}" deploy "${TAG}"
