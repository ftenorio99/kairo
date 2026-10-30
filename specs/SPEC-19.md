# SPEC-19: Configurar Playwright com make e2e, CI e teste do login

**Issue:** #19 · **PRD:** F1 (teste do login) e a stack do PRD (Playwright) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-10-30

## Contexto

O PRD fixa o Playwright na stack, e o `CLAUDE.md` diz que `make test`, `make lint` e `make e2e` são o jeito único de testar o projeto. Desde a SPEC-2, o `make e2e` é um placeholder que falha de propósito. Nenhum item do fatiamento do PRD cobria essa configuração, e a triagem da #11 a separou nesta issue, no M2. Ela prepara o terreno para os testes de ponta a ponta das telas de tarefas (#11) e das próximas funcionalidades. O primeiro teste cobre o login de usuário único (F1, #8).

## Objetivo

`make e2e` sobe o app de verdade contra um banco isolado e roda os testes do Playwright no Chromium, local e no CI, e o fluxo do login (entrar, ver a página inicial e sair) fica coberto por um teste.

## Comportamento esperado

| Situação                                                                                   | Resultado                                                                                                                                                                                                                                                                              |
| ------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make e2e` numa máquina com Docker, `.env` copiado do exemplo e as dependências instaladas | Sobe o banco (`db-up`), instala o Chromium do Playwright se faltar, prepara o banco `kairo_e2e` (cria se não existir, aplica as migrações, limpa as tabelas e cria o usuário de teste), faz `next build` e `next start` na porta 3100 e roda os testes. Sai com 0 quando todos passam. |
| Um teste falha                                                                             | `make e2e` sai com código ≠ 0, e o relatório HTML fica em `playwright-report/` com o trace e o print da falha.                                                                                                                                                                         |
| `make dev` rodando na porta 3000 ao mesmo tempo                                            | Não conflita: o servidor dos testes usa a porta 3100 e o banco `kairo_e2e`.                                                                                                                                                                                                            |
| Volume do Postgres criado antes desta issue                                                | Funciona sem recriar o volume: o banco `kairo_e2e` é criado pelo setup dos testes, não pelo script de init.                                                                                                                                                                            |
| `E2E_DATABASE_URL` não definida                                                            | O setup falha com "E2E_DATABASE_URL não definida: copie .env.example para .env".                                                                                                                                                                                                       |
| PR aberto ou push na `main`                                                                | O workflow `CI` roda um job `e2e`, em paralelo ao `check`, com `make e2e`. Se falhar, o relatório do Playwright fica disponível como artefato do job por 7 dias.                                                                                                                       |

Fluxo coberto pelo teste do login (`e2e/login.spec.ts`):

1. Sem sessão, abre `/` e cai em `/login`.
2. Preenche "E-mail" e "Senha" com o usuário de teste e clica em "Entrar".
3. Chega em `/` e vê o título "kairo" e o botão "Sair".
4. Clica em "Sair" e volta para `/login`.
5. Abre `/` de novo e é levado para `/login`: a sessão não vale mais.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Verificação                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| CA1  | `@playwright/test` entra como dependência de dev, com o lockfile atualizado no mesmo commit, e o script `e2e` (`playwright test`) é criado no `package.json`.                                                                                                                                                                                                                                                                                                                    | manual (diff)                                                         |
| CA2  | `make e2e` deixa de ser placeholder: sobe o banco, instala o Chromium se faltar e roda o Playwright, saindo com 0 quando os testes passam.                                                                                                                                                                                                                                                                                                                                       | manual (`make e2e; echo $?`)                                          |
| CA3  | Com um teste quebrado de propósito (ex.: esperar o texto "kairox"), `make e2e` sai com código ≠ 0 e gera `playwright-report/` com o trace da falha. A quebra é revertida antes do commit.                                                                                                                                                                                                                                                                                        | manual                                                                |
| CA4  | Os testes rodam contra `next build` + `next start` na porta 3100, com `DATABASE_URL` apontando para `kairo_e2e` e `BETTER_AUTH_URL=http://localhost:3100`, sem reaproveitar um servidor já de pé. Com `make dev` na porta 3000, `make e2e` passa do mesmo jeito.                                                                                                                                                                                                                 | leitura da config + manual                                            |
| CA5  | O setup cria o banco `kairo_e2e` quando ele não existe, aplica as migrações de `drizzle/`, limpa as tabelas de dados (`task`, `verification`, `session`, `account`, `user`) e cria o usuário de teste com `createOrResetUser`. Rodar `make e2e` duas vezes seguidas passa nas duas. Os bancos `kairo` e `kairo_test` não são tocados.                                                                                                                                            | e2e (setup) + manual (duas execuções e contagem de linhas em `kairo`) |
| CA6  | Sem `E2E_DATABASE_URL`, o setup falha com a mensagem da tabela.                                                                                                                                                                                                                                                                                                                                                                                                                  | manual                                                                |
| CA7  | O teste do login cobre os 5 passos do fluxo acima e passa.                                                                                                                                                                                                                                                                                                                                                                                                                       | e2e                                                                   |
| CA8  | O workflow `CI` ganha o job `e2e`, com as mesmas variáveis do `check` mais `E2E_DATABASE_URL`, cache dos navegadores do Playwright e upload de `playwright-report/` como artefato quando falhar. Actions novas fixadas pelo SHA, como as existentes. O check do PR fica verde com os jobs `check` e `e2e`.                                                                                                                                                                       | manual (check do PR)                                                  |
| CA9  | `.env.example` ganha `E2E_DATABASE_URL=postgres://kairo:kairo@localhost:5432/kairo_e2e`, e o `README.md` troca a linha do placeholder por uma seção "Testes de ponta a ponta": o que o `make e2e` faz, a primeira execução (download do Chromium; no Linux, `pnpm exec playwright install-deps chromium` se faltarem bibliotecas do sistema), onde fica o relatório (`pnpm exec playwright show-report`) e a convenção de pastas. A frase sobre o CI passa a citar o `make e2e`. | manual                                                                |
| CA10 | `make lint` cobre `e2e/` e `playwright.config.ts` (ESLint, Prettier e `tsc`), e o `make test` continua igual: o Vitest não pega os arquivos de `e2e/`.                                                                                                                                                                                                                                                                                                                           | manual (`make lint`, `make test`)                                     |

## Fora de escopo

- Testes de ponta a ponta das telas de tarefas (#11): entram depois desta issue e da #11.
- Firefox, WebKit e viewport de celular. Só o Chromium de desktop por enquanto; os outros entram quando houver tela que dependa deles.
- Prints para revisão de produto (o "prints" do `CLAUDE.md`): o Playwright fica pronto para isso, mas nenhum fluxo de prints é criado aqui.
- Casos de erro do login (senha errada, rate limit): já cobertos por testes de banco e unitários da #8.
- Preview por PR e deploy (#9).
- Tornar o job `e2e` obrigatório na proteção da `main`: é configuração do GitHub, feita pelo usuário se quiser.

## Desenho técnico

**Arquivos e módulos:**

- `package.json`: `@playwright/test` (1.64.x) em `devDependencies` e o script `"e2e": "playwright test"`. Lockfile no mesmo commit (ADR 0001).
- `playwright.config.ts` (raiz):
  - `testDir: "e2e"`, `fullyParallel: false` e `workers: 1`, porque todos os testes dividem o mesmo banco e o mesmo usuário;
  - `retries: process.env.CI ? 2 : 0`, `forbidOnly: !!process.env.CI`, `reporter` com `html` (`open: "never"`) e `list`;
  - `use: { baseURL: "http://localhost:3100", trace: "on-first-retry", screenshot: "only-on-failure" }`;
  - projetos `setup` (`testMatch: /.*\.setup\.ts/`) e `chromium` (`devices["Desktop Chrome"]`, `dependencies: ["setup"]`);
  - `webServer`: `command: "pnpm build && pnpm start --port 3100"`, `url: "http://localhost:3100/api/health"`, `reuseExistingServer: false`, `timeout: 180_000`, `env` com `DATABASE_URL` igual a `E2E_DATABASE_URL`, `BETTER_AUTH_URL=http://localhost:3100` e o `BETTER_AUTH_SECRET` do ambiente. Se `E2E_DATABASE_URL` faltar, a config lança com a mensagem do CA6.
- `e2e/test-user.ts`: `E2E_USER` com e-mail `e2e@kairo.test`, nome `E2E` e uma senha fixa de pelo menos 12 caracteres. Não é segredo: só existe no banco `kairo_e2e`.
- `e2e/db.setup.ts`: o projeto `setup`. Valida `E2E_DATABASE_URL`, conecta no banco `postgres` do mesmo servidor e roda `CREATE DATABASE kairo_e2e` se ele não estiver em `pg_database` (o nome vem da URL), aplica as migrações com o migrador do Drizzle (mesmo `migrationsFolder` de `src/test/db-global-setup.ts`), aponta `process.env.DATABASE_URL` para o banco de e2e, faz o `truncate ... cascade` das tabelas do CA5 e chama `createOrResetUser(E2E_USER)`.
- `e2e/login.spec.ts`: o teste do fluxo, usando seletores acessíveis (`getByLabel("E-mail")`, `getByLabel("Senha")`, `getByRole("button", { name: "Entrar" })`, `getByRole("heading", { name: "kairo" })`, `getByRole("button", { name: "Sair" })`) e `expect(page).toHaveURL(...)`.
- `Makefile`: o alvo `e2e` passa a depender de `db-up` e roda `pnpm exec playwright install chromium` (não baixa de novo se já estiver instalado) e `pnpm e2e`. O comentário do placeholder sai.
- `.github/workflows/ci.yml`: job `e2e` com `runs-on: ubuntu-latest`, o mesmo bloco `env` do `check` mais `E2E_DATABASE_URL`, e os passos:
  1. checkout, pnpm, Node e `pnpm install --frozen-lockfile`, iguais ao `check`;
  2. `actions/cache` de `~/.cache/ms-playwright`, com a chave pela versão do `@playwright/test` resolvida no lockfile;
  3. `pnpm exec playwright install --with-deps chromium` sem cache e `pnpm exec playwright install-deps chromium` com cache;
  4. `make e2e`;
  5. `actions/upload-artifact` de `playwright-report/` com `if: failure()` e `retention-days: 7`.
- `.env.example`: `E2E_DATABASE_URL` (CA9).
- `.gitignore`: já ignora `test-results/`, `playwright-report/` e `playwright/.cache/`; entra só `blob-report/`.
- `README.md`: seção "Testes de ponta a ponta" e as linhas de comandos e CI (CA9).

**Dados:** nenhuma tabela nova. Um banco novo, `kairo_e2e`, no mesmo Postgres do Docker Compose, criado e migrado pelo setup dos testes.

**Interfaces:**

- Comando: `make e2e`.
- Variável: `E2E_DATABASE_URL`.
- Convenção: testes em `e2e/*.spec.ts`; preparação em `e2e/*.setup.ts`.

**Decisões:**

- **Banco próprio para os testes de ponta a ponta (`kairo_e2e`):** o servidor dos testes é um processo separado do Playwright, e dividir banco com outro uso deixaria um apagar os dados do outro. Alternativas descartadas: o `kairo_test`, que o Vitest limpa a cada arquivo e quebraria um `make test` rodando junto; e o `kairo` de desenvolvimento, que perderia os dados do usuário a cada execução.
- **Banco criado pelo setup dos testes:** funciona com volumes já existentes, sem `docker compose down -v`. Alternativa descartada: acrescentar o `CREATE DATABASE` em `docker/postgres/init/`, que só roda na criação do volume.
- **App com `next build` + `next start`:** a doc do Next 16 recomenda rodar os testes contra o código de produção, que se comporta como o deploy e não compila as páginas na primeira visita (fonte comum de timeout). Alternativa descartada: `next dev`, que sobe mais rápido, mas é menos fiel e mais instável. O custo é o build a cada `make e2e`.
- **Porta 3100 e servidor nunca reaproveitado:** garante que o servidor testado aponta para `kairo_e2e` e começa com o rate limit do login zerado. Alternativa descartada: `reuseExistingServer` fora do CI, como no exemplo da doc, que reaproveitaria um `make dev` ligado no banco de desenvolvimento.
- **Preparação num projeto `setup` com `dependencies`:** é a opção que a doc do Playwright recomenda, e a preparação aparece no relatório e no trace. Alternativa descartada: `globalSetup`, que não aparece no relatório.
- **Só Chromium de desktop, um worker:** cobre o fluxo com o menor tempo de CI; os testes dividem o banco e o usuário. Alternativa descartada: os três navegadores do exemplo padrão, que triplicam o tempo sem tela que justifique.
- **Job `e2e` separado do `check`:** roda em paralelo e mostra a falha num check próprio. Alternativa descartada: um passo a mais no `check`, que deixaria o job mais longo e misturaria lint, unidade e ponta a ponta.

**Fontes da documentação:**

- Next.js 16.4.3: `node_modules/next/dist/docs/01-app/02-guides/testing/playwright.md` (recomendação de rodar contra o build de produção, `webServer`, `baseURL`).
- @playwright/test 1.64.1 (versão do registro npm em 2026-10-29): Context7 `/microsoft/playwright`, versão não confirmada (o índice tem até 1.63.0). Foram consultados `webServer` (`command`, `url`, `reuseExistingServer`, `timeout`) e projetos `setup` com `dependencies`. O `env` do `webServer`, `install --with-deps`, `install-deps` e o caminho de cache `~/.cache/ms-playwright`: não verificados.
- drizzle-orm 0.45.x: o migrador já usado em `src/test/db-global-setup.ts`; sem consulta nova.

**ADR:** `docs/adr/0005-testes-de-ponta-a-ponta.md` (proposto).

## Testes

- `e2e/db.setup.ts` (CA5, CA6): prepara o banco e o usuário; falha cedo sem `E2E_DATABASE_URL`.
- `e2e/login.spec.ts` (CA7): os 5 passos do fluxo, com as asserções de URL e dos elementos da tela.
- Verificações manuais, registradas no PR: CA1 (diff), CA2 e CA3 (`make e2e; echo $?`, com e sem a quebra), CA4 (com `make dev` ligado), CA5 (duas execuções seguidas e a contagem de linhas da tabela `user` em `kairo` antes e depois), CA6 (sem a variável), CA8 (checks do PR), CA9 (leitura do README e do `.env.example`), CA10 (`make lint`, `make test`).
- Comandos: `make lint`, `make test`, `make e2e`.

## Riscos e dúvidas

- **Cookies de sessão em `next start`:** com `NODE_ENV=production`, o Better Auth pode marcar o cookie como `Secure`. O Chromium aceita cookie `Secure` em `http://localhost`, e o `BETTER_AUTH_URL` em `http` tende a desligar a flag, mas, se o login não persistir, conferir `advanced.useSecureCookies` na doc do Better Auth antes de mexer na config de produção.
- **Tempo do `make e2e`:** o `next build` acrescenta de 30 s a 1 min por execução. Se incomodar, dá para rever o `next dev` depois, com a spec atualizada.
- **Build ao lado do `make dev`:** o Next 16 separa a saída do dev (`.next/dev`) da do build, então os dois devem conviver. Se houver conflito, a saída é usar `distDir` próprio para o build dos testes.
- **Bibliotecas do sistema no Linux local:** o Chromium do Playwright pode exigir pacotes que só o `install-deps` (com `sudo`) instala. O README explica; o `make e2e` não roda `sudo`.
- **SHAs das actions novas (`actions/cache`, `actions/upload-artifact`):** devem ser os da versão estável atual, conferidos no GitHub na implementação.

## Histórico

- 2026-10-29: criação.
- 2026-10-30: aprovada.
