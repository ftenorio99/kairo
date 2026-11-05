# SPEC-59: Erros do proxy não chegam ao log de erros

**Issue:** #59 · **PRD:** base (log de erros da homologação, item 26 do fatiamento, entregue na #45) · **Classe:** implementacao-complexa · **Tamanho:** P
**Status:** aprovada · **Atualizada em:** 2026-11-05

## Contexto

A #45 fez todo erro do servidor sair como uma linha JSON no log do container, pelo `onRequestError` do `src/instrumentation.ts` (ADR 0008). Na verificação do CA8 da #45, com o banco da homologação parado, recarregar `/tarefas` logado deu 500 no `proxy` (`getSession` → `APIError: Failed to get session`). O Next imprimiu o erro no formato de texto dele, mas não saiu nenhuma linha `request.error`. Com o banco fora do ar, todo erro de página acontece primeiro no `proxy`. Por isso justamente essa falha, a mais provável, fica fora do `make homolog-logs`.

**Causa, confirmada num build de produção local (Next 16.4.3, 2026-11-05):** com um `throw` temporário no `proxy` e outro no `/api/health`, o erro da rota gerou a linha `request.error` com `routeType: "route"`, e o do `proxy` não gerou nada, nem o aviso `Error in instrumentation.onRequestError`. O `middleware-manifest.json` sai vazio, então o `proxy` roda em Node. O template do `proxy` (`node_modules/next/dist/build/templates/middleware.js:108`) repassa o erro ao `edgeInstrumentationOnRequestError`, que procura o módulo em `globalThis._ENTRIES.middleware_instrumentation`. Esse registro só existe no bundle edge (`.next/server/edge/chunks/…`), e no Node a chamada não chega a lugar nenhum, sem aviso. A 16.4.5, a última estável, tem o mesmo código nesse ponto.

## Objetivo

Um erro lançado dentro do `proxy` sai no log do container como uma linha `request.error`, com `routeType: "proxy"`, uma vez só, e a resposta continua a mesma de hoje.

## Comportamento esperado

1. Uma requisição coberta pelo matcher do `proxy` faz o `getSession` (ou outro código do `proxy`) lançar.
2. O `proxy` grava uma linha `request.error` com `method`, `path` (sem a query string), `routePath: "/proxy"` e `routeType: "proxy"`, e relança o mesmo erro.
3. O Next responde como hoje (500) e continua imprimindo a própria mensagem.
4. O `make homolog-logs` mostra o grupo `request.error` com a rota `/proxy`.

| Situação                                                                   | Resultado                                                                    |
| -------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `getSession` lança (banco fora do ar)                                      | Uma linha `request.error` com `routeType: "proxy"`; o erro é relançado       |
| `proxy` sem erro (redireciona, 401 ou segue)                               | Nada no log; resposta igual à de hoje                                        |
| Requisição com cookie, cabeçalho `authorization` e query string            | A linha não traz cabeçalhos, cookies nem a query                             |
| Uma versão futura do Next passa a chamar o `onRequestError` para o `proxy` | Continua saindo uma linha só: o `onRequestError` ignora `routeType: "proxy"` |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                 | Verificação              |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| CA1 | Quando o `getSession` lança dentro do `proxy`, o `proxy` rejeita com o mesmo erro e escreve no stderr uma única linha `request.error` com `method`, `path` sem a query, `routePath: "/proxy"` e `routeType: "proxy"`.                                    | unitário                 |
| CA2 | A linha do CA1 não contém o valor de cookies, do cabeçalho `authorization` nem da query string da requisição.                                                                                                                                            | unitário                 |
| CA3 | Sem erro, o `proxy` não escreve nada no stderr e mantém as respostas de hoje (redirect para `/login`, 401 em `/api`, `next`). Os testes atuais do `src/proxy.test.ts` continuam passando sem mudança.                                                    | unitário                 |
| CA4 | O `onRequestError` do `src/instrumentation.ts` não escreve nada quando `context.routeType` é `"proxy"`, e continua registrando `render`, `route` e `action` como hoje.                                                                                   | unitário                 |
| CA5 | Num build de produção local (`pnpm build` e `pnpm start`), um erro forçado no `proxy` gera exatamente uma linha `request.error` com `routeType: "proxy"`. A mudança temporária é descartada depois.                                                      | manual                   |
| CA6 | Na homologação, depois do deploy, com o `kairo-homolog-db` parado, recarregar uma página logado faz o `make homolog-logs SINCE=10m` mostrar um grupo `request.error` na rota `/proxy`, além do `db.health`. Com o banco de volta, o app segue `healthy`. | manual                   |
| CA7 | O ADR 0008 registra a exceção (o `proxy` grava o próprio erro, e o `onRequestError` ignora `routeType: "proxy"`), com o motivo e a condição para revisitar. O parágrafo "Log de erros" do README cita a rota `/proxy`.                                   | inspeção                 |
| CA8 | `make lint` e `make test` continuam verdes.                                                                                                                                                                                                              | `make lint`, `make test` |

## Fora de escopo

- Mudar o que o `proxy` responde quando falha (por exemplo, uma página de "banco fora do ar" no lugar do 500).
- O token de sessão e os parâmetros de query que aparecem no log do Better Auth e do Next (#60).
- O aviso do build "A Node.js API is used (process.stderr…) which is not supported in the Edge Runtime", que vem do bundle edge da instrumentação. O kairo não usa o runtime edge.
- Atualizar o Next.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/log/log-request-error.ts` (novo): `logRequestError(error: unknown, request: { method: string; path: string }, context: { routePath: string; routeType: string; digest?: string })`. Corta a query do `path` e chama `logError("request.error", error, { method, path, routePath, routeType, digest })`. É o ponto único que monta a linha `request.error`, usado pelo `instrumentation.ts` e pelo `proxy.ts`.
- `src/instrumentation.ts`: passa a chamar `logRequestError` e retorna sem gravar quando `context.routeType === "proxy"`. O cálculo do `digest` continua nele.
- `src/instrumentation.test.ts`: os testes atuais seguem valendo, mais o caso `routeType: "proxy"` sem linha (CA4).
- `src/proxy.ts`: o corpo atual vira uma função interna, e o `proxy` exportado passa a ser `try { return await <interna>(request) } catch (error) { logRequestError(error, { method: request.method, path: request.nextUrl.pathname }, { routePath: "/proxy", routeType: "proxy" }); throw error; }`. O `decide` e o `config` não mudam.
- `src/proxy.test.ts`: casos novos para o CA1 e o CA2, com o `getSession` mockado rejeitando e o `process.stderr.write` espionado. Os casos atuais cobrem o CA3.
- `docs/adr/0008-log-de-erros-em-json.md`: seção "Atualização (2026-11-05, #59)" com a exceção do `proxy` (CA7).
- `README.md`: no parágrafo "Log de erros", uma frase dizendo que os erros do `proxy` aparecem com a rota `/proxy` (CA7).

**Dados:** nenhum.

**Interfaces:**

- **Linha do `proxy`:** `{"ts":"…","level":"error","event":"request.error","name":"APIError","message":"Failed to get session","stack":"…","method":"GET","path":"/tarefas","routePath":"/proxy","routeType":"proxy"}`. Os mesmos `routePath` e `routeType` que o Next mandaria.

**Decisões:**

- **Capturar no próprio `proxy`, com `try/catch`.** O `onRequestError` não recebe esses erros com o `proxy` em Node, e o `proxy` é um ponto só, por onde passa toda página. Alternativa descartada: rodar o `proxy` no runtime edge, que mudaria a autenticação (ADR 0003) e não aceita o driver do Postgres.
- **O `onRequestError` ignora `routeType: "proxy"`.** Assim, se uma versão futura do Next passar a repassar esses erros em Node, a linha não sai em dobro, e o CA4 trava esse comportamento. Alternativa descartada: só uma nota no ADR para remover o `try/catch` quando o Next mudar, que deixaria a linha em dobro até alguém perceber.
- **`logRequestError` compartilhado.** Uma função monta a linha `request.error` para os dois caminhos e corta a query num lugar só (CA2). Alternativa descartada: repetir o `logError` com os campos no `proxy.ts`.

**Fontes da documentação:**

- Next.js 16.4.3 (`onRequestError`, `routeType: 'proxy'`) — `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`, e o código em `node_modules/next/dist/build/templates/middleware.js` e `node_modules/next/dist/server/web/globals.js`. O comportamento foi confirmado com um build local.

**ADR:** `docs/adr/0008-log-de-erros-em-json.md` (atualização com a exceção, sem ADR novo).

## Testes

- **Unitários (`make test`):**
  - `src/proxy.test.ts`: CA1, CA2 e CA3;
  - `src/instrumentation.test.ts`: CA4.
- **Ponta a ponta:** nenhum novo. O e2e não lê o stderr do servidor.
- **Manuais:**
  1. CA5: um `throw` temporário no início do `proxy`, condicionado a um cabeçalho, depois `pnpm build`, `pnpm start` numa porta livre e `curl` com o cabeçalho. Conferir uma linha `request.error` com `routeType: "proxy"` e descartar a mudança.
  2. CA6, na homologação depois do deploy: com uma sessão logada no navegador, `docker stop kairo-homolog-db`, recarregar `/tarefas`, `docker start kairo-homolog-db` e `make homolog-logs SINCE=10m`. Antes de parar o banco, conferir que não há deploy em andamento.

## Riscos e dúvidas

- **Erro que não é `Error`:** o Better Auth lança um `APIError`, que estende `Error`. Outro valor cai no `NonError` do `logError`, como em qualquer rota.
- **`proxy.ts` é sensível:** ele faz a checagem de autenticação (ADR 0003). O `try/catch` só envolve o corpo atual e relança, sem mudar nenhuma decisão de acesso, e a revisão humana confere isso.
- **Mensagens com dados:** a mensagem e a stack do erro do `proxy` podem trazer parâmetros de query do banco, como o token da sessão. Isso é tratado na #60.

## Histórico

- 2026-11-05: criação.
- 2026-11-05: aprovada.
