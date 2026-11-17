#!/usr/bin/env bash
# Script fixo do servidor para o deploy de um ambiente do kairo (ADR 0007, SPEC-44, ADR 0019).
# Serve à homologação e à produção: o `make homolog-install` e o `make prod-install` o instalam
# em /usr/local/lib/kairo-<ambiente>/deploy, como root, junto com o env.conf daquele ambiente.
#
# Comandos:
#   deploy <tag>  carrega <imagem>:<tag> (docker save | gzip, pelo stdin), migra e troca o app
#   version       imprime o sha256 deste script junto com o compose.yaml instalado
#
# Como kairo-deploy (só na homologação), ele roda como comando forçado do authorized_keys: aceita
# só os dois comandos acima, vindos do SSH_ORIGINAL_COMMAND, e se reexecuta com sudo. Como root
# (deploy manual pela Tailscale, e a produção), lê os argumentos.
set -euo pipefail

# A pasta deste script guarda o env.conf do ambiente: KAIRO_ENV, DIR, IMAGE_NAME e SERVICE.
LIB="$(dirname "$(readlink -f "$0")")"
SELF="${LIB}/deploy"
TAG_RE='^[0-9a-f]{7,12}$'

die() {
  echo "$*" >&2
  exit 1
}

[[ -f ${LIB}/env.conf ]] || die "Falta ${LIB}/env.conf: rode o make de instalação do ambiente."
# shellcheck source=/dev/null
. "${LIB}/env.conf"
[[ -n ${KAIRO_ENV:-} && -n ${DIR:-} && -n ${IMAGE_NAME:-} && -n ${SERVICE:-} ]] ||
  die "O env.conf está incompleto: rode o make de instalação do ambiente de novo."

if [[ ${EUID} -ne 0 ]]; then
  set -f
  read -r -a args <<<"${SSH_ORIGINAL_COMMAND:-}"
  # O cliente manda o caminho completo, que funciona também para o root.
  if [[ ${#args[@]} -gt 0 && ${args[0]} == "${SELF}" ]]; then
    args=("${args[@]:1}")
  fi
  case "${#args[@]}:${args[0]:-}" in
    1:version) exec sudo -n "${SELF}" version ;;
    2:deploy)
      [[ ${args[1]} =~ ${TAG_RE} ]] || die "Tag inválida: use o SHA curto do commit."
      exec sudo -n "${SELF}" deploy "${args[1]}"
      ;;
    *) die "Comando não permitido. Use: deploy <tag> ou version." ;;
  esac
fi

case "${1:-}" in
  version)
    [[ $# -eq 1 ]] || die "Uso: version"
    [[ -f ${DIR}/compose.yaml ]] || die "Falta ${DIR}/compose.yaml: rode o make de instalação do ambiente."
    cat "${SELF}" "${DIR}/compose.yaml" | sha256sum | cut -d' ' -f1
    ;;
  deploy)
    [[ $# -eq 2 && $2 =~ ${TAG_RE} ]] || die "Uso: deploy <tag>, com o SHA curto do commit."
    TAG="$2"
    IMAGE="${IMAGE_NAME}:${TAG}"
    [[ -f ${DIR}/.env ]] || die "Falta ${DIR}/.env: crie a partir do .env.example do ambiente (veja o README)."
    [[ -f ${DIR}/compose.yaml ]] || die "Falta ${DIR}/compose.yaml: rode o make de instalação do ambiente."
    cd "${DIR}"

    echo "==> Carregando ${IMAGE}"
    LOADED="$(gunzip | docker load)" || die "Não consegui carregar a imagem enviada."
    # Só <imagem>:<tag> pode chegar. Qualquer outro nome ou imagem sem tag é removido e o deploy para.
    UNEXPECTED="$(grep '^Loaded image' <<<"${LOADED}" | grep -vFx "Loaded image: ${IMAGE}" || true)"
    if [[ -n ${UNEXPECTED} ]] || ! grep -qFx "Loaded image: ${IMAGE}" <<<"${LOADED}"; then
      echo "O envio trouxe imagens além de ${IMAGE}; nada foi trocado:" >&2
      echo "${UNEXPECTED}" >&2
      sed -E 's/^Loaded image( ID)?: //' <<<"${UNEXPECTED}" | xargs -r docker rmi >/dev/null 2>&1 || true
      docker rmi "${IMAGE}" >/dev/null 2>&1 || true
      exit 1
    fi

    echo "==> Migrando e trocando o app"
    # Migrações com a imagem nova. Se falharem, o app anterior continua no ar.
    if ! KAIRO_TAG="${TAG}" docker compose run -T --rm migrate </dev/null; then
      die "Migrações falharam: o app continua na versão anterior."
    fi

    if grep -q '^KAIRO_TAG=' .env; then
      sed -i "s/^KAIRO_TAG=.*/KAIRO_TAG=${TAG}/" .env
    else
      echo "KAIRO_TAG=${TAG}" >>.env
    fi

    if ! docker compose up -d --wait --wait-timeout 60 "${SERVICE}" </dev/null; then
      echo "O app ${IMAGE} não ficou saudável em 60 s. Últimas linhas do log:" >&2
      docker compose logs --tail 50 "${SERVICE}" >&2
      exit 1
    fi

    # Guarda só as duas imagens do próprio nome mais recentes; as em uso não são apagadas.
    # Outro ambiente tem outro nome de imagem e não é tocado (ADR 0019).
    docker images "${IMAGE_NAME}" --format '{{.Tag}}' | tail -n +3 | xargs -r -I{} docker rmi "${IMAGE_NAME}:{}" >/dev/null 2>&1 || true
    echo "${KAIRO_ENV} no ar com ${IMAGE}."
    ;;
  *) die "Uso: deploy <tag> ou version." ;;
esac
