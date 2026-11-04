# ADR 0001: Toolchain do projeto (pnpm, Node LTS, src/ e lint com tipos)

**Status:** aceito · **Data:** 2026-10-28 · **Origem:** issue #2

> **Atualização (2026-11-04):** o Node passou de 24 para 26, a LTS atual, no `.nvmrc`, no `engines` e no `@types/node`. A decisão continua a mesma: fixar a LTS ativa nos dois lugares. Como o Node deixou de trazer o Corepack a partir da versão 25, ele agora é instalado à parte (`npm install -g corepack`).

## Contexto

O PRD fixa a stack (Next.js App Router + TypeScript, Vitest, Playwright, ESLint + Prettier, Docker no Hetzner), mas não define gerenciador de pacotes, versão do Node nem organização das pastas. Essas escolhas valem para todas as issues seguintes, para o CI e para a imagem Docker do deploy, e o `CLAUDE.md` exige que `make test`, `make lint` e `make e2e` sejam o jeito único de testar o projeto.

## Decisão

Usar pnpm com a versão fixada em `packageManager` e o `pnpm-lock.yaml` versionado; Node LTS (hoje o 26) fixado em `.nvmrc` e `engines`; código da aplicação em `src/` com o alias `@/*`; e `make lint` rodando ESLint, `prettier --check` e `tsc --noEmit`.

## Alternativas consideradas

| Alternativa                          | Por que não                                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------------------------- |
| npm                                  | Funciona, mas é mais lento e não fixa a própria versão por padrão.                          |
| Node 22                              | Já está em manutenção; a imagem Docker teria de migrar antes do fim do piloto.              |
| `app/` na raiz                       | Mistura o código com a configuração da raiz, que vai crescer (Drizzle, Playwright, Docker). |
| Checagem de tipos só no `next build` | O CI não faz build nesta fase; um erro de tipo passaria pelo PR.                            |

## Consequências

- Dev, CI e Docker usam a mesma versão de Node (`.nvmrc`) e de pnpm (`packageManager`).
- Toda dependência nova entra com `pnpm add` e o lockfile atualizado no mesmo commit.
- Importações internas usam `@/...` em vez de caminhos relativos longos.
- `make lint` fica um pouco mais lento por causa do `tsc`, em troca de pegar erros de tipo em todo PR.
- Quem desenvolve precisa do Node da `.nvmrc` e do pnpm (via `npm install -g corepack && corepack enable`) instalados.
