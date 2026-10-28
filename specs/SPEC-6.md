# SPEC-6: Configurar Postgres com Drizzle e ambiente local em Docker

**Issue:** #6 · **PRD:** base (item 2 do fatiamento) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-10-28

## Contexto

O PRD ("Restrições e premissas") fixa PostgreSQL com Drizzle. Hoje o app criado em #2 não tem banco. Esta issue monta a camada de dados que login (F1), tarefas (F2), eventos (F3) e lembretes vão usar, e também o fluxo de migrações de que o deploy e o backup (item 4 do fatiamento) vão depender. Ela não cria tabelas de domínio: cada funcionalidade cria as suas.

## Objetivo

Quem clona o repositório sobe um Postgres local com um comando, aplica as migrações versionadas e roda `make test`, que exercita o banco de verdade localmente e no CI. O app expõe `GET /api/health`, que informa se consegue falar com o banco.

## Comportamento esperado

| Situação                                    | Resultado                                                                                                                                                                                                                                                                           |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cp .env.example .env` e `make db-up`       | Sobe o container `postgres:18-alpine` via Docker Compose, publicado só em `127.0.0.1:5432`, e espera o healthcheck (`pg_isready`) passar. Na primeira subida, cria os bancos `kairo` (desenvolvimento) e `kairo_test` (testes). Rodar de novo com o container já de pé não dá erro. |
| `make db-down`                              | Para e remove o container. O volume nomeado com os dados continua lá: um `make db-up` depois disso mostra os mesmos dados.                                                                                                                                                          |
| `make db-migrate`                           | Aplica no banco de `DATABASE_URL` as migrações pendentes de `drizzle/`. Rodar duas vezes seguidas não dá erro e a segunda vez não aplica nada.                                                                                                                                      |
| `make db-generate`                          | Gera em `drizzle/` uma migração nova a partir das mudanças em `src/db/schema.ts` (para as próximas issues).                                                                                                                                                                         |
| `make test`                                 | Garante o banco de pé (`db-up`) e roda o Vitest. Os testes de banco aplicam as migrações no `kairo_test` antes de rodar e nunca tocam o `kairo`.                                                                                                                                    |
| `make test` sem Docker rodando              | Falha logo no `db-up`, com a mensagem de erro do Docker e código ≠ 0 (nada de falso verde).                                                                                                                                                                                         |
| `GET /api/health` com o banco de pé         | `200` com `{"status":"ok","database":"ok"}` e `Cache-Control: no-store`.                                                                                                                                                                                                            |
| `GET /api/health` com o banco parado        | `503` com `{"status":"error","database":"unavailable"}` em até 10 s. A resposta não traz a URL de conexão, o usuário nem a mensagem de erro do driver. O erro vai para o log do servidor.                                                                                           |
| App ou `make db-migrate` sem `DATABASE_URL` | Falha com a mensagem `DATABASE_URL não definida: copie .env.example para .env`.                                                                                                                                                                                                     |
| `pnpm build` sem `DATABASE_URL`             | O build termina sem erro, porque a conexão só é criada na primeira consulta, nunca na importação do módulo.                                                                                                                                                                         |
| PR aberto ou atualizado                     | O CI roda `make lint` e `make test`, este com o banco subindo pelo mesmo Docker Compose.                                                                                                                                                                                            |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                  | Verificação                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| CA1  | `docker-compose.yml` define o serviço `db` com a imagem `postgres:18-alpine`, a porta publicada só em `127.0.0.1`, um volume nomeado, healthcheck com `pg_isready` e um script de init que cria o banco `kairo_test`. `make db-up` sai com 0 só depois de o banco aceitar conexões, e repetir o comando também sai com 0. | manual (`make db-up; echo $?` duas vezes; `docker compose ps` mostra `healthy`)                   |
| CA2  | Depois de `make db-down` e de um novo `make db-up`, os dados gravados antes continuam lá.                                                                                                                                                                                                                                 | manual (criar uma tabela temporária com `psql`, reiniciar, conferir e apagar)                     |
| CA3  | Existe uma migração inicial versionada em `drizzle/`. `make db-migrate` aplicado num banco vazio registra 1 linha em `drizzle.__drizzle_migrations`, e uma segunda execução sai com 0 sem registrar outra.                                                                                                                | teste de banco + manual                                                                           |
| CA4  | A conexão é lida só de `DATABASE_URL` (app e drizzle-kit) e de `TEST_DATABASE_URL` (testes). Sem a variável, a primeira consulta falha com a mensagem `DATABASE_URL não definida: copie .env.example para .env`, e importar `src/db` não falha.                                                                           | unitário                                                                                          |
| CA5  | `.env.example` é versionado com as variáveis `DATABASE_URL`, `TEST_DATABASE_URL`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` e `POSTGRES_PORT`, com valores só do ambiente local (senha `kairo`) e um comentário dizendo isso. Nenhum `.env` entra no commit.                                                    | manual (`git diff --staged --stat`)                                                               |
| CA6  | O `Makefile` tem os alvos `db-up`, `db-down`, `db-migrate` e `db-generate`. O `make test` depende de `db-up`.                                                                                                                                                                                                             | manual                                                                                            |
| CA7  | `make test` roda dois projetos do Vitest: `unit` (jsdom, os testes que já existem) e `db` (node, arquivos `*.db.test.ts`). Pelo menos um teste do projeto `db` consulta o banco de verdade (`select 1`) e passa.                                                                                                          | manual (saída do `make test` mostra os dois projetos)                                             |
| CA8  | `GET /api/health` responde `200` com `{"status":"ok","database":"ok"}` e o cabeçalho `Cache-Control: no-store` quando o banco está de pé, e `503` com `{"status":"error","database":"unavailable"}` em até 10 s quando o banco está parado, sem dados de conexão no corpo.                                                | unitário (rota com a checagem mockada) + manual (`curl -i` com `make db-up` e com `make db-down`) |
| CA9  | `checkDatabase()` devolve `true` com o banco de teste e `false`, sem lançar erro, para uma URL que aponta para uma porta fechada.                                                                                                                                                                                         | teste de banco                                                                                    |
| CA10 | `pnpm build` termina sem erro, sem `DATABASE_URL` definida e com `cacheComponents` ligado. A rota `/api/health` sai como dinâmica, não pré-renderizada.                                                                                                                                                                   | manual (saída do build)                                                                           |
| CA11 | O workflow `CI` define `DATABASE_URL` e `TEST_DATABASE_URL` com os valores locais do `.env.example` e roda `make test`, que sobe o banco pelo Docker Compose. O PR desta issue mostra o check verde.                                                                                                                      | manual (check do PR)                                                                              |
| CA12 | O `README.md` tem a seção "Banco de dados", com o pré-requisito Docker (Compose v2), o `cp .env.example .env`, os quatro alvos `db-*`, o aviso de que `make test` sobe o banco sozinho e o caminho para criar uma migração nova.                                                                                          | manual                                                                                            |

## Fora de escopo

- Tabelas de domínio (usuário, tarefas, eventos): cada funcionalidade cria as suas, com `make db-generate`.
- Docker de produção, deploy, HTTPS e backup: item 4 do fatiamento. O deploy vai rodar `drizzle-kit migrate`, mas o como fica para aquela issue.
- Seed com dados de exemplo.
- Limpeza entre testes (truncate ou transação por teste): sem tabelas, não há o que limpar. A primeira issue que criar tabela define o padrão.
- Drizzle Studio ou outra interface para ver o banco.
- Playwright e `make e2e`, que seguem como placeholder.

## Desenho técnico

**Arquivos e módulos:**

- `docker-compose.yml`: serviço `db` (`postgres:18-alpine`), `ports: ["127.0.0.1:${POSTGRES_PORT:-5432}:5432"]`, variáveis `POSTGRES_USER`/`POSTGRES_PASSWORD`/`POSTGRES_DB` com padrão `kairo` (`${POSTGRES_USER:-kairo}` etc.), volume nomeado `kairo-pgdata`, healthcheck `pg_isready -U $$POSTGRES_USER -d $$POSTGRES_DB` com intervalo curto e montagem de `docker/postgres/init/` em `/docker-entrypoint-initdb.d/`.
- `docker/postgres/init/01-create-test-db.sql`: `CREATE DATABASE kairo_test;`. Só roda quando o volume é criado. Se o volume já existir, a pessoa recria com `docker compose down -v`, e o README avisa.
- `.env.example`: as seis variáveis do CA5, com `DATABASE_URL=postgres://kairo:kairo@localhost:5432/kairo` e `TEST_DATABASE_URL=postgres://kairo:kairo@localhost:5432/kairo_test`.
- `drizzle.config.ts`: `defineConfig` com `dialect: "postgresql"`, `schema: "./src/db/schema.ts"`, `out: "./drizzle"` e `dbCredentials.url` vindo de `DATABASE_URL`, falhando com a mensagem do CA4 se ela faltar.
- `src/db/schema.ts`: arquivo de schema, sem tabelas por enquanto (só um comentário explicando que cada funcionalidade adiciona as suas aqui).
- `src/db/index.ts`: `getDb()`, que cria na primeira chamada e reaproveita depois o cliente `postgres` e a instância `drizzle(client, { schema })`. Valida `DATABASE_URL` na primeira chamada, não na importação. Usa `connect_timeout: 5` (segundos). Em desenvolvimento, guarda o cliente em `globalThis`, para o hot reload não abrir conexões novas a cada edição.
- `src/db/health.ts`: `checkDatabase(db = getDb()): Promise<boolean>`, que roda `select 1`, devolve `true` ou `false` e registra o erro com `console.error` sem relançar.
- `src/app/api/health/route.ts`: `GET`, que chama `await connection()` (de `next/server`) antes da consulta, para a rota não ser pré-renderizada com `cacheComponents`, e devolve o JSON do CA8 com `Cache-Control: no-store`.
- `drizzle/`: migração inicial gerada com `drizzle-kit generate --custom --name init`, contendo só um comentário SQL que a identifica como marco inicial, mais os metadados que o drizzle-kit criar.
- `vitest.config.mts`: passa a usar `test.projects`, com `unit` (jsdom, `setupFiles` atual, `include: ["src/**/*.test.{ts,tsx}"]`, `exclude: ["src/**/*.db.test.ts"]`) e `db` (`environment: "node"`, `include: ["src/**/*.db.test.ts"]` e `globalSetup: ["src/test/db-global-setup.ts"]`).
- `src/test/db-global-setup.ts`: lê `TEST_DATABASE_URL` (falha com mensagem clara se ela faltar), aplica as migrações com `migrate()` de `drizzle-orm/postgres-js/migrator` e define `DATABASE_URL = TEST_DATABASE_URL` para os testes do projeto `db`.
- `Makefile`: `-include .env` e `export` no topo, para os alvos verem as variáveis locais. Alvos novos (`.PHONY`): `db-up` (`docker compose up -d --wait`), `db-down` (`docker compose down`), `db-migrate` (`pnpm db:migrate`) e `db-generate` (`pnpm db:generate`). O alvo `test` passa a ser `test: db-up`.
- `package.json`: dependências `drizzle-orm` e `postgres`; dependência de dev `drizzle-kit`; scripts `db:generate` (`drizzle-kit generate`) e `db:migrate` (`drizzle-kit migrate`). O lockfile entra no mesmo commit (ADR 0001).
- `.github/workflows/ci.yml`: no job `check`, um bloco `env` com `DATABASE_URL` e `TEST_DATABASE_URL` iguais aos do `.env.example`. Os passos continuam os mesmos, porque o `make test` já sobe o banco. Nenhuma action nova.
- `.prettierignore`: inclui `drizzle/meta/`, se o drizzle-kit gerar esses JSON num formato que o Prettier rejeita.
- `README.md`: seção "Banco de dados" (CA12) e linhas novas na tabela de comandos.

**Dados:** nenhuma tabela de domínio. A única migração é a inicial, sem DDL, que serve para provar o fluxo. O Drizzle registra o que aplicou na tabela `drizzle.__drizzle_migrations`.

**Interfaces:**

- `GET /api/health` → `200 {"status":"ok","database":"ok"}` ou `503 {"status":"error","database":"unavailable"}`, sempre com `Content-Type: application/json` e `Cache-Control: no-store`.
- `getDb()` → instância do Drizzle (`PostgresJsDatabase<typeof schema>`).
- `checkDatabase(db?)` → `Promise<boolean>`.
- Comandos: `make db-up`, `make db-down`, `make db-migrate`, `make db-generate`, e `make test` com o banco.

**Decisões:**

- Driver `postgres` (postgres.js) com `drizzle-orm/postgres-js`: é o driver que a documentação do Drizzle usa nos exemplos de Postgres, é puro JS e já traz pool de conexões e timeout. Alternativa descartada: `pg` (node-postgres), igualmente suportado, mas com tipos à parte (`@types/pg`) e mais configuração de pool.
- Migrações com `drizzle-kit generate` e `migrate`, versionadas em `drizzle/`: cada mudança de schema vira SQL revisável no PR, e o deploy aplica exatamente o mesmo SQL. Alternativa descartada: `drizzle-kit push`, que altera o banco direto, sem histórico, e serve só para protótipo.
- Migração inicial vazia (`--custom`) para provar o fluxo: testa `generate`, `migrate` e a idempotência sem inventar uma tabela que nenhuma funcionalidade pediu. Alternativa descartada: criar uma tabela técnica de exemplo, que ficaria no banco sem uso.
- Postgres 18 (`postgres:18-alpine`): é a major estável mais recente com versões de correção acumuladas, e a mesma tag vai valer na produção (item 4). Alternativa descartada: uma major mais nova recém-lançada, com menos tempo de correções.
- Banco no CI pelo mesmo Docker Compose, via `make test`: um caminho só para subir o banco, com a mesma imagem e o mesmo init localmente e no CI, como pede o "jeito único de testar" do `CLAUDE.md`. Alternativa descartada: `services:` do GitHub Actions, que duplicaria imagem, variáveis e criação do `kairo_test` no YAML, e em que o `db-up` do `make test` brigaria pela porta 5432.
- `make test` sobe o banco sozinho (`test: db-up`): quem roda os testes não precisa lembrar de um passo antes, e o `--wait` evita corrida com o healthcheck. Alternativa descartada: exigir `make db-up` antes, que faria `make test` falhar de forma confusa.
- Banco de teste separado (`kairo_test`), criado pelo init do container: os testes nunca apagam dados de desenvolvimento. Alternativa descartada: usar o mesmo banco `kairo`, que mistura dados de teste e de uso.
- Testes separados em projetos do Vitest pelo sufixo `*.db.test.ts`: os testes de componente continuam em jsdom, os de banco rodam em node com migração prévia, e um comando só roda tudo. Alternativa descartada: dois arquivos de config com dois comandos, que dividiriam o `make test`.
- Rota de saúde em `/api/health`, com `connection()`: dá ao deploy (item 4) um alvo de healthcheck, e o `connection()` é o jeito documentado no Next 16 de tirar a rota da pré-renderização com `cacheComponents`. Alternativa descartada: só um teste de conexão, que não verifica o app rodando.
- Conexão preguiçosa (`getDb()`): o `next build` e os testes de componente importam módulos sem banco. Alternativa descartada: criar o cliente e validar a variável na importação do módulo, que quebraria o build sem `DATABASE_URL`.

**ADR:** `docs/adr/0002-camada-de-dados.md` (driver, migrações versionadas, Postgres 18 e banco real nos testes via Compose), porque vale para todas as issues que tocam o banco e para o deploy.

## Testes

- `src/db/index.test.ts` (projeto `unit`, ambiente node via `// @vitest-environment node`): sem `DATABASE_URL`, importar o módulo não lança erro e `getDb()` lança `DATABASE_URL não definida: copie .env.example para .env` (CA4).
- `src/db/health.db.test.ts` (projeto `db`): `checkDatabase()` devolve `true` com o banco de teste. Com um cliente apontando para `postgres://kairo:kairo@127.0.0.1:1/kairo`, devolve `false` sem lançar erro (CA7, CA9).
- `src/db/migrations.db.test.ts` (projeto `db`): depois do global setup, `drizzle.__drizzle_migrations` tem 1 linha. Uma nova chamada de `migrate()` não lança erro e a contagem continua 1 (CA3).
- `src/app/api/health/route.test.ts` (projeto `unit`, ambiente node): com `@/db/health` mockado e `connection` de `next/server` mockado, `GET` devolve 200 com o corpo e o cabeçalho esperados quando a checagem dá `true`, e 503 com o corpo esperado, sem a URL de conexão, quando dá `false` (CA8).
- Verificações manuais na implementação, registradas no PR: CA1 e CA2 (comandos e `docker compose ps`), CA3 (`make db-migrate` duas vezes), CA5 (`git diff --staged --stat`), CA6, CA7 (saída do `make test`), CA8 (`curl -i localhost:3000/api/health` com o banco de pé e parado, cronometrando o caso parado), CA10 (`env -u DATABASE_URL pnpm build`), CA11 (check do PR) e CA12.
- Comandos: `make lint`, `make test`. `make e2e` segue como placeholder.

## Riscos e dúvidas

- **API do Drizzle:** o drizzle-kit 1.x mudou a estrutura de `drizzle/` (pastas por migração, sem `meta/_journal.json`) e alguns imports. Use a versão estável mais recente, siga a documentação dela e registre no PR qualquer diferença em relação ao descrito aqui. O nome da tabela de controle (`drizzle.__drizzle_migrations`) também deve ser conferido.
- **Volume antigo sem `kairo_test`:** o script de init só roda num volume novo. Quem já tiver um volume precisa rodar `docker compose down -v`. O README avisa.
- **Docker no CI:** o `ubuntu-latest` já traz Docker e Compose v2. Se o `--wait` não estiver disponível na versão instalada, troque por um loop de `pg_isready` no Makefile e registre no PR. É mudança em `.github/` e pede revisão linha por linha.
- **Porta 5432 ocupada** na máquina de alguém: `POSTGRES_PORT` no `.env` muda a porta publicada, e as URLs precisam acompanhar a mudança. O README avisa.
- **Mock de `next/server` no teste da rota:** se `connection()` não puder ser mockado de forma simples, teste uma função pura que monta a resposta e deixe o `GET` só como cola. Registre a escolha no PR.

## Histórico

- 2026-10-28: criação.
- 2026-10-28: aprovada.
