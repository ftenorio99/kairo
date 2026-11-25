# kairo

Agenda pessoal e lista de tarefas, projeto piloto da fábrica de software pessoal. Requisitos do produto em `docs/prd.md`.

## Como rodar

### Pré-requisitos

- Node.js 26 (a versão está em `.nvmrc`; com `fnm` ou `nvm`, rode `fnm use` ou `nvm use`)
- pnpm, habilitado pelo Corepack: `npm install -g corepack && corepack enable` (o Corepack não vem mais com o Node a partir da versão 25; a versão do pnpm está no campo `packageManager` do `package.json`)
- `make`
- Docker com Compose v2 (`docker compose`), para o banco de dados

### Instalação

```sh
make install
```

### Desenvolvimento

```sh
cp .env.example .env
make db-up
make db-migrate
make dev
```

O app sobe em http://localhost:3000.

### Comandos

| Comando            | O que faz                                                                         |
| ------------------ | --------------------------------------------------------------------------------- |
| `make lint`        | ESLint, checagem do Prettier e checagem de tipos (`tsc --noEmit`), em ordem.      |
| `make format`      | Aplica o Prettier em todo o projeto.                                              |
| `make test`        | Sobe o banco (`db-up`) e roda os testes com o Vitest (uma vez, sem watch).        |
| `make e2e`         | Testes de ponta a ponta com o Playwright: veja a seção "Testes de ponta a ponta". |
| `make db-*`        | Comandos do banco de dados: veja a seção "Banco de dados".                        |
| `make user-create` | Cria o usuário único ou redefine a senha dele: veja a seção "Login".              |
| `make vapid-keys`  | Gera as chaves das notificações por push: veja a seção "Notificações".            |
| `make homolog-*`   | Imagem e deploy da homologação: veja a seção "Homologação".                       |

O CI (GitHub Actions) roda `make lint` e `make test` (job `check`) e `make e2e` (job `e2e`) em todo PR e em todo push na `main`.

### Banco de dados

O app usa PostgreSQL 18 com [Drizzle](https://orm.drizzle.team), e o banco local roda no Docker Compose (`docker-compose.yml`). As decisões estão em `docs/adr/0002-camada-de-dados.md`.

Antes da primeira vez, copie as variáveis locais (os valores do `.env.example` valem só para a máquina local):

```sh
cp .env.example .env
```

| Comando            | O que faz                                                                                      |
| ------------------ | ---------------------------------------------------------------------------------------------- |
| `make db-up`       | Sobe o Postgres em `127.0.0.1:5432` e espera ele aceitar conexões. Pode rodar mais de uma vez. |
| `make db-down`     | Para o container. Os dados ficam no volume e voltam no próximo `make db-up`.                   |
| `make db-migrate`  | Aplica no banco de `DATABASE_URL` as migrações pendentes de `drizzle/`.                        |
| `make db-generate` | Gera em `drizzle/` uma migração nova a partir de `src/db/schema.ts`.                           |

- **Testes:** `make test` sobe o banco sozinho (não precisa de `make db-up` antes) e roda dois projetos do Vitest: `unit` (componentes, em jsdom) e `db` (arquivos `*.db.test.ts`, contra um Postgres real). Os testes de banco usam o banco separado `kairo_test` (`TEST_DATABASE_URL`), com as migrações aplicadas antes, e nunca tocam no `kairo` de desenvolvimento. Com o Docker parado, `make test` falha.
- **Migração nova:** edite `src/db/schema.ts`, rode `make db-generate`, revise o SQL gerado em `drizzle/`, aplique com `make db-migrate` e commite o SQL junto com a mudança. Nunca use `drizzle-kit push`.
- **Saúde do app:** `GET /api/health` responde `200` quando o app fala com o banco e `503` quando não fala.
- **Volume antigo:** o banco `kairo_test` só é criado quando o volume nasce. Se ele faltar, recrie o volume com `docker compose down -v` (isso apaga os dados locais) e rode `make db-up`.
- **Porta ocupada:** se a 5432 já estiver em uso, mude `POSTGRES_PORT` no `.env` e ajuste a porta em `DATABASE_URL` e `TEST_DATABASE_URL`.

### Login

O app tem um único usuário e não tem tela de cadastro nem "esqueci a senha". A autenticação usa o [Better Auth](https://better-auth.com), com e-mail e senha. As decisões estão em `docs/adr/0003-autenticacao.md`.

1. No `.env`, troque o `BETTER_AUTH_SECRET` de exemplo por um segredo seu: `openssl rand -base64 32`. O `BETTER_AUTH_URL` é o endereço do app (`http://localhost:3000` no desenvolvimento).
2. Com o banco de pé e as migrações aplicadas (`make db-up`, `make db-migrate`), crie o usuário:

   ```sh
   make user-create EMAIL=voce@exemplo.com NAME="Seu nome"
   ```

   O comando pede a senha duas vezes, sem mostrar o que é digitado. A senha precisa ter pelo menos 12 caracteres.

3. Para **redefinir a senha**, rode o mesmo comando com o mesmo e-mail: a senha muda e todas as sessões abertas são encerradas. Com outro e-mail, o comando recusa, porque só existe um usuário.

Sem login, as páginas levam para `/login`, e as rotas de `/api/` respondem `401`. A exceção é `/api/health`. A sessão dura 30 dias e é renovada com o uso. O login aceita até 5 tentativas por minuto do mesmo IP.

Toda Server Action e todo route handler novo deve chamar `requireSession()` (de `@/lib/auth/session`) no início. O proxy protege as páginas, mas não é a única barreira.

### Notificações

As notificações por push (Web Push com VAPID) ficam em **Ajustes**, por aparelho: em cada celular ou navegador, toque em "Ativar notificações neste aparelho" e aceite o pedido do navegador. "Enviar notificação de teste" manda uma notificação para todos os aparelhos ativos. As decisões estão em `docs/adr/0010-web-push-com-vapid.md`.

1. Gere um par de chaves com `make vapid-keys`. O comando só imprime as chaves.
2. No `.env`, preencha `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY` com o par e `VAPID_SUBJECT` com um contato seu (`mailto:voce@exemplo.com`). A chave privada é segredo: fica só no `.env`, nunca no repositório.
3. Reinicie o app. Sem as três variáveis, o app funciona normalmente e a tela de ajustes avisa que as notificações não estão configuradas.

Trocar o par invalida as inscrições existentes: cada aparelho precisa ativar de novo. O push funciona só em HTTPS ou em `localhost`. Os testes de ponta a ponta geram um par novo a cada execução e simulam o navegador, sem enviar push de verdade.

**Na homologação:** gere um par só para ela com `make vapid-keys`, acrescente as três variáveis ao `/opt/kairo-homolog/.env` do servidor (veja [`deploy/homolog/.env.example`](deploy/homolog/.env.example)) e rode `make homolog-install`, porque o `compose.yaml` mudou, e depois `make homolog-deploy`.

### Lembretes

Eventos e tarefas com data podem ter um lembrete, escolhido no formulário: uma antecedência ("15 minutos antes", "1 dia antes" etc.) para itens com hora, ou "no dia anterior" para eventos de dia inteiro e tarefas só com data, no horário escolhido em **Ajustes → Lembretes**. As decisões estão em `docs/adr/0011-lembretes-e-agendador-no-servidor.md`.

O agendador roda dentro do próprio servidor e verifica os lembretes a cada 30 segundos. Ele só começa com as chaves VAPID configuradas (seção "Notificações"), e `REMINDER_SCHEDULER=off` desliga o laço (o e2e usa isso). Um lembrete com até 1 hora de atraso (servidor fora do ar, deploy) ainda é enviado; com mais, fica registrado como `missed`.

Cada disparo vira uma linha na tabela `reminder_delivery`, com o horário previsto, o de envio e o resultado (`sent`, `failed`, `no_device`, `missed`, ou `pending` se o envio foi interrompido no meio). Os resultados que não são `sent` também aparecem no log de erros como `reminder.error` (`make homolog-logs`). Para ver a taxa de entrega dos últimos 30 dias:

```sql
select status, count(*) from reminder_delivery
where scheduled_for > now() - interval '30 days'
group by status;
```

### Testes de ponta a ponta

Os testes de ponta a ponta usam o [Playwright](https://playwright.dev), no Chromium. As decisões estão em `docs/adr/0005-testes-de-ponta-a-ponta.md`.

```sh
make e2e
```

O comando:

1. sobe o banco (`db-up`);
2. instala o Chromium do Playwright, se faltar;
3. prepara o banco `kairo_e2e` (`E2E_DATABASE_URL`): cria se não existir, aplica as migrações, limpa os dados e cria o usuário de teste;
4. faz o `next build` e sobe o app com `next start` na porta 3100, ligado ao `kairo_e2e`;
5. roda os testes.

Os bancos `kairo` e `kairo_test` não são tocados, e o `make e2e` pode rodar com o `make dev` ligado na porta 3000. Cada execução faz um build novo, que leva de 30 s a 1 min.

- **Primeira vez:** o `make e2e` baixa o Chromium (cerca de 300 MB, em `~/.cache/ms-playwright`). No Linux, se o navegador não abrir por falta de bibliotecas do sistema, instale-as com `pnpm exec playwright install-deps chromium` (pede `sudo`).
- **Falhas:** o relatório fica em `playwright-report/`, com o print e o trace de cada teste que falhou. Para abrir: `pnpm exec playwright show-report`. No CI, o relatório fica como artefato do job `e2e` por 7 dias.
- **Testes novos:** em `e2e/*.spec.ts`. A preparação fica em `e2e/*.setup.ts`, em dois projetos do Playwright que rodam antes dos testes: `setup` (banco e usuário) e `auth` (login).
- **Sessão:** os testes já começam logados com o usuário de `e2e/test-user.ts`. O projeto `auth` faz login uma vez pela tela e salva a sessão em `playwright/.auth/user.json` (fora do git), o que respeita o limite de 5 logins por minuto. Para começar sem sessão, como o `e2e/login.spec.ts`, use `test.use({ storageState: { cookies: [], origins: [] } })` no topo do arquivo.
- **Dados:** os testes rodam um de cada vez e dividem o mesmo banco, limpo só no início da execução. Cada teste cria os próprios dados, com títulos únicos (`uniqueTitle` e `createTask`, de `e2e/helpers.ts`), e não depende de outro teste. Ao conferir uma lista, compare só os itens que o teste criou.
- **Celular:** para testar uma largura de celular, use `test.use({ viewport: { width: 360, height: 800 } })` num `test.describe`, como em `e2e/tasks.spec.ts`. A suíte inteira continua no Chromium de desktop.

### Homologação

A homologação fica em <https://kairo-homolog.blackboxinovacao.com.br>, no servidor `n8n` (Hetzner, arm64), atrás do Nginx Proxy Manager do servidor (ADR 0007). O acesso pede o usuário e a senha da Access List do proxy e, depois, o login do app.

**Deploy automático:** depois de todo merge na `main` com o CI verde, o workflow `Deploy da homologação` (`.github/workflows/homolog-deploy.yml`) publica o commit sozinho, pelo mesmo caminho do `make homolog-deploy`. Acompanhe na aba Actions: o resumo do job mostra a tag publicada, e uma falha deixa o job vermelho (o GitHub avisa por e-mail). Se o commit já não for a ponta da `main`, o job termina sem deploy. Para rodar de novo sem merge, use "Run workflow" no Actions (`gh workflow run homolog-deploy.yml`). Para desligar, `gh workflow disable homolog-deploy.yml`.

**Pré-requisitos nesta máquina:** o `docker buildx` (no Ubuntu, `sudo apt install docker-buildx`) e acesso por SSH a `root@n8n`, pela Tailscale. Para outro destino, passe `HOMOLOG_HOST=<usuário>@<host>` aos comandos.

| Comando                                           | O que faz                                                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `make homolog-build`                              | Gera a imagem `kairo:<sha-curto>` do commit atual para `linux/arm64`, sem emulação.                   |
| `make homolog-deploy`                             | Gera a imagem, envia ao servidor, roda as migrações e só então troca o app. Recusa com a árvore suja. |
| `make homolog-install [HOMOLOG_DEPLOY_PUBKEY=]`   | Instala no servidor o script de deploy, o `compose.yaml` e o usuário `kairo-deploy` (como `root`).    |
| `make homolog-user-create EMAIL=<e-mail> [NAME=]` | Cria o usuário da homologação ou redefine a senha dele (pede a senha sem mostrar).                    |
| `make homolog-logs [SINCE=24h]`                   | Lista os erros recentes da homologação, agrupados: veja "Log de erros" abaixo.                        |

**Primeira vez no servidor:**

1. Crie a pasta e o `.env` a partir de [`deploy/homolog/.env.example`](deploy/homolog/.env.example), com segredos gerados lá mesmo (`openssl rand -hex 24` para a senha do Postgres e `openssl rand -base64 32` para o `BETTER_AUTH_SECRET`):

   ```sh
   ssh root@n8n
   mkdir -p /opt/kairo-homolog && cd /opt/kairo-homolog
   nano .env && chmod 600 .env
   ```

2. Rode `make homolog-install` e depois `make homolog-deploy` nesta máquina. O deploy sobe o Postgres e o app (`kairo-homolog-app`), na rede `npm_default`, sem porta no host.
3. No painel do Nginx Proxy Manager (porta 81 do servidor):
   - **Access Lists → Add Access List:** nome `kairo-homolog`, com "Satisfy Any" desligado e, em "Authorization", o usuário e a senha da homologação (guarde-os no seu gerenciador de senhas). Em "Rules", crie a regra `Allow` `all`: na versão 2.14, uma lista sem regras gera um `deny all` e tudo responde 403.
   - **Hosts → Proxy Hosts → Add Proxy Host:** domínio `kairo-homolog.blackboxinovacao.com.br`, esquema `http`, destino `kairo-homolog-app`, porta `3000`, "Block Common Exploits" ligado e "Access List" `kairo-homolog`. Na aba "SSL", peça um certificado Let's Encrypt novo. Depois de salvar, edite o Proxy Host e ligue "Force SSL" e "HTTP/2" na aba "SSL": na versão 2.14, essas opções não ficam salvas na criação junto com o certificado.
   - **Conferir:** `curl -I http://kairo-homolog.blackboxinovacao.com.br` responde `301` para `https://`, e `curl -I https://kairo-homolog.blackboxinovacao.com.br/login` responde `401` sem a senha.
4. Rode `make homolog-user-create EMAIL=<seu e-mail>`.

5. Para o deploy automático:
   - gere uma chave só para ele, fora do repositório: `ssh-keygen -t ed25519 -N '' -C kairo-homolog-deploy -f ~/.config/kairo/homolog-deploy`;
   - instale a chave pública: `make homolog-install HOMOLOG_DEPLOY_PUBKEY=~/.config/kairo/homolog-deploy.pub`. Ela cai no usuário `kairo-deploy`, que não tem senha nem grupo `docker` e só consegue rodar o script de deploy (comando forçado no `authorized_keys` e `sudo` só para esse script);
   - cadastre os secrets e a variável do repositório:

     ```sh
     gh secret set HOMOLOG_SSH_KEY < ~/.config/kairo/homolog-deploy
     ssh-keyscan -t ed25519 135.181.47.220 > /tmp/known_hosts  # confira a impressão digital com ssh root@n8n ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub
     gh secret set HOMOLOG_SSH_KNOWN_HOSTS < /tmp/known_hosts
     gh variable set HOMOLOG_DEPLOY_HOST --body kairo-deploy@135.181.47.220
     ```

**Deploy manual:** a partir de um commit, em geral o da `main` atualizada, rode `make homolog-deploy`. Se as migrações falharem, o app anterior continua no ar. O banco continua entre os deploys.

**Quando rodar `make homolog-install` de novo:** sempre que `deploy/server-deploy.sh` ou `deploy/homolog/compose.yaml` mudarem. A partir da SPEC-9, o script de deploy serve também à produção (`deploy/server-deploy.sh`, com o `env.conf` de cada ambiente): depois do merge que a trouxe, rode `make homolog-install` da `main` atualizada, senão o deploy da homologação falha pela checagem de hash. O deploy, manual ou automático, confere o hash dos dois no servidor e falha com "rode make homolog-install" se estiverem diferentes do commit. O deploy nunca envia esses arquivos: assim, a chave do GitHub não consegue mudar como o container roda.

**Voltar para a versão anterior:** no servidor, veja as imagens guardadas (as duas mais recentes) com `docker images kairo`, troque a linha `KAIRO_TAG` do `/opt/kairo-homolog/.env` pela tag anterior e rode `docker compose up -d --wait app` em `/opt/kairo-homolog`. Uma migração já aplicada não é desfeita.

**Log do container:** no servidor, `cd /opt/kairo-homolog && docker compose logs --tail 100 -f app`. O log tem rotação: até 3 arquivos de 10 MB por container.

**Log de erros:** todo erro do servidor do app (página, rota de API, server action, `proxy` e a falha do banco no `/api/health`) sai no log do container como uma linha JSON (ADR 0008). Aqui ela aparece quebrada para facilitar a leitura:

```json
{
  "ts": "2026-11-05T10:00:00.000Z",
  "level": "error",
  "event": "request.error",
  "name": "Error",
  "message": "…",
  "stack": "…",
  "method": "GET",
  "path": "/events/3f2…",
  "routePath": "/events/[id]",
  "routeType": "render",
  "digest": "123"
}
```

O `event` diz de onde o erro veio (`request.error`, `auth.error` para os erros do Better Auth, ou `db.health`). Os erros do `proxy` (por exemplo, a sessão que não pode ser conferida com o banco fora do ar) aparecem com a rota `/proxy`. A linha nunca traz cabeçalhos, cookies, query string nem corpo da requisição. Numa query que falhou, a SQL continua, mas os valores dos parâmetros saem como `params: <omitidos>`, aqui e na impressão de erros do próprio Next. A stack fica em 20 linhas e a mensagem em 1.000 caracteres. Para ver os erros recentes, rode nesta máquina `make homolog-logs`, que lê o log por SSH (como `root`) e mostra um grupo por linha, com a contagem, a última ocorrência, o evento, a rota e a mensagem, e a primeira linha da stack logo abaixo. Os erros da mesma rota com IDs diferentes caem no mesmo grupo. `SINCE` escolhe o período (`30m`, `6h`, `2d`; o padrão é `24h`). As linhas do próprio Next ficam de fora.

O histórico é curto: o log gira em até 30 MB (3 arquivos de 10 MB) e começa do zero a cada deploy, porque o container é recriado. Por isso, abra a issue de um erro logo que ele aparecer.

### Produção

A produção fica no mesmo servidor `n8n` da homologação, em `/opt/kairo-prod`, com o mesmo desenho: Postgres 18 próprio, imagem arm64 gerada nesta máquina e enviada por SSH, e o Nginx Proxy Manager na frente para o HTTPS (ADR 0019, ADR 0007). O domínio fica em `BETTER_AUTH_URL`, no `.env` do servidor, e no proxy host; o `.fabrica/producao.txt` lista o host para o agente não usá-lo em comando.

Não existe deploy automático de produção nem usuário de deploy: só sai da sua máquina, com `make prod-deploy`, de `origin/main`, depois de confirmar. Se a árvore tiver mudanças ou o `HEAD` não for `origin/main`, o comando recusa antes de gerar imagem ou abrir SSH.

**Pré-requisitos nesta máquina:** o mesmo da homologação (`docker buildx` e SSH para `root@n8n`, pela Tailscale). Para outro destino, passe `PROD_HOST=<usuário>@<host>`.

| Comando                                        | O que faz                                                                                                                                                  |
| ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make prod-deploy`                             | Mostra a tag e o servidor e pede confirmação (`s` ou `sim`). Depois publica a imagem, roda as migrações e só então troca o app. Resposta diferente aborta. |
| `make prod-install`                            | Instala no servidor, como `root`, o script de deploy, o `compose.yaml`, o `backup.sh` e o timer do backup. Idempotente.                                    |
| `make prod-user-create EMAIL=<e-mail> [NAME=]` | Cria o usuário da produção ou redefine a senha dele (pede a senha sem mostrar).                                                                            |
| `make prod-backup-status`                      | Mostra o dump mais recente e a idade dele. Sai com erro se não houver dump ou se o mais recente tiver mais de 26 horas.                                    |
| `make prod-backup-verify`                      | Restaura o dump mais recente num banco temporário do Postgres de produção, compara tabelas e migrações com o banco vivo e apaga o temporário.              |
| `make backup-test`                             | Testa o `backup.sh` contra um Postgres 18 descartável nesta máquina (precisa do Docker). Não toca na produção.                                             |

**Backup:** um timer do systemd (`kairo-prod-backup.timer`) roda `backup.sh run` todo dia às 03:30 (horário de São Paulo), com `Persistent=true`: se o servidor estava desligado, roda ao voltar. O dump (`pg_dump -Fc`) fica em `/var/backups/kairo-prod` (`700`, arquivo `600`, de `root`), é conferido com `pg_restore --list` antes de ser aceito e só depois disso os dumps com mais de 30 dias são apagados. Uma falha aparece como unidade `failed` no systemd (`journalctl -u kairo-prod-backup.service`) e em `make prod-backup-status`. O backup guarda só o banco: os segredos do `.env` ficam no seu gerenciador de senhas. O backup está no mesmo servidor (risco aceito no PRD): se o servidor for perdido, ele vai junto.

**Primeira vez no servidor:**

1. Crie um registro `A` de `kairo.blackboxinovacao.com.br` para o IP do servidor, sem o proxy do Cloudflare (como na homologação). O host já está em `.fabrica/producao.txt`; depois do merge, rode `/fabrica:setup` para a fábrica bloquear esse host.
2. Crie a pasta e o `.env` a partir de [`deploy/prod/.env.example`](deploy/prod/.env.example), com segredos **novos**, diferentes dos da homologação (`openssl rand -hex 24` para o Postgres, `openssl rand -base64 32` para o `BETTER_AUTH_SECRET`), um par VAPID próprio (`make vapid-keys`) e, se for usar a captura com linguagem natural, a chave do OpenRouter:

   ```sh
   ssh root@n8n
   mkdir -p /opt/kairo-prod && cd /opt/kairo-prod
   nano .env && chmod 600 .env
   ```

3. Na `main` atualizada, rode `make prod-install` e depois `make prod-deploy`. O deploy sobe o Postgres e o app (`kairo-prod-app`), na rede `npm_default`, sem porta no host.
4. No painel do Nginx Proxy Manager (porta 81 do servidor), crie o proxy host:
   - **Hosts → Proxy Hosts → Add Proxy Host:** domínio de produção, esquema `http`, destino `kairo-prod-app`, porta `3000`, "Block Common Exploits" ligado e **sem Access List** (o login do app é a proteção; a Access List quebraria o PWA, as notificações e a API de leitura, ADR 0003). Na aba "SSL", peça um certificado Let's Encrypt novo. Depois de salvar, edite o proxy host e ligue "Force SSL", "HTTP/2" e "HSTS Enabled" na aba "SSL": na versão 2.14, essas opções não ficam salvas junto com o certificado.
   - **Conferir:** `curl -I http://<domínio>` responde `301` para `https://`; `curl -I https://<domínio>/login` responde `200` com `Strict-Transport-Security`; `curl https://<domínio>/api/health` responde `{"status":"ok","database":"ok"}`.
5. Rode `make prod-user-create EMAIL=<seu e-mail>`.
6. No servidor, rode `systemctl start kairo-prod-backup.service` para o primeiro backup. Na sua máquina, `make prod-backup-status` deve sair com `0` e `make prod-backup-verify` deve terminar com sucesso. `systemctl list-timers kairo-prod-backup.timer` mostra o próximo disparo.

**Voltar para a versão anterior:** a volta é manual, no servidor, e não passa pelo `make prod-deploy` (que só publica o `HEAD` igual a `origin/main`). Veja as imagens guardadas (as duas mais recentes do nome `kairo-prod`) com `docker images kairo-prod`, troque a linha `KAIRO_TAG` do `/opt/kairo-prod/.env` pela tag anterior e rode `docker compose up -d --wait app` em `/opt/kairo-prod`. Uma migração já aplicada não é desfeita: se a versão antiga não entende o banco atual, restaure um backup anterior à migração (abaixo).

**Restaurar um backup sobre a produção** (procedimento manual, nunca automático): o `verify` prova que o dump restaura, mas trocar o banco vivo é um gesto seu, no servidor, em `/opt/kairo-prod`:

1. Pare o app para ninguém escrever no banco: `docker compose stop app`.
2. Guarde o estado atual antes de qualquer coisa: `/usr/local/lib/kairo-prod/backup.sh run`.
3. Escolha o dump em `/var/backups/kairo-prod` (`ls -lt /var/backups/kairo-prod`).
4. Recrie o banco e restaure o dump:

   ```sh
   docker exec kairo-prod-db dropdb -U kairo kairo
   docker exec kairo-prod-db createdb -U kairo kairo
   docker exec -i kairo-prod-db pg_restore -U kairo -d kairo --no-owner --exit-on-error < /var/backups/kairo-prod/<arquivo>.dump
   ```

5. Suba o app: `docker compose up -d --wait app`. Se a versão no ar tiver migrações que o dump não tem, rode `docker compose --profile tools run --rm migrate` antes, para aplicá-las.
6. Confira o app no navegador e rode `make prod-backup-verify` de novo.

**Teste de restauração mensal** (o teste de restauração do PRD): uma vez por mês, rode `make prod-backup-verify` e confira se a contagem de linhas por tabela faz sentido. O comando não altera o banco vivo.

**Log do container:** no servidor, `cd /opt/kairo-prod && docker compose logs --tail 100 -f app`. Os erros em JSON seguem o ADR 0008, e a rotação é de até 3 arquivos de 10 MB por container.

**Segredos:** o `.env` de produção fica só no servidor (`chmod 600`) e no seu gerenciador de senhas. Nada disso entra no repositório.

### Interface

O estilo usa Tailwind CSS v4 e os componentes do [shadcn/ui](https://ui.shadcn.com). Para adicionar um componente:

```sh
pnpm dlx shadcn@latest add <componente>
```

Os componentes ficam em `src/components/ui/`.
