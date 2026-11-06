# SPEC-60: Token de sessão e parâmetros de query aparecem no log do container

**Issue:** #60 · **PRD:** base (log de erros, item 26 do fatiamento; pré-requisito da produção, item 4, #9) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

Na verificação do CA8 da #45, e de novo no CA6 da #59 (2026-11-06), o banco da homologação foi parado com uma sessão logada, e o token da sessão ficou gravado no log do `kairo-homolog-app`. Isso acontece porque o `DrizzleQueryError` do Drizzle 0.45.4 (`node_modules/drizzle-orm/errors.js`) põe a SQL e os parâmetros na própria mensagem (`Failed query: <sql>\nparams: <valores>`) e guarda os valores nas propriedades `query` e `params`. O mesmo texto chega ao log por três caminhos:

1. **O logger do Better Auth 1.7.14.** O `getSession` chama `logger.error("INTERNAL_SERVER_ERROR", error)`, e a saída padrão é `console.error("… ERROR [Better Auth]: INTERNAL_SERVER_ERROR", error)`.
2. **A impressão de erro do próprio Next** (`⨯ …`). O Next imprime o erro que não foi tratado pelo `console.error`, que mostra a `stack`, as propriedades e a `cause` com o `util.inspect` do Node. O `APIError: Failed to get session` que o `proxy` relança tem o `DrizzleQueryError` como `cause`.
3. **A linha JSON do kairo.** O `logError` grava a `message` e a `stack`. Hoje o `db.health` já sai como `Failed query: select 1\nparams:`, e uma query que falhe com dados nos parâmetros levaria esses valores para a linha.

Na produção (#9), o log não pode guardar tokens nem dados das tarefas. As respostas da triagem decidiram duas coisas: basta sair e entrar de novo na homologação, sem limpeza à parte do log; e os erros do Better Auth passam a sair só como linha JSON do kairo.

## Objetivo

Nenhum caminho de log do servidor grava os valores dos parâmetros de uma query que falhou. A SQL continua no log para o diagnóstico, e os erros do Better Auth saem como linha JSON `auth.error`.

## Comportamento esperado

| Situação                                                       | Hoje                                                                                                                    | Depois                                                                                                                                |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Banco fora, requisição logada numa página coberta pelo `proxy` | Texto `ERROR [Better Auth]: … params: <token>`, impressão do Next com `params: [ '<token>' ]` e a linha `request.error` | Uma linha `auth.error` e uma linha `request.error`, as duas sem os valores. A impressão do Next mostra a SQL com `params: <omitidos>` |
| Banco fora, `/api/health`                                      | Linha `db.health` com `message: "Failed query: select 1\nparams: "`                                                     | Linha `db.health` com `message: "Failed query: select 1\nparams: <omitidos>"`                                                         |
| Erro qualquer que não vem do Drizzle                           | Linha com a `message` e a `stack`                                                                                       | Igual                                                                                                                                 |
| O Better Auth registra um aviso (`warn`)                       | Texto `WARN [Better Auth]: <mensagem>` e os argumentos                                                                  | Texto `WARN [Better Auth]: <mensagem>`, sem os argumentos extras                                                                      |

**A redação:** em qualquer texto de erro, tudo o que vem depois de uma linha que começa com `params:` até o fim daquela linha é trocado por `<omitidos>`. A SQL (`Failed query: …`) continua, porque ela usa `$1`, `$2`… e não os valores.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                                                                                                                            | Verificação                                                                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| CA1 | `redactQueryParams(text)` troca o resto da linha `params: …` por `params: <omitidos>`, inclusive quando é a última linha, quando a lista vem vazia e quando aparece mais de uma vez (a `stack` repete a mensagem). Um texto sem `params:` sai igual                                                                                                                                                 | unitário (`src/lib/log/redact.test.ts`)                                                               |
| CA2 | O `logError` grava um `DrizzleQueryError` com o parâmetro `segredo-123` sem `segredo-123` em nenhum campo da linha JSON, mantendo a SQL na `message`                                                                                                                                                                                                                                                | unitário (`src/lib/log/log-error.test.ts`)                                                            |
| CA3 | O `authLogger` do Better Auth: `log("error", "INTERNAL_SERVER_ERROR", erro)` grava uma linha `event: "auth.error"` com `authMessage: "INTERNAL_SERVER_ERROR"`, o `name` e a `message` do erro, sem os valores. Sem um `Error` nos argumentos, o erro gravado é a própria mensagem. `log("warn", "msg", x)` escreve `WARN [Better Auth]: msg` no stderr, sem `x`. `info` e `debug` não escrevem nada | unitário (`src/lib/auth/logger.test.ts`)                                                              |
| CA4 | O `betterAuth()` do `src/lib/auth/index.ts` usa o `authLogger` (opção `logger`)                                                                                                                                                                                                                                                                                                                     | unitário (teste do `authLogger` mais a leitura da configuração no `src/lib/auth/index.ts`) ou revisão |
| CA5 | O `util.inspect` (o que o `console.error` usa) de um `DrizzleQueryError`, e de um erro que o tenha como `cause`, mostra a SQL com `params: <omitidos>` e não mostra os valores nem a propriedade `params`                                                                                                                                                                                           | unitário (`src/db/redact-query-error.test.ts`)                                                        |
| CA6 | Build de produção local (`pnpm build` e `pnpm start`), com o banco local parado e um cookie de sessão real: o `GET /tarefas` responde 500, e nenhuma linha do stdout ou do stderr do processo contém o token, nem na linha `auth.error`, nem na `request.error`, nem na impressão do Next                                                                                                           | manual, com o comando e o `grep -c <token>` no PR                                                     |
| CA7 | Na homologação, depois do merge e do deploy, o mesmo teste do CA6 da #59 (parar o banco com uma sessão logada e recarregar `/tarefas`) não deixa o token no `docker logs`, e o `make homolog-logs` mostra os grupos `auth.error`, `request.error` e `db.health`                                                                                                                                     | manual, depois do merge                                                                               |
| CA8 | O ADR 0008 ganha uma atualização com a redação e o evento `auth.error`, e o parágrafo "Log de erros" do README cita o `auth.error` e a redação dos parâmetros                                                                                                                                                                                                                                       | revisão                                                                                               |
| CA9 | `make lint` e `make test` verdes, com os testes antigos do `log-error`, do `proxy` e do `instrumentation` passando sem mudança                                                                                                                                                                                                                                                                      | CI                                                                                                    |

## Fora de escopo

- Limpar o log atual da homologação: a resposta da triagem foi que basta sair e entrar de novo, e o container é recriado a cada deploy.
- Mudar o que o `proxy` relança, ou o formato `request.error` da #59.
- Redigir dados de outras bibliotecas ou de outros formatos de erro, que não sejam o `params:` do Drizzle.
- O nível `warn` em JSON. O ADR 0008 só tem `level: "error"`, e hoje o Better Auth não registra avisos com dados de query.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/log/redact.ts` (novo): `redactQueryParams(text: string): string`, usada pelos outros três pontos.
- `src/lib/log/log-error.ts`: o `buildErrorEntry` passa a `message` e a `stack` pelo `redactQueryParams` antes de cortar no tamanho máximo.
- `src/lib/auth/logger.ts` (novo): `authLogger`, um objeto `Logger` do Better Auth (`{ level: "warn", log }`).
- `src/lib/auth/index.ts`: `logger: authLogger` no `betterAuth()`.
- `src/db/redact-query-error.ts` (novo): define `DrizzleQueryError.prototype[Symbol.for("nodejs.util.inspect.custom")]`, que devolve a `stack` redigida, mais a `cause` formatada pelo `inspect` padrão. Importado como efeito colateral no topo do `src/db/index.ts`, para valer em todo bundle que usa o banco (página, rota, action e `proxy`).
- `docs/adr/0008-log-de-erros-em-json.md`: seção "Atualização (2026-11-06, #60)".
- `README.md`: parágrafo "Log de erros".

**Dados:** nenhum.

**Interfaces:**

- `redactQueryParams(text: string): string`.
- `authLogger.log(level: "debug" | "info" | "warn" | "error", message: string, ...args: unknown[]): void`. No `error`, ele grava `logError("auth.error", <primeiro Error dos args, ou a mensagem>, { authMessage: message })`, com a `authMessage` redigida e cortada no mesmo limite da `message`. No `warn`, escreve `WARN [Better Auth]: <mensagem redigida>` no stderr.

**Decisões:**

- **Redigir pelo texto `params:`**, num ponto só, e não pelo tipo do erro — o `logError` recebe também erros que embrulham o do Drizzle (`APIError` com `cause`) e textos já formatados. Alternativa descartada: tratar só o `instanceof DrizzleQueryError`, que deixaria passar a mensagem copiada para outro erro.
- **Gancho do `util.inspect` no protótipo do `DrizzleQueryError`** para o caminho 2 — o Next imprime o erro com o `console.error`, que usa o `util.inspect`, e o gancho vale também quando o erro é a `cause` de outro. É o único ponto que cobre a impressão do Next sem mudar o que o `proxy` relança. Alternativas descartadas: trocar o `console.error` global (afeta todo o processo) e relançar no `proxy` um erro sem `cause` (cobre só o `proxy` e muda o CA1 da #59).
- **Plano B, já aprovado com a spec:** se o CA6 mostrar que o bundle do Next usa outra cópia do `drizzle-orm` e o gancho não chega à impressão do `proxy`, o `proxy` relança um `Error` com o mesmo `name` e a mesma `message` redigida, sem `cause`. O CA1 da #59 passa a conferir isso. O plano B vai para "Desvios da spec" no PR.
- **O logger do Better Auth com `level: "warn"`**, igual ao padrão de hoje — mantém o que ele já registra, e só muda o formato do `error`.

**Fontes da documentação:**

- better-auth 1.7.14: tipos locais `node_modules/@better-auth/core/dist/env/logger.d.mts` (`Logger` com `disabled`, `disableColors`, `level` e `log(level, message, ...args)`) e o uso em `better-auth/dist/api/routes/session.mjs:231` (`logger.error("INTERNAL_SERVER_ERROR", error)`).
- drizzle-orm 0.45.4: `node_modules/drizzle-orm/errors.js` (`DrizzleQueryError`, com `query`, `params` e `cause`).
- Node `util.inspect.custom` (`Symbol.for("nodejs.util.inspect.custom")`): não verificada na doc; o comportamento é conferido pelo CA5 e pelo CA6.
- Next 16.4.3, impressão de erros do servidor (`node_modules/next/dist/build/output/log.js`, `console.error`): sem doc local sobre o formato; conferida pelo CA6.

**ADR:** atualização do `docs/adr/0008-log-de-erros-em-json.md` (sem ADR novo).

## Testes

- `src/lib/log/redact.test.ts`: CA1, com os casos da tabela.
- `src/lib/log/log-error.test.ts`: CA2, com um `new DrizzleQueryError("select … where token = $1", ["segredo-123"], causa)`.
- `src/lib/auth/logger.test.ts`: CA3, espionando o `process.stderr.write`.
- `src/db/redact-query-error.test.ts`: CA5, com o `util.inspect` do erro direto e como `cause` de um `Error`.
- CA6: build de produção local, como no CA5 da #59. Com o Postgres local parado (`docker compose stop db`) e um cookie de sessão válido, `curl` em `/tarefas` e um `grep -c` do token na saída do processo, que deve dar 0. Antes da mudança, para comparar, o mesmo teste na `main` deve achar o token.
- Comandos: `make lint`, `make test`.

## Riscos e dúvidas

- **Cópias do `drizzle-orm` nos bundles:** se o Turbopack puser cópias diferentes no bundle do `proxy` e no das páginas, o gancho importado pelo `src/db/index.ts` vale em cada cópia que importa esse módulo, mas uma cópia que não passe por ele fica sem o gancho. O CA6 confere, e o plano B cobre o `proxy`.
- Sem os valores dos parâmetros, o diagnóstico perde informação; a SQL continua.
- O gancho no protótipo é global para o processo. Ele só muda a apresentação do `DrizzleQueryError`, não a `message` nem o comportamento.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
