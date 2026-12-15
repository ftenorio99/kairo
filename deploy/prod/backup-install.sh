#!/usr/bin/env bash
# Instala no servidor o backup diário do Postgres de produção do kairo (ADR 0019, ADR 0021):
# o backup.sh, o diretório dos dumps e o serviço e o timer do systemd. Roda como root, pelo
# `make prod-backup-install`, que copia os arquivos para uma pasta temporária. É idempotente.
#
# São os mesmos passos que o `install.sh prod` fazia antes da produção ir para o stoa: o backup
# continua com os mesmos caminhos, o mesmo horário e o mesmo comportamento.
set -euo pipefail

SRC="$(cd "$(dirname "$0")" && pwd)"
LIB=/usr/local/lib/kairo-prod

die() {
  echo "$*" >&2
  exit 1
}

[[ ${EUID} -eq 0 ]] || die "Rode como root."
for file in backup.sh kairo-prod-backup.service kairo-prod-backup.timer; do
  [[ -f ${SRC}/${file} ]] || die "Falta ${file} ao lado deste script."
done

echo "==> Backup diário (script e timer do systemd)"
install -d -m 755 -o root -g root "${LIB}"
install -d -m 700 -o root -g root /var/backups/kairo-prod
install -m 755 -o root -g root "${SRC}/backup.sh" "${LIB}/backup.sh"
install -m 644 -o root -g root "${SRC}/kairo-prod-backup.service" /etc/systemd/system/kairo-prod-backup.service
install -m 644 -o root -g root "${SRC}/kairo-prod-backup.timer" /etc/systemd/system/kairo-prod-backup.timer
systemctl daemon-reload
systemctl enable --now kairo-prod-backup.timer

echo "Backup instalado. Próxima execução: $(systemctl show -P NextElapseUSecRealtime kairo-prod-backup.timer)"
