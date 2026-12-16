# ADR 0022: Backup no padrão do servidor, com cópia cifrada no R2

**Status:** aceito · **Data:** 2026-12-16 · **Origem:** issue #211 · **Substitui:** a parte de backup do ADR 0019 e o item "Backup" do ADR 0021

## Contexto

O ADR 0019 deu ao kairo um backup próprio: o `deploy/prod/backup.sh`, com um timer do systemd às 03:30 de Brasília, dumps em `/var/backups/kairo-prod`, 30 dias de retenção, `verify` (restaura o dump num banco temporário e compara) e `status`. O ADR 0021 manteve esse backup, só com instalação própria (`make prod-backup-install`).

Os outros apps do servidor (opsonia, skopia, ankyra e kineo) usam uma rotina única, e o usuário decidiu padronizar o kairo também, como na kineo#44:

- o `backup-bancos.sh` do servidor faz o dump de cada banco listado no `/etc/backup-bancos.conf`;
- o `offsite-backup` do stoa (ADR 0003 do stoa) cifra tudo com `age` e envia ao R2, e o healthchecks.io avisa por e-mail quando o envio falha ou não acontece (stoa#10).

Até aqui o `offsite-backup` levava o dump do kairo por um caminho especial (`EXTRA_DUMPS`), que sai na ftenorio99/stoa#12.

## Decisão

O kairo deixa de ter backup próprio e passa a usar a rotina do servidor.

- **Rotina:** o `backup-bancos.sh` roda às 06:10 UTC e faz o dump de cada banco do `/etc/backup-bancos.conf`. Cada dump ganha um `.sha256` (`<dump>.sha256`), e a retenção local é de 14 dias. Os dumps do kairo ficam em `/var/backups/bancos/kairo-prod-db/`, em arquivos `kairo-<AAAAMMDD-HHMMSS>.dump`.
- **Cópia fora do servidor:** o `offsite-backup` do stoa cifra os dumps com `age` e os envia ao R2 às 07:00 UTC. O bucket tem trava de 30 dias e expiração em 35. Uma falha, ou a falta do envio, chega por e-mail pelo healthchecks.io (stoa#10).
- **Dependência do nome:** a linha do kairo no `/etc/backup-bancos.conf` referencia o container pelo nome, então o `db` mantém `container_name: kairo-prod-db` no `deploy/prod/compose.yaml`. Quem usa o nome passa a ser o `backup-bancos.sh`.
- **O que sai:** o `deploy/prod/backup.sh`, o `backup-install.sh`, a unidade de serviço e o timer, o `scripts/test-backup.sh`, os alvos `prod-backup-install`, `prod-backup-status`, `prod-backup-verify` e `backup-test` do `Makefile` e o passo `make backup-test` do CI.
- **Restauração e troca:** o procedimento de restauração sobre a produção e o runbook da troca (a ordem das caixas do servidor e a restauração de teste a partir do R2) ficam no README.
- **Dumps antigos:** os de `/var/backups/kairo-prod` (inclusive os `troca-19-*`) ficam até a limpeza de 2027-01-14 e não são apagados por esta decisão.

## Alternativas consideradas

| Alternativa                                                    | Por que não                                                                                                                           |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Manter o `backup.sh` em paralelo à rotina do servidor          | Dois backups do mesmo banco, com dois horários, duas retenções e dois caminhos para manter; o kairo seria o único fora do padrão.     |
| Manter só o `verify` (e o `status`) do `backup.sh`             | Sobra um script, um timer ou um alvo só para isso, ligado a um caminho de dumps que deixa de existir; o teste passa a ser do runbook. |
| Continuar levando o dump ao `offsite-backup` por `EXTRA_DUMPS` | É o caminho especial que a stoa#12 remove; o kairo seria o único app com tratamento próprio.                                          |
| Reescrever o ADR 0019 e o item "Backup" do ADR 0021            | ADR aceito é registro histórico: o 0019 e o 0021 mudam só a linha de status e apontam para este.                                      |

## Consequências

- O `verify` automático deixa de existir. O teste de restauração passa a ser o manual do runbook do README, a partir da cópia do R2, até existir o teste agendado do servidor (regra 12 do plano do servidor).
- A retenção local cai de 30 para 14 dias. Os 30 dias do PRD passam a ser cumpridos pela cópia no R2, fora do servidor, o que também responde ao risco "perda do servidor leva junto os dados e o backup" do PRD: o `docs/prd.md` não muda.
- O horário do dump muda de 06:30 UTC para 06:10 UTC, e a cópia sai às 07:00 UTC.
- Renomear o container do banco passa a quebrar o backup de todos os apps do servidor, não só o do kairo: a linha do `/etc/backup-bancos.conf` precisa acompanhar o nome.
- A ordem da troca no servidor importa: a linha no `/etc/backup-bancos.conf` (com as aspas), depois a stoa#12 instalada e só então o timer antigo desligado. Fora de ordem, o backup de todos os apps falha. O runbook está no README.
- A evidência de que o kairo aparece no dump diário e na cópia do R2, e de que uma restauração a partir do R2 confere com a produção, é colada na issue #211 pelo usuário depois do merge.
