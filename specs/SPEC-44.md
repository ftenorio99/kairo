# SPEC-44: Deploy automático da homologação a cada merge na `main`

**Issue:** #44 · **PRD:** base (item 25, M3) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-04

## Contexto

A #38 (PR #40) colocou a homologação no ar em `https://kairo-homolog.blackboxinovacao.com.br`, no servidor `n8n`, com deploy manual (`make homolog-deploy`, ADR 0007). O deploy roda como `root`, pelo Tailscale SSH, da máquina do usuário. Esta issue é a parte 2 da divisão da #38: cada merge na `main` chega sozinho na homologação, para a revisão de produto sempre olhar a versão mais nova. Na triagem da #38, o usuário pediu um usuário próprio no servidor para o deploy, com permissão só para isso e com a chave SSH guardada como secret do repositório.

## Objetivo

Depois de todo merge na `main` com o CI verde, a homologação passa a rodar `kairo:<sha>` daquele commit sem nenhuma ação manual, e a chave usada pelo GitHub só consegue fazer o deploy.

## Comportamento esperado

1. Um push na `main` dispara o `CI` (`ci.yml`), como hoje.
2. Quando o `CI` termina com sucesso, o workflow novo `Deploy da homologação` começa. Se o `CI` falhar ou for cancelado, ele não roda.
3. Se o commit do `CI` já não for a ponta da `main`, porque outro merge chegou depois, o workflow encerra sem deploy, com um aviso. O deploy do commit mais novo é que vale.
4. O workflow gera `kairo:<sha-curto>` para arm64, confere a versão do script do servidor e envia a imagem por SSH ao usuário `kairo-deploy`.
5. No servidor, um script fixo, instalado pelo `root`, carrega a imagem e roda as migrações. Só se elas passarem, ele troca o app e espera o app ficar saudável, igual ao deploy manual de hoje.
6. O resumo do job mostra a tag e o endereço da homologação. Se algo falha, o job fica vermelho e o GitHub avisa por e-mail. Com a migração ou o app com problema, a versão anterior continua no ar.
7. O `make homolog-deploy` continua funcionando da máquina do usuário, como `root` pela Tailscale, e usa o mesmo script do servidor.

| Situação                                                              | Resultado                                                                                       |
| --------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- |
| CI verde na `main`                                                    | Deploy do commit; app `healthy` com a tag nova                                                  |
| CI vermelho ou cancelado                                              | Nenhum deploy                                                                                   |
| Dois merges seguidos                                                  | Um deploy por vez, sem cancelar um deploy no meio; no fim, a homologação roda a ponta da `main` |
| Migração falha                                                        | Job vermelho; app anterior no ar; `KAIRO_TAG` não muda                                          |
| Script ou compose do servidor desatualizado em relação ao repositório | Job vermelho, antes de enviar a imagem, com a mensagem "rode `make homolog-install`"            |
| Chave de deploy usada para outro comando, shell ou túnel              | Recusado                                                                                        |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                            | Verificação                                                                                          |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| CA1  | Um merge na `main` com CI verde termina com a homologação rodando `kairo:<sha-curto>` do merge, container `healthy` e `/api/health` → `200`, sem ação manual.                                       | manual (merge real; `docker ps` e `curl` com a Access List)                                          |
| CA2  | O workflow só roda depois de `CI` concluído com `success`, em push na `main`. Push em outra branch, PR ou CI vermelho não gera deploy.                                                              | manual (execuções no Actions: um PR desta branch não dispara deploy; inspeção da condição)           |
| CA3  | Se o commit não é mais a ponta da `main` quando o job começa, o job termina sem deploy e com um aviso no resumo.                                                                                    | manual (`Re-run` de um deploy antigo no Actions)                                                     |
| CA4  | Dois deploys nunca rodam ao mesmo tempo, e um deploy em andamento não é cancelado por um merge novo.                                                                                                | inspeção do `concurrency` (`cancel-in-progress: false`) e manual com dois merges seguidos, se houver |
| CA5  | Uma migração quebrada faz o job falhar com "Migrações falharam: o app continua na versão anterior.", e o app anterior segue `healthy`, com o mesmo `KAIRO_TAG`.                                     | manual (pelo `make homolog-deploy` de uma branch descartável, que usa o mesmo script do servidor)    |
| CA6  | A chave de deploy só executa `deploy <tag>` e `version`. Qualquer outro comando, sessão sem comando, `-L`/`-R` ou tag fora de `^[0-9a-f]{7,12}$` é recusado, com saída diferente de zero.           | manual (`ssh -i <chave> kairo-deploy@<host> <comando>` com cada caso)                                |
| CA7  | O usuário `kairo-deploy` não está no grupo `docker`, não tem senha e só pode rodar o script de deploy pelo `sudo`.                                                                                  | manual (`id kairo-deploy`; `sudo -l -U kairo-deploy`)                                                |
| CA8  | O script do servidor recusa um envio em que o `docker load` traga alguma imagem com nome diferente de `kairo:<tag>`, e não troca o app.                                                             | manual (envio com uma imagem a mais no tar)                                                          |
| CA9  | Se o hash do script do servidor ou do `compose.yaml` instalado difere do repositório, o deploy (manual ou automático) falha antes de enviar a imagem, com a mensagem "rode `make homolog-install`". | manual (alterar uma linha do script no servidor, rodar, reinstalar)                                  |
| CA10 | O `make homolog-deploy` da máquina do usuário continua publicando a homologação, agora pelo mesmo script do servidor.                                                                               | manual (deploy real)                                                                                 |
| CA11 | Nenhum segredo fica no repositório ou no log do Actions. O host do servidor é conferido pelo `known_hosts` guardado num secret (`StrictHostKeyChecking=yes`).                                       | inspeção do diff e do log de uma execução                                                            |
| CA12 | O resumo do job mostra a tag publicada e o endereço da homologação.                                                                                                                                 | manual (execução real)                                                                               |
| CA13 | `make lint` e `make test` continuam verdes.                                                                                                                                                         | `make lint`, `make test`                                                                             |
| CA14 | O README explica o primeiro uso (`make homolog-install`, chave, secrets e variável do GitHub), como acompanhar o deploy automático e como desligá-lo.                                               | inspeção                                                                                             |

## Fora de escopo

- O log de erros e o `make homolog-logs` (#45).
- A produção (#9) e o preview por PR.
- Registry (GHCR): a imagem continua indo por SSH.
- Mudanças no Nginx Proxy Manager ou no firewall do Hetzner.
- Volta automática de versão: a volta continua manual, pelo `KAIRO_TAG` (README).

## Desenho técnico

**Arquivos e módulos:**

- `.github/workflows/homolog-deploy.yml` (novo):
  - gatilhos: `workflow_run` do workflow `CI`, com `types: [completed]` e `branches: [main]`, e `workflow_dispatch`, para rodar de novo à mão;
  - condição do job: `github.event_name == 'workflow_dispatch' || (github.event.workflow_run.conclusion == 'success' && github.event.workflow_run.event == 'push')`;
  - `concurrency: { group: homolog-deploy, cancel-in-progress: false }` e `permissions: contents: read`;
  - passos:
    1. checkout do `head_sha`, ou da `main` no `workflow_dispatch`;
    2. guarda de ponta da `main` (CA3), com `git ls-remote origin refs/heads/main`;
    3. `docker/setup-buildx-action`;
    4. chave e `known_hosts` dos secrets, gravados em `~/.ssh` com `chmod 600`;
    5. `make homolog-deploy HOMOLOG_HOST=${{ vars.HOMOLOG_DEPLOY_HOST }}`;
    6. resumo em `$GITHUB_STEP_SUMMARY`.
  - actions fixadas pelo SHA, como no `ci.yml`.
- `deploy/homolog/server-deploy.sh` (novo): o script fixo do servidor, instalado em `/usr/local/lib/kairo-homolog/deploy` (`root:root`, `755`).
  - **Como `kairo-deploy`:** o `authorized_keys` força este script. Ele valida o `SSH_ORIGINAL_COMMAND`, que só pode ser `deploy <tag>` ou `version`, e se reexecuta com `sudo` passando os argumentos.
  - **Como `root`:** usa os argumentos.
  - **`version`:** imprime o `sha256sum` do próprio script e do `/opt/kairo-homolog/compose.yaml`.
  - **`deploy <tag>`:**
    1. confere que o `/opt/kairo-homolog/.env` existe;
    2. faz `gunzip | docker load` do stdin;
    3. confere que todas as linhas `Loaded image:` são `kairo:<tag>` (CA8). Se não forem, remove o que for `kairo:<tag>` e sai com erro;
    4. faz migração, `sed` do `KAIRO_TAG`, `up --wait` e limpeza das imagens antigas, exatamente como o heredoc atual do `scripts/homolog-deploy.sh`.
- `scripts/homolog-deploy.sh`:
  1. mantém a recusa de árvore suja;
  2. chama `version` e compara com o `sha256sum` local de `deploy/homolog/server-deploy.sh` e `deploy/homolog/compose.yaml` (CA9);
  3. gera a imagem com `make homolog-build`;
  4. faz `docker save | gzip | ssh "$HOST" deploy <tag>`.

  O que hoje é heredoc remoto e `scp` sai daqui. O `HOST` continua `root@n8n` por padrão. Para o `root`, o comando remoto é `/usr/local/lib/kairo-homolog/deploy deploy <tag>`. Para o `kairo-deploy`, o comando forçado ignora o caminho, e o script envia sempre o caminho completo.

- `deploy/homolog/install.sh` (novo), rodado por `make homolog-install` como `root` pela Tailscale. É idempotente:
  - instala o `server-deploy.sh` e o `compose.yaml` em `/opt/kairo-homolog/`;
  - cria o usuário de sistema `kairo-deploy`, sem senha e sem grupo `docker`, se ele não existir;
  - grava `/etc/sudoers.d/kairo-deploy` com `kairo-deploy ALL=(root) NOPASSWD: /usr/local/lib/kairo-homolog/deploy` e o valida com `visudo -cf` antes de mover;
  - grava o `authorized_keys` do `kairo-deploy` com `restrict,command="/usr/local/lib/kairo-homolog/deploy" <chave pública>`, quando `HOMOLOG_DEPLOY_PUBKEY=<arquivo .pub>` é passado.
- `Makefile`: alvo novo `homolog-install`, que envia `deploy/homolog/` por `scp` e roda o `install.sh` no servidor. O `homolog-deploy` não muda de interface.
- `README.md`, seção "Homologação":
  - primeiro uso do deploy automático:
    1. `ssh-keygen -t ed25519` fora do repositório;
    2. `make homolog-install HOMOLOG_DEPLOY_PUBKEY=…`;
    3. secrets `HOMOLOG_SSH_KEY` e `HOMOLOG_SSH_KNOWN_HOSTS`, por `gh secret set … < arquivo`;
    4. variável `HOMOLOG_DEPLOY_HOST=kairo-deploy@135.181.47.220`;
  - como acompanhar o deploy no Actions;
  - como desligar o deploy (`gh workflow disable`);
  - quando rodar `make homolog-install` de novo.
- `docs/adr/0007-deploy-em-docker-no-hetzner.md`: acrescentar a entrega automática e o usuário de deploy, com a nota do revisor da #38 sobre `npm_default` (sugestão 3 do PR #40).

**Dados:** nenhum.

**Interfaces:**

- **Comando SSH remoto:** `deploy <tag>`, com a imagem gzip pelo stdin, ou `version`.
- **Secrets:** `HOMOLOG_SSH_KEY` (chave privada ed25519) e `HOMOLOG_SSH_KNOWN_HOSTS`.
- **Variável do repositório:** `HOMOLOG_DEPLOY_HOST`.

**Decisões:**

- **Workflow separado com `workflow_run`.** Ele espera o `CI` inteiro (`check` e `e2e`) e tem `concurrency` própria, sem cancelar. Alternativa descartada: um job `deploy` dentro do `ci.yml` com `needs`, porque o `cancel-in-progress: true` do `ci.yml` cancelaria um deploy no meio quando chegasse outro push.
- **SSH pela porta 22 pública.** A porta já está aberta, só com chave (`passwordauthentication no`), e isso é o que o usuário descreveu na #38. Alternativa descartada: entrar na Tailscale no Actions, que pede um cliente OAuth, tags e ACL no tailnet do usuário, mais um nó novo a cada execução.
- **Usuário `kairo-deploy` sem grupo `docker`, com comando forçado e `sudo` só para o script.** Quem está no grupo `docker` tem poder de `root`. Assim, a chave vazada só consegue publicar uma imagem `kairo:<tag>`. Alternativa descartada: `kairo-deploy` no grupo `docker` com o comando forçado, porque um erro no script viraria acesso total ao Docker.
- **O `compose.yaml` e o script do servidor são instalados pelo `root`, nunca enviados pelo deploy.** Um `compose.yaml` enviado pela chave do CI poderia montar o disco do host ou pedir `privileged`. Alternativa descartada: enviar os dois junto com a imagem, a cada deploy. Mudar esses arquivos passa a pedir `make homolog-install`, e a conferência de hash do CA9 avisa quando falta.
- **Um script de servidor para o deploy manual e o automático.** Os dois caminhos não divergem. Alternativa descartada: manter o heredoc atual para o manual e escrever outro para o CI.
- **Imagem por `docker save | ssh | docker load`, como hoje.** Não pede token no servidor. Alternativa descartada: GHCR, que pede login no servidor e retenção de imagens privadas.
- **Build no `ubuntu-latest` (x86) com `buildx`.** O `Dockerfile` já gera arm64 sem emulação. Alternativa descartada: runner arm do GitHub, pago em repositório privado.
- **Guarda da ponta da `main` no próprio job.** Um `Re-run` antigo ou uma fila fora de ordem não volta a homologação para um commit velho. Alternativa descartada: confiar só na `concurrency`, que não impede o re-run de um commit antigo.

**Fontes da documentação:**

- GitHub Actions (`workflow_run`, `concurrency`, `$GITHUB_STEP_SUMMARY`, `vars`) — não verificada. As versões e SHAs das actions são conferidas na implementação.
- `docker/setup-buildx-action` — não verificada. A versão é fixada pelo SHA na implementação.
- OpenSSH `authorized_keys` (`restrict`, `command=`, `SSH_ORIGINAL_COMMAND`) — não verificada. A versão é a do Ubuntu 24.04 do servidor.

**ADR:** atualiza o `docs/adr/0007-deploy-em-docker-no-hetzner.md` (status aceito; seção "Decisão" e consequências).

## Testes

- **Unitários:** nenhum novo. A mudança é de scripts e workflow.
- **`make lint` e `make test`:** continuam verdes (CA13). Os scripts novos passam no `bash -n` e, se ele estiver instalado, no `shellcheck`.
- **Verificações manuais no servidor real:**
  1. `make homolog-install` com a chave nova (CA7, CA9).
  2. Cada caso do CA6, com `ssh -i`.
  3. Envio com imagem a mais (CA8).
  4. `make homolog-deploy` (CA10) e migração quebrada numa branch descartável (CA5), apagada depois.
  5. Script alterado no servidor, para o CA9, depois reinstalado.
  6. Depois do merge do PR desta issue, o primeiro deploy automático (CA1, CA11, CA12) e um `Re-run` dele depois de outro merge, se houver (CA3, CA4).

  Antes do merge, a CA2 é conferida pelo PR, que não pode disparar o deploy. O workflow só fica ativo na `main`, então o CA1 só se confirma depois do merge e entra no PR como "a conferir após o merge".

## Riscos e dúvidas

- **Primeira execução só depois do merge:** o `workflow_run` usa o arquivo da `main`. Um erro no workflow só aparece depois do merge, e a correção vira um PR de `fix`. O `workflow_dispatch` ajuda a repetir sem outro merge.
- **Servidor compartilhado:** o `install.sh` mexe em `/etc/sudoers.d` e cria um usuário. Ele valida o sudoers antes de gravar e roda só com a autorização do usuário.
- **Minutos do Actions:** cada merge gasta alguns minutos de build e envio, com cache do `buildx` (`type=gha`) para reduzir.
- **Script do servidor desatualizado:** mudar o `server-deploy.sh` ou o `compose.yaml` sem rodar `make homolog-install` faz o deploy automático falhar (de propósito, CA9) até a reinstalação.
- **Imagem maliciosa:** quem tiver a chave pode publicar qualquer imagem `kairo:<tag>`, que roda com acesso ao banco da homologação (só dados de teste) e à rede `npm_default`. O `docker load` grava as tags antes da conferência do CA8, então uma imagem a mais pode sobrescrever outra tag local (ex.: `postgres:18-alpine`) até ser removida; o script apaga essas tags ao recusar o envio. O risco é aceito para a homologação e precisa ser revisto antes da produção (#9).

## Histórico

- 2026-11-04: criação.
- 2026-11-04: aprovada.
