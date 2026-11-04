#!/usr/bin/env bash
# Publica o commit atual na homologação (ADR 0007). Uso: make homolog-deploy.
# Gera a imagem arm64 aqui, envia por SSH, migra com a imagem nova e só então troca o app.
set -euo pipefail

HOST="${HOMOLOG_HOST:-root@n8n}"
DIR="${HOMOLOG_DIR:-/opt/kairo-homolog}"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "A árvore tem mudanças não commitadas: faça commit ou descarte antes do deploy." >&2
  exit 1
fi

if ! ssh "${HOST}" test -f "${DIR}/.env"; then
  echo "Falta ${DIR}/.env em ${HOST}: crie a partir de deploy/homolog/.env.example (veja o README)." >&2
  exit 1
fi

TAG="$(git rev-parse --short HEAD)"
IMAGE="kairo:${TAG}"

echo "==> Gerando ${IMAGE} para linux/arm64"
make --no-print-directory homolog-build

echo "==> Enviando ${IMAGE} para ${HOST}"
docker save "${IMAGE}" | gzip | ssh "${HOST}" 'gunzip | docker load'
scp -q deploy/homolog/compose.yaml "${HOST}:${DIR}/compose.yaml"

echo "==> Migrando e trocando o app"
# shellcheck disable=SC2087 # as variáveis locais são expandidas de propósito
ssh "${HOST}" bash -s <<REMOTE
set -euo pipefail
cd "${DIR}"
# Migrações com a imagem nova. Se falharem, o app anterior continua no ar.
# O stdin fica em /dev/null: este script chega pelo stdin do ssh, e o compose o consumiria.
if ! KAIRO_TAG="${TAG}" docker compose run -T --rm migrate </dev/null; then
  echo "Migrações falharam: o app continua na versão anterior." >&2
  exit 1
fi

if grep -q '^KAIRO_TAG=' .env; then
  sed -i 's/^KAIRO_TAG=.*/KAIRO_TAG=${TAG}/' .env
else
  echo 'KAIRO_TAG=${TAG}' >> .env
fi

if ! docker compose up -d --wait --wait-timeout 60 app </dev/null; then
  echo "O app ${IMAGE} não ficou saudável em 60 s. Últimas linhas do log:" >&2
  docker compose logs --tail 50 app >&2
  exit 1
fi

# Guarda só as duas imagens kairo mais recentes; as em uso não são apagadas.
docker images kairo --format '{{.Tag}}' | tail -n +3 | xargs -r -I{} docker rmi "kairo:{}" >/dev/null 2>&1 || true
echo "Homologação no ar com ${IMAGE}."
REMOTE
