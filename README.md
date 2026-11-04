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

**Pré-requisitos nesta máquina:** o `docker buildx` (no Ubuntu, `sudo apt install docker-buildx`) e acesso por SSH a `root@n8n`, pela Tailscale. Para outro destino, passe `HOMOLOG_HOST=<usuário>@<host>` aos comandos.

| Comando                                           | O que faz                                                                                             |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `make homolog-build`                              | Gera a imagem `kairo:<sha-curto>` do commit atual para `linux/arm64`, sem emulação.                   |
| `make homolog-deploy`                             | Gera a imagem, envia ao servidor, roda as migrações e só então troca o app. Recusa com a árvore suja. |
| `make homolog-user-create EMAIL=<e-mail> [NAME=]` | Cria o usuário da homologação ou redefine a senha dele (pede a senha sem mostrar).                    |

**Primeira vez no servidor:**

1. Crie a pasta e o `.env` a partir de [`deploy/homolog/.env.example`](deploy/homolog/.env.example), com segredos gerados lá mesmo (`openssl rand -hex 24` para a senha do Postgres e `openssl rand -base64 32` para o `BETTER_AUTH_SECRET`):

   ```sh
   ssh root@n8n
   mkdir -p /opt/kairo-homolog && cd /opt/kairo-homolog
   nano .env && chmod 600 .env
   ```

2. Rode `make homolog-deploy` nesta máquina. Ele sobe o Postgres e o app (`kairo-homolog-app`), na rede `npm_default`, sem porta no host.
3. No painel do Nginx Proxy Manager (porta 81 do servidor):
   - **Access Lists → Add Access List:** nome `kairo-homolog`, com "Satisfy Any" desligado e, em "Authorization", o usuário e a senha da homologação (guarde-os no seu gerenciador de senhas). Em "Rules", crie a regra `Allow` `all`: na versão 2.14, uma lista sem regras gera um `deny all` e tudo responde 403.
   - **Hosts → Proxy Hosts → Add Proxy Host:** domínio `kairo-homolog.blackboxinovacao.com.br`, esquema `http`, destino `kairo-homolog-app`, porta `3000`, "Block Common Exploits" ligado e "Access List" `kairo-homolog`. Na aba "SSL", peça um certificado Let's Encrypt novo. Depois de salvar, edite o Proxy Host e ligue "Force SSL" e "HTTP/2" na aba "SSL": na versão 2.14, essas opções não ficam salvas na criação junto com o certificado.
   - **Conferir:** `curl -I http://kairo-homolog.blackboxinovacao.com.br` responde `301` para `https://`, e `curl -I https://kairo-homolog.blackboxinovacao.com.br/login` responde `401` sem a senha.
4. Rode `make homolog-user-create EMAIL=<seu e-mail>`.

**Deploy:** a partir de um commit, em geral o da `main` atualizada, rode `make homolog-deploy`. Se as migrações falharem, o app anterior continua no ar. O banco continua entre os deploys.

**Voltar para a versão anterior:** no servidor, veja as imagens guardadas (as duas mais recentes) com `docker images kairo`, troque a linha `KAIRO_TAG` do `/opt/kairo-homolog/.env` pela tag anterior e rode `docker compose up -d --wait app` em `/opt/kairo-homolog`. Uma migração já aplicada não é desfeita.

**Log do container:** no servidor, `cd /opt/kairo-homolog && docker compose logs --tail 100 -f app`. O log tem rotação: até 3 arquivos de 10 MB por container.

### Interface

O estilo usa Tailwind CSS v4 e os componentes do [shadcn/ui](https://ui.shadcn.com). Para adicionar um componente:

```sh
pnpm dlx shadcn@latest add <componente>
```

Os componentes ficam em `src/components/ui/`.
