# SPEC-70: API de leitura: autenticação por token e endpoints de listas e tarefas

**Issue:** #70 · **PRD:** F20 e o requisito não funcional "API (F20)" (item 19 do fatiamento, M6) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-08

## Contexto

A F20 do PRD é uma API REST só de leitura, em JSON, para outro aplicativo do usuário consultar tarefas, eventos e listas, autenticada por token de API (`Authorization: Bearer`) e com o filtro "alterados desde". O requisito "API (F20)" pede limite de requisições por token e registro do último uso. A #69 entregou a gestão dos tokens em `/ajustes` (ADR 0015) e deixou para esta issue a validação do token, o limite e o último uso. Na triagem, a issue foi dividida: esta parte entrega a autenticação e os endpoints de listas e tarefas. O endpoint de eventos, com as ocorrências expandidas, e as ocorrências virtuais das tarefas recorrentes ficam numa issue nova, que depende desta.

## Objetivo

O outro app chama `GET /api/v1/listas` e `GET /api/v1/tarefas` com um token válido e recebe as listas e as tarefas do dono do token em JSON, com o filtro `desde` trazendo também o que foi excluído. A API tem limite de requisições por token, e cada token registra o último uso.

## Comportamento esperado

**Autenticação** (vale para toda rota `/api/v1/*`):

| Situação                                                                               | Resposta                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sem cabeçalho `Authorization`, com outro esquema que não `Bearer` ou com o token vazio | `401` `{ "error": "unauthorized", "message": "Token de API ausente ou inválido." }`, com `WWW-Authenticate: Bearer`                                                                                                       |
| Token que não existe ou que foi revogado em `/ajustes`                                 | O mesmo `401`, com a mesma mensagem (a resposta não diz qual foi o motivo)                                                                                                                                                |
| Só o cookie de sessão do navegador, sem Bearer                                         | O mesmo `401`. A API não aceita sessão                                                                                                                                                                                    |
| Token válido, até 60 requisições no minuto corrente do token                           | Segue para o endpoint                                                                                                                                                                                                     |
| A 61ª requisição no mesmo minuto do mesmo token                                        | `429` `{ "error": "rate_limited", "message": "Limite de 60 requisições por minuto atingido." }`, com `Retry-After` (segundos inteiros até a janela virar, no mínimo 1). Outro token do mesmo usuário tem a própria janela |
| Requisição autenticada e dentro do limite                                              | `last_used_at` do token passa a ser o instante da requisição, se estava nulo ou tinha mais de 60 segundos. Senão, fica como está. `/ajustes` mostra esse valor em "Último uso" (SPEC-69)                                  |
| Método diferente de `GET`                                                              | `405` do Next                                                                                                                                                                                                             |

**`GET /api/v1/listas`** e **`GET /api/v1/tarefas`:**

| Situação                                                                                                   | Resposta                                                                                                                              |
| ---------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Sem `desde`                                                                                                | `200` com as listas (ou as tarefas, abertas e concluídas) não excluídas do dono do token, todas com `deletedAt: null`                 |
| `desde` com um instante ISO 8601 com fuso (ex.: `2026-11-08T10:00:00-03:00` ou `2026-11-08T13:00:00.000Z`) | `200` com os itens do dono que têm `updated_at` posterior ao instante, **inclusive os excluídos**, que vêm com `deletedAt` preenchido |
| `desde` sem fuso (ex.: `2026-11-08T10:00:00`), só a data, vazio ou inválido                                | `400` `{ "error": "invalid_request", "message": "O parâmetro desde precisa ser um instante ISO 8601 com fuso." }`                     |
| Parâmetros desconhecidos na query                                                                          | Ignorados                                                                                                                             |
| Itens de outro usuário                                                                                     | Nunca aparecem                                                                                                                        |
| Ordem                                                                                                      | `updatedAt` crescente, depois `id` crescente                                                                                          |

Corpo de sucesso, igual nos dois endpoints (ADR 0016):

```json
{
  "data": [/* itens */],
  "syncedAt": "2026-11-08T13:44:50.123Z"
}
```

`syncedAt` é o instante do banco tirado antes da consulta. O outro app o manda como `desde` na próxima chamada, para receber só o que mudou depois. A resposta sai com `Cache-Control: no-store`.

Item de lista: `{ id, name, createdAt, updatedAt, deletedAt }`.

Item de tarefa: `{ id, title, description, dueDate, dueTime, listId, repeat, repeatUntil, completedAt, createdAt, updatedAt, deletedAt }`, com:

- `dueDate` e `repeatUntil` em `AAAA-MM-DD` e `dueTime` em `HH:MM`, locais (America/Sao_Paulo), ou `null`;
- `repeat` como `daily`, `weekly`, `monthly`, `yearly` ou `null`, preenchido só na tarefa aberta da série (ADR 0014);
- instantes (`completedAt`, `createdAt`, `updatedAt`, `deletedAt`) em ISO 8601 UTC com milissegundos, ou `null`;
- sem os lembretes.

Uma tarefa que perdeu a lista porque a lista foi excluída já tem `listId: null` e `updated_at` renovado (`deleteList`), e entra no `desde`.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                     | Verificação                                                                                                           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| CA1  | Toda rota `/api/v1/*` sem `Authorization`, com esquema diferente de `Bearer`, com token vazio, inexistente ou revogado, ou só com o cookie de sessão responde `401` com `{ "error": "unauthorized", "message": … }` e `WWW-Authenticate: Bearer`, e não consulta tarefas nem listas.         | unitário (`src/lib/api/auth.db.test.ts`) + e2e                                                                        |
| CA2  | O proxy não cobre `/api/v1/*`: `matcher` não casa com `/api/v1/tarefas` nem com `/api/v1/listas`, e continua casando com `/api/v1x`, `/api/tarefas` e as demais rotas. Toda outra `/api/*` sem sessão segue com `401`.                                                                       | unitário (`src/proxy.test.ts`)                                                                                        |
| CA3  | Com um token válido, `GET /api/v1/listas` sem `desde` devolve `200` com só as listas não excluídas do dono do token, no formato `{ data, syncedAt }`, com os campos `id`, `name`, `createdAt`, `updatedAt` e `deletedAt` (nulo), e `Cache-Control: no-store`.                                | unitário (`route.db.test.ts`) + e2e                                                                                   |
| CA4  | Com um token válido, `GET /api/v1/tarefas` sem `desde` devolve `200` com as tarefas não excluídas, abertas e concluídas, do dono do token, com exatamente os 12 campos da tabela acima, sem `reminders`, com datas locais em `AAAA-MM-DD`, hora em `HH:MM` e instantes em ISO 8601 UTC.      | unitário (`route.db.test.ts`) + e2e                                                                                   |
| CA5  | Com `desde`, os dois endpoints devolvem só os itens com `updated_at` posterior ao instante, incluindo os excluídos com `deletedAt` preenchido. Um item alterado antes do `desde` não volta. Usar o `syncedAt` de uma resposta como `desde` da seguinte devolve só o que mudou entre as duas. | unitário (`service.db.test.ts` de tarefas e de listas) + e2e                                                          |
| CA6  | `desde` sem fuso, só com a data, vazio ou inválido devolve `400` com `{ "error": "invalid_request", "message": … }`.                                                                                                                                                                         | unitário (`src/lib/api/params.test.ts` e `route.db.test.ts`)                                                          |
| CA7  | Itens de outro usuário nunca aparecem, com ou sem `desde`, inclusive os excluídos.                                                                                                                                                                                                           | unitário (`service.db.test.ts`)                                                                                       |
| CA8  | A 61ª requisição de um token dentro da mesma janela de 60 segundos devolve `429` com `{ "error": "rate_limited", … }` e `Retry-After` entre 1 e 60. Quando a janela vira, o token volta a ser atendido. Um segundo token tem contagem própria.                                               | unitário (`src/lib/api/rate-limit.test.ts`, com relógio injetado)                                                     |
| CA9  | Uma requisição autenticada e dentro do limite grava `last_used_at` quando ele é nulo ou tem mais de 60 segundos. Duas requisições seguidas no mesmo minuto fazem uma escrita só. `updated_at` do token não muda. Requisições com `401` não gravam nada.                                      | unitário (`src/lib/api-tokens/service.db.test.ts`) + e2e (a lista de `/ajustes` deixa de mostrar "Último uso: nunca") |
| CA10 | `POST /api/v1/tarefas` responde `405`.                                                                                                                                                                                                                                                       | e2e                                                                                                                   |

## Fora de escopo

- `GET /api/v1/eventos`, a expansão das séries com as exceções e as ocorrências futuras virtuais das tarefas recorrentes: issue nova, que depende desta (divisão aceita na triagem).
- Escrita pela API (criar, editar, excluir).
- Paginação, filtros por status, lista ou intervalo de datas e busca de um item por id.
- Lembretes na resposta.
- Permissões por token, CORS para chamadas de navegador e documentação OpenAPI.
- Limite de requisições guardado no banco ou dividido entre processos.

## Desenho técnico

**Arquivos e módulos:**

- `src/proxy.ts`: o `matcher` passa a excluir `api/v1(?:/|$)`, como já faz com `api/auth` e `api/health`. O comentário do matcher e o do `proxy()` citam a exceção e o ADR 0016. `decide()` não muda.
- `src/proxy.test.ts`: casos novos do matcher (CA2).
- `src/lib/api-tokens/service.ts`: `findActiveApiToken(token)` e `touchApiTokenLastUsed(id)`.
- `src/lib/api/` (novo):
  - `auth.ts`: `authenticateApiRequest(request)`, que lê o Bearer, acha o token, aplica o limite e registra o uso;
  - `rate-limit.ts`: o limitador em memória;
  - `params.ts`: o parâmetro `desde`, com zod;
  - `responses.ts`: `apiOk`, `apiError` e a serialização dos itens;
  - `handler.ts`: `apiRoute(fn)`, que junta autenticação, validação e resposta;
  - `types.ts`: `ApiTask` e `ApiTaskList`.
- `src/lib/tasks/service.ts`: `listTasksForApi(userId, since)`.
- `src/lib/lists/service.ts`: `listListsForApi(userId, since)`.
- `src/app/api/v1/listas/route.ts` e `src/app/api/v1/tarefas/route.ts` (novos), só com `GET`.
- `e2e/api.spec.ts` (novo).
- `docs/adr/0016-formato-da-api-de-leitura.md` (novo, proposto).

**Dados:** nenhuma migração. A tabela `api_token` (SPEC-69) já tem `token_hash` único e `last_used_at`. As tabelas `task` e `task_list` já têm `updated_at` e `deleted_at` (ADR 0004).

**Interfaces:**

- `findActiveApiToken(token: string) → { id, userId, lastUsedAt } | null`: procura por `hashApiToken(token)` com `deleted_at is null`. Antes de ir ao banco, recusa (`null`) o que não tiver o formato `kairo_` mais 43 caracteres base64url.
- `touchApiTokenLastUsed(id: string) → void`: `update api_token set last_used_at = now() where id = :id and deleted_at is null and (last_used_at is null or last_used_at < now() - interval '60 seconds')`. Não renova `updated_at`, porque o uso não é uma edição do token. `authenticateApiRequest` só chama essa função quando o `lastUsedAt` lido já indica mais de 60 segundos, e a condição no SQL protege contra duas requisições ao mesmo tempo.
- `createRateLimiter({ limit: 60, windowMs: 60_000, now = Date.now }) → { hit(key) → { ok: true } | { ok: false, retryAfterSeconds } }`: janela fixa por chave, num `Map` com `{ windowStart, count }`, recriada quando `now - windowStart >= windowMs`. Ao virar uma janela, as entradas vencidas são removidas. O módulo exporta uma instância única, usada por `authenticateApiRequest`.
- `authenticateApiRequest(request: Request) → { ok: true, userId } | { ok: false, response }`, nesta ordem: Bearer (o esquema não diferencia maiúsculas) → `findActiveApiToken` → `rateLimiter.hit(token.id)` → `touchApiTokenLastUsed`, quando preciso.
- `parseSince(searchParams) → { ok: true, since: Date | null } | { ok: false }`, com `z.iso.datetime({ offset: true })` do zod 4 (aceita `Z` e `±HH:MM` e recusa sem fuso).
- `listTasksForApi(userId, since: Date | null) → ApiTask[]` e `listListsForApi(userId, since: Date | null) → ApiTaskList[]`: sem `since`, `user_id = :userId and deleted_at is null`. Com `since`, `user_id = :userId and updated_at > :since`. Ordem `updated_at asc, id asc`. Tarefas sem lembretes (não chamam `withReminders`).
- `apiRoute(fn: (userId, since) → Promise<T[]>)`: devolve o `GET`. Ele autentica, valida o `desde`, lê o `syncedAt` do banco (`select clock_timestamp()`, o mesmo relógio do `updated_at`) antes de chamar `fn` e responde com `apiOk({ data, syncedAt })`. Ler `request.headers` faz o handler rodar na hora da requisição com `cacheComponents` (doc do Next 16.4.3). Erros inesperados seguem para o `onRequestError` (ADR 0008) e viram `500`.
- `src/app/api/v1/tarefas/route.ts`: `export const GET = apiRoute(listTasksForApi)`. O de listas faz o mesmo com `listListsForApi`.

**Decisões:**

- **Autenticação no route handler, com `/api/v1/*` fora do matcher do proxy** (recomendação da triagem): o handler procura o token por `hashApiToken` entre os não revogados e responde `401` em JSON, como pede o ADR 0015 ("o proxy precisa, na #70, deixar passar as rotas da API autenticadas por token") e como o ADR 0003 faz para as APIs. Tirar o prefixo do matcher, como já é feito com `/api/auth` e `/api/health`, evita uma consulta de sessão inútil a cada chamada. Alternativa descartada: checar o token no próprio proxy, que teria de ir ao banco e repassar o usuário ao handler por cabeçalho.
- **Limite de 60 requisições por minuto por token, em memória, com `429` e `Retry-After`** (recomendação da triagem): é o mesmo mecanismo do limite do login (ADR 0003), e o deploy tem um processo só (ADR 0007). Uma janela fixa basta para um app de um usuário. Alternativa descartada: o contador no banco, que custa uma escrita por requisição.
- **Último uso gravado no máximo uma vez por minuto por token** (recomendação da triagem): atende ao requisito "API (F20)" sem uma escrita a cada chamada. A condição fica no próprio `UPDATE`, então vale mesmo com requisições ao mesmo tempo. Alternativa descartada: gravar em toda requisição.
- **Excluídos voltam com `deletedAt` preenchido quando há `desde`, e sem `desde` só os ativos** (recomendação da triagem): segue o ADR 0004 ("a F20 pode responder com `updated_at > :desde`, incluindo os excluídos"). Alternativa descartada: uma lista separada só com os ids excluídos.
- **Tarefas recorrentes como as linhas reais, com a regra só na tarefa aberta** (recomendação da triagem): é o modelo do ADR 0014. As ocorrências futuras virtuais vão para a issue nova, junto com a expansão dos eventos. Alternativa descartada: expandir já nesta issue.
- **Formato com os campos dos tipos `Task` e `TaskList`, sem os lembretes, e versão no caminho** (recomendação da triagem): a resposta do usuário à pergunta 2 da triagem foi que não há necessidade específica, e os tipos das telas já são o modelo do produto. Registrado no ADR 0016. Alternativa descartada: um formato próprio da API, com campos renomeados.
- **Envelope `{ data, syncedAt }`, com `syncedAt` lido do banco antes da consulta:** o outro app sincroniza usando o relógio do servidor, sem depender do dele, e o envelope dá lugar para campos futuros sem quebrar o contrato. Como o instante é tirado antes da consulta, uma alteração feita durante a consulta volta de novo na chamada seguinte, em vez de se perder. Alternativa descartada: devolver a lista pura e deixar o outro app calcular o `desde` pelo maior `updatedAt` recebido, o que perde os itens excluídos quando a resposta vem vazia e trunca os microssegundos do Postgres.
- **`desde` como instante ISO 8601 com fuso obrigatório:** um horário sem fuso seria ambíguo entre o horário local e o UTC. Alternativa descartada: aceitar sem fuso e supor America/Sao_Paulo.
- **Rotas em português (`/api/v1/listas`, `/api/v1/tarefas`) e parâmetro `desde`:** seguem as rotas das telas (`/tarefas`, `/ajustes`) e os nomes usados na triagem. O código continua em inglês. Alternativa descartada: `/api/v1/tasks` e `/api/v1/lists`, que destoariam das URLs do app.

**Fontes da documentação:**

- next 16.4.3 (instalado) — `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` (métodos, `405`, route handlers com `cacheComponents` e leitura de `request.headers`), `16-proxy.md` e `03-api-reference/03-file-conventions/proxy.md` (matcher).
- zod 4.6.7 (instalado) — `node_modules/zod/v4/core/schemas.d.ts` (`z.iso.datetime` com a opção `offset`).
- drizzle-orm 0.45.4 (instalado) — não verificada. Usa só operadores que o projeto já usa (`and`, `eq`, `gt`, `isNull`, `asc`, `sql`).

**ADR:** `docs/adr/0016-formato-da-api-de-leitura.md` (proposto).

## Testes

- `src/proxy.test.ts`: o matcher não casa com `/api/v1/tarefas`, `/api/v1/listas` nem `/api/v1`, e casa com `/api/v1x` e `/api/tarefas` (CA2).
- `src/lib/api/rate-limit.test.ts`: 60 requisições passam e a 61ª devolve `retryAfterSeconds` entre 1 e 60. Com o relógio avançado além da janela, volta a passar. Duas chaves têm contagens independentes (CA8).
- `src/lib/api/params.test.ts`: aceita `Z`, `-03:00` e milissegundos. Recusa sem fuso, só a data, vazio e texto qualquer. Sem o parâmetro, `since: null` (CA6).
- `src/lib/api-tokens/service.db.test.ts` (acréscimos): `findActiveApiToken` acha pelo token, devolve `null` para revogado, inexistente e formato errado. `touchApiTokenLastUsed` grava quando o campo é nulo, não grava de novo dentro de 60 segundos, grava quando ele está mais antigo e não muda `updated_at` (CA9).
- `src/lib/api/auth.db.test.ts`: sem cabeçalho, `Basic`, Bearer vazio, inexistente e revogado devolvem `401` com `WWW-Authenticate`. Token válido devolve o `userId` e grava o último uso. `401` não grava nada (CA1, CA9).
- `src/lib/tasks/service.db.test.ts` e `src/lib/lists/service.db.test.ts` (acréscimos): `listTasksForApi` e `listListsForApi` sem `since` (só ativos), com `since` (alterados depois, inclusive excluídos, sem os anteriores), de outro usuário (nunca), ordem e tarefa solta pela exclusão da lista (CA5, CA7).
- `src/app/api/v1/tarefas/route.db.test.ts` e `src/app/api/v1/listas/route.db.test.ts`: chamam o `GET` com um `Request` e um token criado por `createApiToken`. Conferem `200`, envelope, campos exatos e serialização, `Cache-Control`, `400` para um `desde` inválido e `401` sem token (CA1, CA3, CA4, CA6).
- `e2e/api.spec.ts`: gera um token pela tela de `/ajustes`, cria uma lista e uma tarefa pela interface e, com um `request.newContext()` sem o `storageState` (sem cookie de sessão), confere:
  - `401` sem token e com token falso (CA1);
  - `200` com o token nos dois endpoints, com a lista e a tarefa criadas (CA3, CA4);
  - `desde` igual ao `syncedAt` depois de excluir a tarefa, que volta com `deletedAt` (CA5);
  - `405` no `POST` (CA10);
  - na volta a `/ajustes`, o token sem "Último uso: nunca" (CA9).

  O token é revogado no fim do teste.

- Comandos: `make test`, `make lint`, `make e2e`.

## Riscos e dúvidas

- O formato vira contrato com o outro app. Por isso fica no ADR 0016, e uma mudança incompatível exige `/api/v2`.
- O limite em memória vale por processo e zera a cada deploy. Com mais de um processo, o contador fica dividido (ADR 0016).
- Tirar `/api/v1/*` do matcher deixa a proteção de cada rota nova por conta dela. Toda rota do prefixo precisa usar o `apiRoute`, e o revisor deve conferir isso.
- Sem paginação, a resposta sem `desde` traz todas as tarefas, inclusive as concluídas. Para um usuário no piloto, isso cabe numa resposta. Se crescer, a paginação entra como campo novo do envelope.
- Uma transação de escrita que começa antes do `syncedAt` e só termina depois dele grava um `updated_at` anterior ao `syncedAt` e pode escapar da sincronização seguinte. Com um usuário só e escritas curtas, o risco é aceito e fica registrado.

## Histórico

- 2026-11-08: criação.
- 2026-11-08: aprovada.
