# SPEC-121: Concluir tarefa pela API, com escopo "leitura e conclusão" no token; numa tarefa recorrente, a conclusão cria a próxima ocorrência

**Issue:** #121 · **PRD:** F20 e o requisito não funcional "API (F20)" (item 28 do fatiamento, M6) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-23

## Contexto

A F20 entregou a leitura de listas, tarefas e eventos por token (SPEC-70, SPEC-80, ADR 0016). Em 2026-11-23 o PRD passou a pedir uma escrita: o outro aplicativo do usuário conclui tarefas. Só a ocorrência atual pode ser concluída, e numa tarefa recorrente a conclusão cria a próxima, como no app (F10, SPEC-51). Cada token ganha um escopo escolhido na criação, "leitura" ou "leitura e conclusão", e os tokens criados antes ficam só de leitura.

## Objetivo

Um token com escopo "leitura e conclusão" conclui uma tarefa por `POST /api/v1/tarefas/{id}/concluir`, com o mesmo efeito do checkbox do app, e todo token existente ou criado sem escolher continua só lendo.

## Comportamento esperado

**Ajustes → Tokens de API:**

- O formulário de criação ganha o grupo de rádios "Escopo", com "Leitura" (marcado por padrão) e "Leitura e conclusão". Depois de gerar um token, o grupo volta para "Leitura".
- Cada linha da lista mostra o escopo do token: `Escopo: leitura` ou `Escopo: leitura e conclusão`, na linha de "Criado em … · Último uso: …".
- Não há como mudar o escopo de um token existente.

**`POST /api/v1/tarefas/{id}/concluir[?vencimento=AAAA-MM-DD]`**, sem corpo (um corpo enviado é ignorado). A ordem das checagens é esta, e a primeira que falha responde:

| #   | Situação                                                                                                                                  | Resposta                                                                                  |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| 1   | Bearer ausente, inválido ou revogado                                                                                                      | `401 unauthorized`, como na SPEC-70                                                       |
| 2   | 61ª requisição do token no minuto (leituras e escritas somam)                                                                             | `429 rate_limited`, como na SPEC-70                                                       |
| 3   | Token com escopo `read`                                                                                                                   | `403 forbidden`, mensagem "Este token não tem permissão para concluir tarefas."           |
| 4   | `vencimento` presente e fora de `AAAA-MM-DD` ou data inexistente (ex.: `2026-02-30`, vazio)                                               | `400 invalid_request`, mensagem "O parâmetro vencimento precisa ser uma data AAAA-MM-DD." |
| 5   | Tarefa inexistente, de outro usuário ou excluída; ou `vencimento` presente e diferente do `dueDate` da tarefa (inclusive tarefa sem data) | `404 not_found`, mensagem "Tarefa não encontrada."                                        |
| 6   | Tarefa aberta                                                                                                                             | conclui e responde `200`                                                                  |
| 7   | Tarefa já concluída                                                                                                                       | `200` com a tarefa como está e `next: null`, sem criar outra                              |

- O último uso do token é gravado nos casos 3 a 7, como em toda requisição autenticada (SPEC-70, CA9).
- **Resposta `200`:** `{ "data": <tarefa>, "next": <tarefa ou null>, "syncedAt": "<instante>" }`, com `Cache-Control: no-store`. `data` e `next` têm exatamente os campos de um item de `GET /api/v1/tarefas` sem intervalo (`id`, `title`, `description`, `dueDate`, `dueTime`, `listId`, `repeat`, `repeatUntil`, `completedAt`, `createdAt`, `updatedAt`, `deletedAt`), sem `virtual` e sem lembretes. O `syncedAt` é o instante do banco lido antes da conclusão.
- **Tarefa simples (sem `repeat`):** `data.completedAt` preenchido e `next: null`.
- **Tarefa recorrente:** o efeito é o do `completeTask` (SPEC-51): a concluída perde `repeat` e `repeatUntil`, e nasce uma tarefa aberta com o vencimento seguinte pela regra (ADR 0014), com os mesmos título, descrição, lista, hora, regra e lembretes. `data` é a concluída (com `repeat: null`) e `next` é a nova. Se a regra não tem próxima data (passou do `repeatUntil`), a tarefa é concluída e `next: null`.
- **Ocorrência virtual:** as virtuais têm o `id` da tarefa aberta (ADR 0016). Sem `vencimento`, a chamada conclui a ocorrência atual (a linha real). Com o `vencimento` de uma virtual, que é diferente do `dueDate` da linha real, a resposta é `404` e nada muda.
- **Tarefa já concluída:** como no app, o `completeTask` só renova o `updatedAt`; `completedAt` não muda. Isso vale também com `vencimento` igual ao `dueDate` dela.
- **Concorrência:** duas chamadas simultâneas para a mesma tarefa recorrente criam uma única próxima ocorrência; uma responde com `next` preenchido e a outra com `next: null` (trava de linha do `completeTask`, SPEC-51, CA4).
- `GET`, `PUT`, `PATCH` e `DELETE` nessa rota recebem o `405` do Next. As rotas de leitura continuam aceitando tokens dos dois escopos, sem mudança.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                     | Verificação                                                                                                        |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| CA1  | A migração adiciona `api_token.scope` (`text`, `not null`, `default 'read'`, check `in ('read', 'read_complete')`). Um token que existia antes da migração fica com `read`.                                                                                                  | unitário (banco): token inserido sem `scope` lê `read`; insert com `scope = 'write'` falha pelo check              |
| CA2  | `createApiToken` sem escopo cria `read`; com `read_complete` cria `read_complete`; um escopo fora dos dois é recusado pela validação (`createApiTokenInput`) com erro no campo `scope`. `listApiTokens` devolve o `scope` de cada token.                                     | unitário (schema e serviço)                                                                                        |
| CA3  | Em Ajustes, o grupo "Escopo" aparece com "Leitura" marcado; gerar com "Leitura e conclusão" cria o token com esse escopo, a linha dele mostra `Escopo: leitura e conclusão` e o grupo volta para "Leitura". Um token gerado sem mexer no grupo mostra `Escopo: leitura`.     | e2e (`e2e/api-tokens.spec.ts`)                                                                                     |
| CA4  | Sem Bearer, com token inválido ou revogado, a rota responde `401 unauthorized` com `WWW-Authenticate: Bearer`, e a tarefa não muda.                                                                                                                                          | unitário (banco, rota)                                                                                             |
| CA5  | Token `read` recebe `403` com `{ "error": "forbidden", "message": "Este token não tem permissão para concluir tarefas." }`, a tarefa continua aberta e o `lastUsedAt` do token é gravado.                                                                                    | unitário (banco, rota)                                                                                             |
| CA6  | Token `read_complete` numa tarefa simples aberta: `200`, `data.completedAt` preenchido, `next: null`, `Cache-Control: no-store`, `syncedAt` ISO 8601 e as chaves de `data` iguais às de um item de `GET /api/v1/tarefas` sem intervalo. A tarefa aparece concluída no banco. | unitário (banco, rota)                                                                                             |
| CA7  | Tarefa recorrente semanal com vencimento 2026-11-20, concluída com "hoje" 2026-11-23: `data` tem `repeat: null` e `completedAt` preenchido; `next` é uma tarefa aberta nova com `dueDate` 2026-11-27, mesma regra, título, lista e hora, e os lembretes copiados no banco.   | unitário (banco, serviço com `today` fixo)                                                                         |
| CA8  | Tarefa recorrente com `repeatUntil` igual ao próprio vencimento: concluída com `next: null` e nenhuma tarefa nova no banco.                                                                                                                                                  | unitário (banco, serviço)                                                                                          |
| CA9  | Tarefa já concluída: `200` com `data.completedAt` igual ao de antes, `next: null` e nenhuma tarefa nova, também quando é a concluída de uma recorrente.                                                                                                                      | unitário (banco, rota)                                                                                             |
| CA10 | `404 not_found` ("Tarefa não encontrada.") para id inexistente, tarefa de outro usuário e tarefa excluída; nenhuma linha muda.                                                                                                                                               | unitário (banco, rota)                                                                                             |
| CA11 | Recorrente aberta com vencimento 2026-11-20: com `?vencimento=2026-11-27` (data de uma virtual) responde `404` e nada muda; com `?vencimento=2026-11-20` conclui normalmente (`200`, `next` preenchido). Tarefa sem data com qualquer `vencimento` responde `404`.           | unitário (banco, rota)                                                                                             |
| CA12 | `vencimento` inválido (`2026-02-30`, `2026-11-9`, `20/11/2026`, vazio) responde `400 invalid_request` com a mensagem do parâmetro, e a tarefa não muda. Com token `read`, o `403` vem antes do `400`.                                                                        | unitário (banco, rota)                                                                                             |
| CA13 | A escrita conta no limite do token: depois de 60 requisições (mistura de `GET /api/v1/tarefas` e `POST …/concluir`) no minuto, a próxima `POST` responde `429` com `Retry-After`.                                                                                            | unitário (banco, rota)                                                                                             |
| CA14 | Duas conclusões simultâneas da mesma recorrente aberta criam uma única tarefa nova; uma resposta tem `next` preenchido e a outra `next: null`.                                                                                                                               | unitário (banco, `Promise.all` no serviço)                                                                         |
| CA15 | Um token `read` continua lendo `GET /api/v1/listas`, `/tarefas` e `/eventos` com `200`, como antes.                                                                                                                                                                          | unitário (banco): os testes de rota existentes seguem verdes e um caso novo usa token `read_complete` numa leitura |
| CA16 | Ponta a ponta no app: gerar um token "Leitura e conclusão" em Ajustes, chamar `POST /api/v1/tarefas/{id}/concluir` com ele (`request` do Playwright) e ver a tarefa concluída na tela de Tarefas depois de recarregar.                                                       | e2e                                                                                                                |

## Fora de escopo

- Reabrir, criar, editar ou excluir tarefas pela API (PRD, "Fora do escopo").
- Mudar o escopo de um token existente.
- Concluir uma ocorrência futura (virtual) antecipando a série.
- Devolver `next` quando a chamada repete uma conclusão já feita.
- Contador do limite fora da memória (ADR 0016 continua valendo).

## Desenho técnico

**Arquivos e módulos:**

- `src/db/api-tokens-schema.ts`: coluna `scope` (`text("scope", { enum: ["read", "read_complete"] }).notNull().default("read")`) e `check("api_token_scope_valid", …)`, como o `repeat` em `src/db/events-schema.ts`.
- `drizzle/0013_api_token_scope.sql` (gerado por `drizzle-kit generate`) e o snapshot em `drizzle/meta/`.
- `src/lib/api-tokens/types.ts`: `ApiTokenScope = "read" | "read_complete"`; `ApiToken` ganha `scope`.
- `src/lib/api-tokens/schema.ts`: `API_TOKEN_SCOPES`, e `createApiTokenInput` ganha `scope: z.enum(API_TOKEN_SCOPES).default("read")`.
- `src/lib/api-tokens/service.ts`: `createApiToken` grava o escopo; `toApiToken` e `findActiveApiToken` devolvem `scope`.
- `src/lib/api/auth.ts`: `ApiAuthResult` de sucesso passa a `{ ok: true; userId; scope }`. A ordem (Bearer → token → limite → último uso) não muda.
- `src/lib/api/responses.ts`: `ApiErrorCode` ganha `forbidden` e `not_found`; funções `forbidden()`, `notFound()`, `invalidDueDate()` e `apiItemOk({ data, next, syncedAt })` para o envelope de item único.
- `src/lib/api/params.ts`: `parseDueDate(searchParams)` → `{ ok: true; dueDate: string | null } | { ok: false }`, reaproveitando a validação de data local de `parseRange`.
- `src/lib/api/handler.ts`: `databaseNow` exportado (ou movido para um módulo próprio) para a rota de escrita usar o mesmo `syncedAt`.
- `src/lib/tasks/service.ts`:
  - `completeTaskWithNext(userId, id, today, dueDate?)` → `{ task: Task; next: Task | null } | null`: o corpo atual do `completeTask`, com `next` vindo do `insert … returning` e, quando `dueDate` é dado, `eq(task.dueDate, dueDate)` no `where` do update e da leitura de "já concluída", na mesma transação.
  - `completeTask` passa a chamar `completeTaskWithNext` e devolver `.task`, sem mudar a assinatura (as Server Actions em `src/app/actions/tasks.ts` não mudam).
  - `toApiTask(row)` extraído do `listTasksForApi`, e `completeTaskForApi(userId, id, dueDate)` → `{ data: ApiTask; next: ApiTask | null } | null`.
- `src/app/api/v1/tarefas/[id]/concluir/route.ts` (novo): exporta só `POST(request, ctx: RouteContext<"/api/v1/tarefas/[id]/concluir">)`. Ordem: `authenticateApiRequest` → escopo (`403`) → `parseDueDate` (`400`) → `databaseNow` → `completeTaskForApi` (`404` se `null`) → `apiItemOk`.
- `src/app/actions/api-tokens.ts`: `createApiToken` repassa o `scope` validado.
- `src/app/(app)/ajustes/api-token-settings.tsx`: grupo de rádios "Escopo" no `NewTokenForm`, no padrão do `theme-settings.tsx` (fieldset, `legend`, rádio quadrado, alvo de 44 px), e o escopo na linha do `TokenRow`.
- `docs/adr/0016-formato-da-api-de-leitura.md`: na implementação, o campo "Atualizado em" ganha "2026-11-23 (issue #121, conclusão: ver ADR 0020)" e o item "Métodos" passa a citar a exceção.

**Dados:** uma migração, `0013_api_token_scope.sql`: `ALTER TABLE "api_token" ADD COLUMN "scope" text DEFAULT 'read' NOT NULL` e a check `"api_token_scope_valid"`. Os tokens existentes ficam `read` pelo default. Nenhuma mudança em `task`. A migração é verificada só no banco de dev e no de teste.

**Interfaces:**

- `POST /api/v1/tarefas/{id}/concluir?vencimento=AAAA-MM-DD` (opcional) → `200 { data, next, syncedAt }` | `400` | `401` | `403` | `404` | `429`, como em "Comportamento esperado".
- `createApiTokenInput`: `{ name: string; scope?: "read" | "read_complete" }`.
- `ApiToken`: `{ id, name, prefix, scope, createdAt, lastUsedAt }`.

**Decisões:**

- Rota `POST /api/v1/tarefas/{id}/concluir`, com autenticação pelo mesmo `authenticateApiRequest` da leitura — o ADR 0016 manda toda rota de `/api/v1` autenticar por token, e o PRD limita a escrita a concluir (recomendação da triagem). Alternativa descartada: `PATCH /api/v1/tarefas/{id}` com `{ completed: true }`, que abre a porta para outras edições.
- Token sem o escopo recebe `403 forbidden` — o token é válido, só não tem permissão (recomendação da triagem). Alternativa descartada: `401`, que faria o consumidor achar que o token foi revogado.
- Tarefa inexistente, de outro usuário, excluída ou ocorrência virtual recebem `404 not_found` — o projeto já trata item alheio como inexistente e o PRD proíbe concluir as expandidas (recomendação da triagem). Alternativa descartada: `409` para a virtual, um código a mais sem ganho.
- Tarefa já concluída responde `200` com a tarefa como está, sem criar outra ocorrência — é o comportamento do `completeTask` (SPEC-51, CA4) e deixa a chamada idempotente (recomendação da triagem). Alternativa descartada: `409`.
- Resposta `{ data, next, syncedAt }`, com os campos de `GET /api/v1/tarefas` — o outro app não precisa consultar de novo para achar a próxima (recomendação da triagem). Alternativa descartada: devolver só a concluída.
- Coluna `scope` com `read` e `read_complete`, `not null`, `default 'read'`; "Leitura" marcado por padrão na tela; escopo fixo depois da criação (recomendação da triagem). Alternativa descartada: lista de permissões (`text[]`), complexa demais para duas combinações.
- O limite de 60 por minuto e o último uso valem também para a escrita, sem regra separada (recomendação da triagem). Alternativa descartada: limite próprio para a escrita, sem necessidade com um consumidor só.
- Parâmetro opcional `vencimento` para o consumidor dizer qual ocorrência quer concluir — as virtuais têm o mesmo `id` da tarefa aberta, e sem ele quem tenta concluir uma virtual concluiria a atual em silêncio, o risco apontado na triagem. Alternativa descartada: só o `id`, sem como o consumidor receber o erro que o PRD pede para as expandidas.
- `completeTaskWithNext` como função nova, com `completeTask` virando um invólucro dela — a lógica de conclusão e a trava contra conclusões simultâneas ficam num lugar só, e as Server Actions não mudam. Alternativa descartada: mudar o retorno de `completeTask` e ajustar as actions, que mexe nas telas sem necessidade.
- Repetição de uma conclusão já feita devolve `next: null` — não há vínculo guardado entre a concluída e a próxima. Alternativa descartada: procurar a próxima por título e regra, frágil quando o usuário edita a tarefa.

**Fontes da documentação:**

- next 16.4.6 — `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/route.md` (`params` como Promise e `RouteContext` nos route handlers) e `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` (`405` para métodos não exportados).
- drizzle-orm 0.45.4 — não verificada; segue o padrão de `text` com `enum` e `check` já usado em `src/db/events-schema.ts` e `drizzle/0009_task_recurrence.sql`.
- zod 4.6.7 — não verificada; `z.enum(...).default(...)` segue o uso de `z.object` já existente em `src/lib/api-tokens/schema.ts`.
- gh — não usado no desenho técnico.

**ADR:** [docs/adr/0020-conclusao-de-tarefa-pela-api-e-escopo-do-token.md](../docs/adr/0020-conclusao-de-tarefa-pela-api-e-escopo-do-token.md) (proposto), que atualiza o item "Métodos" do ADR 0016.

## Testes

- `src/lib/api-tokens/schema.test.ts`: escopo padrão, aceito e recusado (CA2).
- `src/lib/api-tokens/service.db.test.ts`: escopo gravado e listado; default e check da coluna (CA1, CA2).
- `src/lib/api/params.test.ts`: `parseDueDate` aceita e recusa (CA12).
- `src/lib/api/auth.db.test.ts`: o resultado traz o `scope`.
- `src/lib/tasks/service.db.test.ts`: `completeTaskWithNext` com `today` fixo — próxima ocorrência e lembretes (CA7), sem próxima (CA8), `dueDate` diferente (CA11), concorrência (CA14); os testes atuais de `completeTask` continuam verdes.
- `src/app/api/v1/tarefas/[id]/concluir/route.db.test.ts` (novo): CA4, CA5, CA6, CA9, CA10, CA11, CA12, CA13, chamando o `POST` exportado com `new Request(...)` e `{ params: Promise.resolve({ id }) }`, como os `route.db.test.ts` existentes.
- `src/app/api/v1/*/route.db.test.ts`: caso com token `read_complete` lendo (CA15).
- `e2e/api-tokens.spec.ts`: escolha e exibição do escopo (CA3) e conclusão pela API vista na tela de Tarefas (CA16).
- Comandos: `make test`, `make lint` e `make e2e`.

## Passos de produção

- A migração `0013_api_token_scope.sql` roda no container `migrate` do deploy (ADR 0007), sem passo manual. Os tokens que já existem em produção ficam só de leitura; para o outro app concluir tarefas, o usuário gera em Ajustes um token novo com "Leitura e conclusão" e o troca no outro app.

## Riscos e dúvidas

- Toca autenticação da API e migração de banco: revisão humana obrigatória.
- O contrato da `v1` cresce (`next`, `forbidden`, `not_found`, `vencimento`); mudar isso depois exige `/api/v2` (ADR 0016).
- O `completeTask` renova o `updatedAt` mesmo numa tarefa já concluída; a repetição de uma chamada faz a tarefa voltar no próximo `desde`. É inofensivo para o consumidor e mantém uma lógica só.

## Histórico

- 2026-11-23: criação.
- 2026-11-23: aprovada (label `spec-aprovada`).
