# ADR 0002: Camada de dados (postgres.js, migrações versionadas, Postgres 18 e banco real nos testes)

**Status:** proposto · **Data:** 2026-10-28 · **Origem:** issue #6

## Contexto

O PRD fixa PostgreSQL com Drizzle, mas não define o driver de conexão, como o schema evolui, qual versão do Postgres usar nem como os testes acessam o banco. Essas escolhas valem para todas as funcionalidades que guardam dados (F1, F2, F3 e as seguintes) e para o deploy com backup (item 4 do fatiamento). O `CLAUDE.md` exige que `make test` seja o jeito único de testar, localmente e no CI.

## Decisão

Usar o driver `postgres` (postgres.js) com `drizzle-orm/postgres-js`, com a conexão lida de `DATABASE_URL` e criada só na primeira consulta. Toda mudança de schema vira migração SQL gerada por `drizzle-kit generate` e versionada em `drizzle/`, e o banco só muda por `drizzle-kit migrate` (nunca por `push`). O Postgres é a imagem `postgres:18-alpine`, a mesma do desenvolvimento, do CI e da produção. Os testes de banco rodam contra um Postgres real, num banco separado (`kairo_test`), que o `make test` sobe pelo mesmo `docker-compose.yml` localmente e no CI.

## Alternativas consideradas

| Alternativa                                          | Por que não                                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Driver `pg` (node-postgres)                          | Igualmente suportado, mas pede `@types/pg` e mais configuração de pool. Nada nele pesa a favor neste projeto.                  |
| `drizzle-kit push`                                   | Altera o banco sem deixar histórico: não dá para revisar no PR nem reproduzir no deploy.                                       |
| Major do Postgres mais nova, recém-lançada           | Tem menos tempo de correções. Trocar de major depois exige dump e restore, então vale começar numa versão madura.              |
| `services:` do GitHub Actions no CI                  | Duplica no YAML a imagem, as variáveis e a criação do banco de teste, e cria um segundo jeito de subir o banco além do `make`. |
| Banco em memória ou mock nos testes (pg-mem, PGlite) | Não reproduz o Postgres de verdade (tipos, constraints, SQL gerado), justamente o que os testes de banco precisam conferir.    |

## Consequências

- Cada issue que mexe em tabela edita `src/db/schema.ts`, roda `make db-generate` e commita o SQL gerado no mesmo PR. A revisão confere esse SQL.
- O deploy (item 4) aplica `drizzle-kit migrate` antes de subir o app e usa a mesma tag `postgres:18`.
- Quem desenvolve precisa do Docker com Compose v2. O `make test` falha se o Docker não estiver rodando.
- O CI fica um pouco mais lento por baixar a imagem do Postgres e esperar o healthcheck.
- Testes que tocam o banco usam o sufixo `*.db.test.ts`. A primeira issue que criar tabela define como limpar os dados entre testes.
