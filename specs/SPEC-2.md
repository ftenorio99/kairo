# SPEC-2: Criar o app Next.js com TypeScript, ESLint, Prettier, Vitest, Makefile e CI

**Issue:** #2 · **PRD:** base (item 1 do fatiamento) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-10-28

## Contexto

O repositório ainda não tem código: só `README.md`, `.gitignore`, `CLAUDE.md` e `docs/prd.md`. Esta issue cria a base sobre a qual todas as funcionalidades do PRD serão construídas, com a stack definida em "Restrições e premissas" (Next.js App Router + TypeScript, Vitest, ESLint + Prettier). O `CLAUDE.md` exige que `make test`, `make lint` e `make e2e` sejam o jeito único de testar o projeto e que o lint rode no CI; a fábrica depende desses comandos para validar cada implementação.

## Objetivo

Qualquer pessoa (ou agente) consegue clonar o repositório, instalar as dependências, subir o app com a página inicial **kairo** e rodar `make lint` e `make test` com sucesso, e todo PR passa automaticamente por lint e testes no GitHub Actions.

## Comportamento esperado

| Situação                                                                           | Resultado                                                                                                                  |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `pnpm install` num clone limpo, com a versão de Node do `.nvmrc`                   | Instala sem erro, respeitando o `pnpm-lock.yaml` versionado.                                                               |
| `pnpm dev` e acesso a `http://localhost:3000/`                                     | Página com o título (`<h1>`) **kairo** e o `<title>` da aba igual a `kairo`. Página em `lang="pt-BR"`.                     |
| `make lint` com o código limpo                                                     | Roda ESLint, checagem do Prettier e checagem de tipos; sai com código 0.                                                   |
| `make lint` com erro de ESLint, arquivo fora do padrão do Prettier ou erro de tipo | Sai com código diferente de 0 e mostra qual arquivo falhou.                                                                |
| `make test`                                                                        | Roda o Vitest uma vez (sem modo watch); sai com 0 se todos os testes passarem e com outro código se algum falhar.          |
| `make e2e`                                                                         | Imprime `Playwright ainda não configurado: veja o fatiamento em docs/prd.md` e sai com código 1, para não dar falso verde. |
| `make format`                                                                      | Aplica o Prettier em todo o projeto (atalho para o desenvolvedor; não roda no CI).                                         |
| PR aberto ou atualizado contra a `main`, e push na `main`                          | O workflow `CI` roda `make lint` e `make test`; o check fica vermelho se algum falhar.                                     |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                | Verificação                                        |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| CA1 | Num clone limpo, `pnpm install --frozen-lockfile` termina sem erro e `pnpm build` gera o build de produção sem erro.                                                                                                                    | manual                                             |
| CA2 | `GET /` responde 200 com um `<h1>` contendo `kairo`, `<title>kairo</title>` e `<html lang="pt-BR">`.                                                                                                                                    | unitário (h1) + manual (title, lang, 200)          |
| CA3 | `make lint` sai com 0 no código entregue e executa, nesta ordem, `eslint .`, `prettier --check .` e `tsc --noEmit`.                                                                                                                     | manual                                             |
| CA4 | `make lint` sai com código ≠ 0 em cada um dos três casos: uma variável não usada (ESLint), um arquivo mal formatado (Prettier) e um erro de tipo (tsc).                                                                                 | manual (introduzir cada erro, conferir e reverter) |
| CA5 | `make test` roda o Vitest em modo `run`, executa pelo menos 1 teste (o da página inicial) e sai com 0; com um teste quebrado de propósito, sai com ≠ 0.                                                                                 | manual                                             |
| CA6 | `make e2e` imprime a mensagem de placeholder e sai com código 1.                                                                                                                                                                        | manual                                             |
| CA7 | O workflow `.github/workflows/ci.yml` roda em `pull_request` e em `push` na `main`, usa o Node do `.nvmrc` e o pnpm com cache, instala com `--frozen-lockfile` e roda `make lint` e `make test`. O PR desta issue mostra o check verde. | manual (check do PR)                               |
| CA8 | O `README.md` tem a seção "Como rodar" com pré-requisitos (Node e pnpm), instalação, `pnpm dev` e os comandos `make`.                                                                                                                   | manual                                             |
| CA9 | Nenhum arquivo gerado (`node_modules/`, `.next/`, `next-env.d.ts`, `coverage/`) entra no commit; o `pnpm-lock.yaml` entra.                                                                                                              | manual (`git status` / `git diff --staged`)        |

## Fora de escopo

- Banco de dados e Drizzle, login, Playwright, Docker e deploy: cada um tem issue própria no fatiamento.
- Componentes do shadcn/ui além dos que o `shadcn init` instala (o `Button`): cada componente entra com a issue de tela que o usar.
- Build de produção no CI: entra com a issue de deploy; aqui o CI fica em lint e testes, como pede a issue.
- Regra de proteção de branch exigindo o check verde: é configuração do repositório no GitHub, feita pelo usuário se quiser.
- Página inicial com conteúdo além do nome **kairo** (a visão do dia como tela inicial vem com F4).

## Desenho técnico

**Arquivos e módulos:**

- `package.json`: nome `kairo`, `"private": true`, `"packageManager": "pnpm@<versão>"`, `"engines": { "node": ">=24 <25" }` e scripts `dev`, `build`, `start`, `lint` (`eslint .`), `format` (`prettier --write .`), `format:check` (`prettier --check .`), `typecheck` (`tsc --noEmit`), `test` (`vitest run`).
- `pnpm-lock.yaml`: versionado.
- `.nvmrc`: `24`.
- `tsconfig.json`: o gerado pelo Next.js, com `strict: true` e o alias `@/*` → `./src/*`.
- `next.config.ts`: padrão, sem opções extras.
- `src/app/layout.tsx`: layout raiz com `<html lang="pt-BR">` e `metadata` com `title: "kairo"` e uma `description` curta.
- `src/app/page.tsx`: página inicial com `<main>` e `<h1>kairo</h1>`.
- `src/app/page.test.tsx`: teste de exemplo da página inicial.
- `src/app/globals.css`: importa o Tailwind e define os tokens de tema (variáveis CSS) gerados pelo `shadcn init`.
- `next.config.ts`: além do padrão gerado, a regra do Turbopack que aplica o loader `@tailwindcss/turbopack` aos arquivos CSS (Tailwind v4, configurado em CSS, sem `tailwind.config` nem `postcss.config`).
- `components.json`: configuração do shadcn/ui (estilo, cor base, aliases `@/components`, `@/components/ui`, `@/lib/utils`).
- `src/lib/utils.ts`: função `cn` usada pelos componentes do shadcn/ui.
- `src/components/ui/button.tsx`: componente `Button` instalado pelo `shadcn init`.
- `eslint.config.mjs`: flat config com `eslint-config-next` (core-web-vitals + typescript) e `eslint-config-prettier` por último, ignorando `.next/`, `node_modules/` e `next-env.d.ts`.
- `.prettierrc.json` e `.prettierignore`: padrão do Prettier com `singleQuote: false`, `semi: true` e `trailingComma: "all"`; o ignore cobre `.next/`, `node_modules/`, `coverage/`, `pnpm-lock.yaml`.
- `vitest.config.ts`: `@vitejs/plugin-react`, ambiente `jsdom`, alias `@` → `src`, `include: ["src/**/*.test.{ts,tsx}"]`, `setupFiles` com `src/test/setup.ts`.
- `src/test/setup.ts`: importa `@testing-library/jest-dom/vitest` e chama `cleanup` depois de cada teste.
- `Makefile`: alvos `.PHONY` `install`, `dev`, `lint`, `format`, `test` e `e2e`, todos delegando para `pnpm`, exceto o `e2e` (placeholder descrito acima).
- `.github/workflows/ci.yml`: workflow `CI`, job `check` em `ubuntu-latest`, com `actions/checkout`, `pnpm/action-setup`, `actions/setup-node` (`node-version-file: .nvmrc`, `cache: pnpm`), `pnpm install --frozen-lockfile`, `make lint` e `make test`. Permissões mínimas (`contents: read`) e `concurrency` cancelando execuções antigas do mesmo PR.
- `README.md`: substituir "A definir" pela seção "Como rodar".
- `.gitignore`: já cobre o necessário; alterar só se a criação do app gerar algo não coberto.

**Dados:** nenhum.

**Interfaces:**

- Rota `GET /` (página inicial, Server Component sem dados).
- Comandos: `make install`, `make dev`, `make lint`, `make format`, `make test`, `make e2e`.

**Decisões:**

- pnpm como gerenciador de pacotes, com a versão fixada em `packageManager` — instalação mais rápida e lockfile estrito, e o CI usa a mesma versão via `pnpm/action-setup`. Alternativa descartada: npm, que funcionaria, mas é mais lento e não fixa a própria versão por padrão.
- Node 24 (LTS ativo em 2026-10) fixado em `.nvmrc` e `engines` — é a linha LTS com suporte mais longo e a mesma versão vale para dev, CI e o futuro Docker. Alternativa descartada: Node 22, já em manutenção.
- Next.js na versão estável mais recente da linha 16 no momento da implementação, criado com `create-next-app` (TypeScript, App Router, `src/`, ESLint, Tailwind) e depois ajustado — evita montar a configuração à mão. Alternativa descartada: configuração manual do zero, mais sujeita a erro.
- Código em `src/` com alias `@/*` — separa o código da aplicação dos arquivos de configuração da raiz, que vão crescer (Drizzle, Playwright, Docker). Alternativa descartada: `app/` na raiz.
- ESLint chamado direto (`eslint .`) com flat config — o `next lint` foi removido no Next.js 16. Alternativa descartada: `next lint`.
- Prettier separado do ESLint, com `eslint-config-prettier` desligando regras de estilo conflitantes — cada ferramenta cuida de uma coisa e o erro de formatação aparece claro. Alternativa descartada: `eslint-plugin-prettier`, mais lento e com mensagens piores.
- `make lint` também roda `tsc --noEmit` — o Vitest não checa tipos e o CI não faz build, então sem isso um erro de tipo passaria. Alternativa descartada: alvo `make typecheck` separado, que o CI teria de chamar à parte.
- Teste de exemplo renderiza a página inicial com Testing Library em `jsdom` — já deixa pronta a infraestrutura de teste de componentes que as issues de telas vão usar. Alternativa descartada: teste de uma função pura, que não exercitaria React nem o alias `@`.
- Tailwind CSS v4 como framework de CSS e shadcn/ui como base de componentes, configurados já nesta issue (pedido do usuário na implementação) — as telas seguintes começam com o mesmo sistema de estilo e os tokens de tema já preparam o modo escuro (F16). Componentes são adicionados sob demanda com `pnpm dlx shadcn add <componente>`. Alternativa descartada: adiar a decisão para F6/F16, como previa a primeira versão da spec.
- `make e2e` sai com código 1 até o Playwright entrar — um placeholder verde esconderia que não há testes ponta a ponta. Alternativa descartada: sair com 0 e só avisar.

**ADR:** `docs/adr/0001-toolchain-do-projeto.md` (pnpm, Node 24, layout em `src/`, lint com tipos), porque vale para todas as issues seguintes.

## Testes

- `src/app/page.test.tsx` (Vitest + Testing Library): renderiza `<Home />` e confere que existe um heading de nível 1 com o texto `kairo` (CA2, CA5).
- Verificações manuais na implementação, registradas no PR: CA1 (install e build), CA2 (`curl -s localhost:3000` mostrando title, lang e h1), CA3 e CA4 (introduzir e reverter cada um dos três erros), CA5 (quebrar o teste e reverter), CA6 (`make e2e; echo $?`), CA9 (`git diff --staged --stat`).
- CA7: check `CI` verde no próprio PR desta issue.
- Comandos: `make lint`, `make test`. `make e2e` ainda é placeholder.

## Riscos e dúvidas

- A máquina local não tem Node nem pnpm instalados hoje (verificado em 2026-10-28). Antes de implementar, é preciso instalar o Node 24 (por exemplo, via `fnm` ou `nvm`) e habilitar o pnpm (`corepack enable`).
- `create-next-app` gera arquivos de exemplo (SVGs em `public/`, CSS de exemplo, `next lint` em versões antigas); eles devem ser removidos ou ajustados para o código entregue ficar mínimo.
- `eslint-config-next` em flat config mudou entre versões; se a importação diferir da descrita, seguir a documentação da versão instalada e registrar no PR.
- O Prettier vai checar também `CLAUDE.md`, `docs/` e `specs/`; se reformatar esses arquivos, o commit de formatação deve ir separado (`style: formata documentos com prettier`).

## Histórico

- 2026-10-28: criação.
- 2026-10-28: aprovada (label `spec-aprovada`).
- 2026-10-28: inclui Tailwind CSS e a configuração base do shadcn/ui no escopo, a pedido do usuário no início da implementação.
