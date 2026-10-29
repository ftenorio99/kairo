# kairo

Agenda pessoal e lista de tarefas, projeto piloto da fábrica de software pessoal. Requisitos do produto em `docs/prd.md`.

## Como rodar

### Pré-requisitos

- Node.js 24 (a versão está em `.nvmrc`; com `fnm` ou `nvm`, rode `fnm use` ou `nvm use`)
- pnpm, habilitado pelo Corepack: `corepack enable` (a versão está no campo `packageManager` do `package.json`)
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

| Comando            | O que faz                                                                    |
| ------------------ | ---------------------------------------------------------------------------- |
| `make lint`        | ESLint, checagem do Prettier e checagem de tipos (`tsc --noEmit`), em ordem. |
| `make format`      | Aplica o Prettier em todo o projeto.                                         |
| `make test`        | Sobe o banco (`db-up`) e roda os testes com o Vitest (uma vez, sem watch).   |
| `make e2e`         | Placeholder: falha até o Playwright ser configurado.                         |
| `make db-*`        | Comandos do banco de dados: veja a seção "Banco de dados".                   |
| `make user-create` | Cria o usuário único ou redefine a senha dele: veja a seção "Login".         |

O CI (GitHub Actions) roda `make lint` e `make test` em todo PR e em todo push na `main`.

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

### Interface

O estilo usa Tailwind CSS v4 e os componentes do [shadcn/ui](https://ui.shadcn.com). Para adicionar um componente:

```sh
pnpm dlx shadcn@latest add <componente>
```

Os componentes ficam em `src/components/ui/`.
