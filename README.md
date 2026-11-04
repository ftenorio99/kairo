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

### Interface

O estilo usa Tailwind CSS v4 e os componentes do [shadcn/ui](https://ui.shadcn.com). Para adicionar um componente:

```sh
pnpm dlx shadcn@latest add <componente>
```

Os componentes ficam em `src/components/ui/`.
