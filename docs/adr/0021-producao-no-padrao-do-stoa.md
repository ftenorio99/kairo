# ADR 0021: Produção no padrão do stoa, com Postgres 19

**Status:** aceito, substituído em parte pelo [ADR 0022](0022-backup-no-padrao-do-servidor.md) (item Backup) e pelo [ADR 0023](0023-fim-da-homologacao.md) (homologação) · **Data:** 2026-12-15 · **Origem:** issue #207 · **Substitui:** a parte de deploy do ADR 0019

## Contexto

O ADR 0019 pôs a produção no servidor `n8n` com o mesmo script de deploy da homologação (`deploy/server-deploy.sh`), publicado por `make prod-deploy`. Desde então, o servidor ganhou um padrão único de publicação, o `stoa` (repositório `ftenorio99/stoa`, ADRs 0001 e 0002 de lá): o `app-deploy`, no servidor, publica qualquer app com candidato, troca pelo healthcheck, dump antes da migração e volta; o `app-publish`, na máquina do usuário, instala e publica. O skopia e o opsonia já estão nele. A produção do kairo ainda roda o Postgres 18, e o usuário decidiu subir para o 19 na mesma troca.

## Decisão

A produção do kairo passa para o `stoa`; a homologação continua como está.

- **O app entrega** `deploy/prod/compose.yaml`, `deploy/prod/app.conf` e `deploy/prod/env.example`, e o alvo `make release-images TAG=<tag>`, que gera `kairo-prod:<tag>` para `linux/arm64`.
- **Mesma pasta e mesmos nomes:** o ambiente `kairo-prod` fica em `/opt/kairo-prod`, e o app e o banco mantêm os nomes `kairo-prod-app` e `kairo-prod-db`, que o Nginx Proxy Manager e o backup diário usam.
- **Redes:** `internal` com `internal: true` para o banco, o migrador e o candidato; o app também em `egress` (push e OpenRouter) e em `npm_default`, a única rede do proxy.
- **Candidato:** a versão nova sobe só na rede interna, com `REMINDER_SCHEDULER=off` (o que desliga o agendador do kairo, ADR 0011) e `APP_CANDIDATE=1` (o sinal do padrão).
- **Banco:** `postgres:19.0-alpine`, num volume novo, `kairo-prod-pgdata19`, preenchido por dump e restauração. O volume do 18 (`kairo-prod-pgdata`) fica intacto por 30 dias.
- **Regras conferidas no CI:** `make prod-stack-check` roda o `docker compose config` e o verificador `scripts/check-prod-stack.ts` (versão exata, sem porta, `mem_limit`, log limitado, redes, candidato, healthchecks, nomes, volume e `app.conf`).
- **Backup:** continua o do ADR 0019, com o mesmo script, horário e caminhos, mas com instalação própria, `make prod-backup-install`.
- **Troca:** feita pelo usuário, pelo runbook [`docs/producao-stoa.md`](../producao-stoa.md). Nenhuma etapa de agente fala com a produção.

## Alternativas consideradas

| Alternativa                                                         | Por que não                                                                                             |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Manter o `make prod-deploy` e o `server-deploy.sh`                  | Fica um terceiro caminho de deploy no servidor, sem candidato nem volta automática.                     |
| Levar a homologação junto                                           | Pede a entrada restrita do GitHub Actions no `stoa`, que ainda não existe.                              |
| Atualizar o banco no mesmo volume (`pg_upgrade`)                    | Não há volta simples se der errado; o dump e a restauração deixam o volume antigo intacto.              |
| Ficar no Postgres 18                                                | O padrão do servidor é o 19, e a troca já para o app: é o momento mais barato para subir.               |
| Mudar o comentário do `server-deploy.sh` para tirar a produção dele | Muda o hash e faz o deploy automático da homologação falhar até um `make homolog-install`.              |
| Pasta nova (`/opt/kairo-prod2`)                                     | Muda o projeto Compose e obriga a recriar o proxy host; a mesma pasta só pede a remoção da rede antiga. |

## Consequências

- A troca derruba o app por alguns minutos (estimativa no runbook), e a rede `kairo-prod_internal` precisa ser removida antes, porque muda para `internal: true`.
- As migrações só podem expandir o esquema: a versão anterior continua no ar durante a migração e o `rollback` não desfaz migrações (ADR 0001 do `stoa`).
- O deploy exige 672 MiB livres (candidato e migrador). Com a homologação no mesmo servidor, um deploy pode recusar por memória.
- O `deploy/server-deploy.sh` e o `deploy/install.sh` ficam só para a homologação. O comentário do `server-deploy.sh` ainda cita a produção e será corrigido quando a homologação for para o `stoa`.
- O `docker compose` direto em `/opt/kairo-prod` deixa de funcionar: a operação manual passa por `app-deploy kairo-prod compose <argumentos>`.
- O dump anterior a cada migração, feito pelo `app-deploy`, fica em `/var/backups/deploy/kairo-prod/` e não substitui o backup diário.
