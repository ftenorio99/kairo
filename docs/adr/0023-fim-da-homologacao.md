# ADR 0023: Fim da homologação

**Status:** aceito · **Data:** 2026-12-16 · **Origem:** issue #213 · **Substitui:** a parte de homologação do ADR 0007 e do ADR 0021

## Contexto

A homologação (`kairo-homolog.blackboxinovacao.com.br`, ADR 0007) não é mais usada. A produção segue no padrão do stoa (ADR 0021) e não depende dela. Manter a homologação custa memória no servidor: o deploy exige 672 MiB livres (ADR 0021, Consequências) e, com as duas no mesmo servidor, um deploy pode recusar por falta de memória.

## Decisão

A homologação deixa de existir, no servidor e no repositório.

- **No servidor (2026-12-16):** saíram os containers, o volume do banco, as imagens `kairo:*`, `/opt/kairo-homolog`, `/usr/local/lib/kairo-homolog`, o sudoers e o usuário `kairo-deploy`. O workflow `Deploy da homologação` foi desligado no GitHub.
- **No repositório:** saem o workflow `homolog-deploy.yml`, `deploy/homolog/`, `deploy/server-deploy.sh`, `deploy/install.sh`, `scripts/deploy.sh`, `scripts/homolog-logs.ts` e o teste `src/lib/deploy/legacy-prod.test.ts`, que só provava que esses scripts recusavam a produção. No `Makefile`, saem os alvos `homolog-build`, `homolog-deploy`, `homolog-install`, `homolog-user-create` e `homolog-logs`. No README, sai a seção da homologação e o conteúdo da produção fica na seção "Produção".
- **O que valida uma mudança antes da produção:** o CI do PR (`make lint`, `make test`, `make prod-stack-check` e `make e2e`). Se uma publicação sair ruim, o `app-publish kairo-prod rollback` volta para a versão anterior.
- **Depois do merge:** o usuário apaga os secrets `HOMOLOG_SSH_KEY` e `HOMOLOG_SSH_KNOWN_HOSTS` e a variável `HOMOLOG_DEPLOY_HOST` do repositório.

## Alternativas consideradas

| Alternativa                     | Por que não                                                                                                                   |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Manter a homologação parada     | Continua exigindo manutenção do workflow, dos scripts e do README, sem uso, e deixa um deploy automático apontando para nada. |
| Levar a homologação para o stoa | O ADR 0021 já a descartou: falta ao stoa a entrada restrita do GitHub Actions para publicar.                                  |

## Consequências

- Não há mais um ambiente com dados e URL próprios para ver uma mudança antes da produção: a validação fica com o CI e os testes de ponta a ponta.
- O risco de uma publicação ruim é coberto pela volta rápida com `app-publish kairo-prod rollback`; uma migração já aplicada não é desfeita (veja o README).
- O deploy da produção deixa de competir por memória com a homologação.
- Os ADRs 0007, 0008, 0009 e 0019 seguem como histórico: a imagem arm64 gerada fora do servidor e o Nginx Proxy Manager continuam valendo para a produção.
