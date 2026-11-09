# SPEC-80: API de leitura: endpoint de eventos e ocorrências expandidas

**Issue:** #80 · **PRD:** F20 (item 27 do fatiamento, M6) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-09

## Contexto

A F20 do PRD é uma API REST só de leitura para outro aplicativo do usuário, e diz que "eventos e tarefas recorrentes são entregues como ocorrências expandidas dentro de um intervalo de datas". A #70 entregou a autenticação por token, o limite, o envelope `{ data, syncedAt }`, os erros e os endpoints de listas e tarefas (SPEC-70, ADR 0016). Na triagem da #70, a issue foi dividida, e esta é a segunda parte: o `GET /api/v1/eventos`, com as séries expandidas e as exceções aplicadas (ADR 0012 e 0013), e as ocorrências futuras das tarefas recorrentes no `GET /api/v1/tarefas` (ADR 0014). Com ela, o M6 fecha.

## Objetivo

O outro app chama `GET /api/v1/eventos?inicio=…&fim=…` e recebe cada ocorrência dos eventos do dono do token no intervalo, com as exceções aplicadas, e consegue sincronizar com o `desde` sem guardar ocorrências que não existem mais. O `GET /api/v1/tarefas`, com o mesmo intervalo, traz também as datas futuras das tarefas recorrentes.

## Comportamento esperado

Autenticação, limite, `405`, `Cache-Control: no-store`, `syncedAt` e o parâmetro `desde` seguem exatamente a SPEC-70 e o ADR 0016. O `desde` inválido continua com a mensagem da SPEC-70.

**Parâmetros de intervalo** (`inicio` e `fim`):

| Situação                                                                                                                                                                         | Resposta                                                                                                                                                         |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inicio` e `fim` em `AAAA-MM-DD`, datas válidas do calendário, com `fim` igual ou depois de `inicio` e no máximo 366 dias entre eles (de `2026-01-01` a `2027-01-02` é o limite) | Segue para o endpoint. O intervalo é inclusivo nas duas pontas e em datas locais (America/Sao_Paulo)                                                             |
| Em `/api/v1/eventos`, sem `inicio` ou sem `fim`                                                                                                                                  | `400` `{ "error": "invalid_request", "message": "Os parâmetros inicio e fim precisam ser datas AAAA-MM-DD, com fim a partir de inicio e até 366 dias depois." }` |
| Em `/api/v1/tarefas`, só um dos dois                                                                                                                                             | O mesmo `400`                                                                                                                                                    |
| Data em outro formato (`2026-11-9`, `09/11/2026`, com hora), data que não existe (`2026-02-30`), `fim` antes de `inicio` ou mais de 366 dias                                     | O mesmo `400`                                                                                                                                                    |
| `desde` e intervalo inválidos ao mesmo tempo                                                                                                                                     | O `400` do `desde` (validado antes, como na SPEC-70)                                                                                                             |

**`GET /api/v1/eventos`:**

| Situação                      | Resposta                                                                                                                                                                                                                                                                                                                                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Intervalo válido, sem `desde` | `200` com uma entrada por ocorrência de evento ativo que ocupa algum dia do intervalo (sobreposição do ADR 0006, a mesma da agenda): eventos comuns uma vez, séries expandidas, ocorrências canceladas fora, ocorrências editadas com os próprios campos, inclusive as movidas de fora para dentro do intervalo. Todas com `deletedAt: null`. `changedEventIds: null`                              |
| Intervalo válido, com `desde` | `200`. `changedEventIds` lista os ids de todo evento do dono com `updated_at > desde`, inclusive os excluídos e os que não têm ocorrência no intervalo. `data` traz, só desses eventos, as ocorrências no intervalo: as ativas com `deletedAt: null`, as canceladas ("só este") com `deletedAt` preenchido e, num evento excluído, as que ele teria no intervalo, todas com `deletedAt` preenchido |
| Ocorrências de outro usuário  | Nunca aparecem                                                                                                                                                                                                                                                                                                                                                                                     |
| Ordem de `data`               | `occurrenceDate` crescente, depois sem hora antes de com hora (`startTime` crescente), depois `id` crescente                                                                                                                                                                                                                                                                                       |

**Como o outro app sincroniza os eventos:** para cada id em `changedEventIds`, ele descarta as ocorrências daquele id que tinha no intervalo e guarda as que vieram em `data` com `deletedAt: null`. Isso cobre exceção nova, divisão "este e os próximos" (a série original encurta e a nova aparece com outro id), série que saiu do intervalo e evento excluído.

Corpo de sucesso de `/api/v1/eventos`:

```json
{
  "data": [/* ocorrências */],
  "changedEventIds": null,
  "syncedAt": "2026-11-09T13:44:50.123Z"
}
```

Item de evento: `{ id, title, description, location, allDay, startDate, startTime, endDate, endTime, repeat, repeatUntil, occurrenceDate, createdAt, updatedAt, deletedAt }`, com:

- `id` da série. Uma ocorrência é identificada pelo par (`id`, `occurrenceDate`), e `occurrenceDate` é a data original da ocorrência, mesmo numa editada que foi movida (ADR 0012 e 0013);
- `startDate`, `endDate`, `startTime`, `endTime`, `title`, `description`, `location` e `allDay` da ocorrência, já com a edição "só este" aplicada;
- `repeat` e `repeatUntil` da série, ou `null` num evento comum;
- datas em `AAAA-MM-DD`, horas em `HH:MM`, instantes em ISO 8601 UTC com milissegundos, campo sem valor como `null`;
- `updatedAt` e `createdAt` da série. `deletedAt` é o da série, num evento excluído, ou o `updatedAt` da exceção, numa ocorrência cancelada;
- sem os lembretes.

**`GET /api/v1/tarefas` com intervalo:**

| Situação                     | Resposta                                                                                                                                                                                                                                                                                                                 |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sem `inicio` e `fim`         | Igual à SPEC-70, byte a byte: mesmos itens, mesmos 12 campos, sem o campo `virtual`                                                                                                                                                                                                                                      |
| Com `inicio` e `fim`         | As mesmas linhas reais da SPEC-70 (o intervalo não filtra as tarefas reais), cada uma com `virtual: false`, seguidas das ocorrências virtuais, com `virtual: true`                                                                                                                                                       |
| Ocorrência virtual           | Uma por data da regra de cada tarefa recorrente aberta e não excluída que está entre as linhas da resposta, que cai no intervalo, que vem depois do `dueDate` e não antes de hoje (America/Sao_Paulo) e que não passa do `repeatUntil`. É a mesma conta do `nextRepeatDate` (ADR 0014), repetida para as datas seguintes |
| Campos da ocorrência virtual | Os da tarefa aberta, com o mesmo `id`, `dueDate` igual à data da ocorrência, `completedAt: null`, `deletedAt: null` e `virtual: true`. `dueTime`, `repeat`, `repeatUntil`, `listId`, `createdAt` e `updatedAt` são os da tarefa aberta                                                                                   |
| Com `desde` e intervalo      | As linhas reais do `desde` (SPEC-70) e as ocorrências virtuais das tarefas abertas recorrentes entre elas                                                                                                                                                                                                                |
| Ordem                        | As linhas reais na ordem da SPEC-70, depois as virtuais por `dueDate` crescente e `id` crescente                                                                                                                                                                                                                         |

**Como o outro app sincroniza as tarefas virtuais:** sempre que uma tarefa volta numa resposta com intervalo, as ocorrências virtuais dela que vieram são a lista completa daquele id no intervalo. Ao concluir uma tarefa recorrente, a concluída volta sem regra e sem virtuais, e a nova tarefa aberta, com outro id, traz as dela.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                | Verificação                                                                         |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| CA1  | `GET /api/v1/eventos` exige um token válido como as demais rotas `/api/v1/*`: sem token, ou com token inválido, devolve o `401` da SPEC-70, com `WWW-Authenticate: Bearer`. `POST` devolve `405`.                                                                                                                                                                                                                                                       | unitário (`src/app/api/v1/eventos/route.db.test.ts`) + e2e                          |
| CA2  | `inicio` e `fim` são validados como descrito: faltando em eventos, só um deles em tarefas, formato errado, data inexistente, `fim` antes de `inicio` ou mais de 366 dias devolvem `400` com `invalid_request` e a mensagem do intervalo. `2026-01-01` a `2027-01-02` passa e `2026-01-01` a `2027-01-03` não.                                                                                                                                           | unitário (`src/lib/api/params.test.ts` e `route.db.test.ts`)                        |
| CA3  | Sem `desde`, `/api/v1/eventos` devolve as ocorrências ativas no intervalo, com os 15 campos da tabela, sem lembretes, `deletedAt: null` e `changedEventIds: null`: evento comum uma vez, série diária com uma entrada por dia, evento de vários dias que começa antes de `inicio` e o ocupa, ocorrência cancelada fora e ocorrência editada com os campos dela e o `occurrenceDate` original, inclusive quando movida de fora para dentro do intervalo. | unitário (`src/lib/events/service.db.test.ts`) + e2e                                |
| CA4  | Com `desde`, `changedEventIds` traz todo evento do dono com `updated_at > desde`, inclusive excluído e sem ocorrência no intervalo, e nenhum outro. `data` traz só as ocorrências desses eventos: cancelada com `deletedAt` igual ao `updatedAt` da exceção, evento excluído com `deletedAt` em todas as ocorrências do intervalo. Um evento alterado antes do `desde` não volta.                                                                       | unitário (`service.db.test.ts`) + e2e                                               |
| CA5  | Uma divisão "este e os próximos" feita depois do `desde` faz voltar em `changedEventIds` os dois ids, a série original só com as ocorrências até a véspera e a nova com as seguintes. Uma série encurtada para terminar antes de `inicio` volta só em `changedEventIds`, sem ocorrências.                                                                                                                                                               | unitário (`service.db.test.ts`)                                                     |
| CA6  | Eventos e exceções de outro usuário nunca aparecem, nem em `data` nem em `changedEventIds`, com ou sem `desde`.                                                                                                                                                                                                                                                                                                                                         | unitário (`service.db.test.ts`)                                                     |
| CA7  | A ordem de `data` em eventos é `occurrenceDate`, depois sem hora antes de com hora e `startTime`, depois `id`.                                                                                                                                                                                                                                                                                                                                          | unitário (`service.db.test.ts`)                                                     |
| CA8  | `GET /api/v1/tarefas` sem `inicio` e `fim` continua igual à SPEC-70: os 12 campos, sem `virtual`. Os testes da SPEC-70 passam sem mudança.                                                                                                                                                                                                                                                                                                              | unitário (`src/app/api/v1/tarefas/route.db.test.ts`, testes existentes)             |
| CA9  | Com intervalo, `/api/v1/tarefas` traz as linhas reais com `virtual: false` e, para uma tarefa semanal aberta com vencimento hoje e intervalo de 4 semanas a partir de hoje, as 3 ocorrências seguintes com `virtual: true`, o `id` da tarefa, o `dueDate` de cada semana e `completedAt: null`. A data do vencimento não se repete como virtual.                                                                                                        | unitário (`src/lib/tasks/service.db.test.ts`) + e2e                                 |
| CA10 | As ocorrências virtuais respeitam o `repeatUntil`, pulam as datas antes de hoje numa tarefa atrasada (mantendo o dia da regra, como o `nextRepeatDate`) e não saem de tarefa concluída, excluída ou sem regra. Com `desde`, só saem das tarefas abertas recorrentes que vieram entre as linhas reais.                                                                                                                                                   | unitário (`src/lib/tasks/service.db.test.ts` e `src/lib/events/recurrence.test.ts`) |

## Fora de escopo

- Escrita pela API, paginação, busca por id e filtros além de `desde`, `inicio` e `fim`.
- Filtrar as tarefas reais pelo intervalo: ele só acrescenta as ocorrências virtuais.
- Lembretes na resposta.
- Ocorrências virtuais de tarefas no `/api/v1/eventos`, ou eventos no `/api/v1/tarefas`.
- Documentação OpenAPI, CORS e permissões por token.
- Mudar a autenticação, o limite de requisições ou o formato dos erros da SPEC-70.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/api/params.ts`: `parseRange(searchParams, { required })`, com zod, ao lado do `parseSince`.
- `src/lib/api/responses.ts`: `INVALID_RANGE_MESSAGE` e `invalidRange()`. O `apiOk` passa a aceitar campos extras no envelope.
- `src/lib/api/handler.ts`: o `apiRoute` passa a receber um objeto de consulta e uma opção de intervalo.
- `src/lib/api/types.ts`: `ApiEvent` e `ApiTaskOccurrence`.
- `src/lib/events/service.ts`: `listEventsForApi(userId, since, range)`.
- `src/lib/events/recurrence.ts`: `repeatDatesBetween(rule, due, today, from, to)`, para as datas virtuais das tarefas, e a expansão das ocorrências canceladas, que hoje saem da lista.
- `src/lib/tasks/service.ts`: `listTasksForApi(userId, since, range)` ganha o intervalo opcional.
- `src/app/api/v1/eventos/route.ts` (novo), `src/app/api/v1/tarefas/route.ts` e `src/app/api/v1/listas/route.ts` (para a assinatura nova do `apiRoute`).
- `e2e/api.spec.ts`: teste novo de eventos e tarefas com intervalo.
- `docs/adr/0016-formato-da-api-de-leitura.md`: seção dos eventos, dos parâmetros de intervalo, do `changedEventIds` e das ocorrências virtuais.

**Dados:** nenhuma migração. As tabelas `event`, `event_exception` e `task` já têm `updated_at` e `deleted_at`. Toda escrita numa exceção já renova o `updated_at` da série (`saveException` chama `updateActive`), e a divisão renova a série original e cria a nova, então o `updated_at` do evento basta para o `desde`.

**Interfaces:**

- `parseRange(searchParams, { required: boolean }) → { ok: true, range: { from, to } | null } | { ok: false }`: `inicio` e `fim` com `z.iso.date()` (só `AAAA-MM-DD` de datas válidas), `fim >= inicio` e no máximo 366 dias entre eles (`daysBetween`). Sem os dois e com `required: false`, `range: null`. Só um deles, ou sem os dois com `required: true`, é `{ ok: false }`.
- `apiRoute(fn, { range: "none" | "optional" | "required" } = { range: "none" })`, com `fn({ userId, since, range }) → Promise<T[] | { data: T[]; extra: Record<string, unknown> }>`. Ordem: autenticação → `parseSince` → `parseRange` (se a rota usa intervalo) → `syncedAt` → `fn`. Resposta `apiOk({ data, ...extra, syncedAt })`. Listas usa `"none"` e continua aceitando parâmetros desconhecidos, como na SPEC-70.
- `listEventsForApi(userId, since: Date | null, range) → { data: ApiEvent[]; changedEventIds: string[] | null }`:
  - sem `since`: reaproveita a consulta do `listEventsInRange` (sem os lembretes) e devolve `changedEventIds: null`;
  - com `since`: busca os eventos do dono com `updated_at > since`, inclusive excluídos, sem filtro de intervalo. `changedEventIds` são os ids deles. Para cada um, expande no intervalo com as exceções ativas, incluindo as canceladas como ocorrências com `deletedAt`. Num evento excluído, todas as ocorrências saem com o `deletedAt` dele.
- `expandOccurrences(event, from, to, exceptions, { includeCancelled })`: opção nova, padrão `false`, para as telas e o agendador não mudarem. Com `true`, a data cancelada que é da regra volta como ocorrência da série, com o campo `cancelledAt` vindo do `updatedAt` da exceção.
- `repeatDatesBetween({ repeat, repeatUntil }, due, today, from, to) → string[]`: as datas da regra que parte de `due`, depois de `due`, não antes de `today`, até o `repeatUntil` e dentro de `[from, to]`. A primeira coincide com o `nextRepeatDate(rule, due, today)` quando cai no intervalo.
- `listTasksForApi(userId, since, range: { from, to } | null) → (ApiTask | ApiTaskOccurrence)[]`: sem `range`, o resultado de hoje, sem tocar no formato. Com `range`, as linhas com `virtual: false` e, para cada tarefa aberta, não excluída e com `repeat`, as virtuais de `repeatDatesBetween(…, todayInSaoPaulo())`.
- `src/app/api/v1/eventos/route.ts`: `export const GET = apiRoute(…listEventsForApi…, { range: "required" })`. Tarefas usa `{ range: "optional" }`.

**Decisões:**

- **`inicio` e `fim` obrigatórios nos eventos, em datas locais inclusivas, pela sobreposição da agenda** (recomendação da triagem): o PRD fala em "ocorrências expandidas dentro de um intervalo de datas", o ADR 0012 diz que ninguém expande a série inteira, e o `listEventsInRange` (ADR 0006) já faz essa conta para a agenda. Alternativa descartada: um intervalo padrão quando o parâmetro falta.
- **Teto de 366 dias no intervalo** (recomendação da triagem): limita a expansão de uma série diária a uma resposta de tamanho previsível e ainda cobre um ano inteiro. Alternativa descartada: sem teto.
- **Ocorrência com os campos do `CalendarEvent`, sem lembretes, mais `deletedAt`, identificada por (`id`, `occurrenceDate`)** (recomendação da triagem): segue o ADR 0016 (campos dos tipos das telas) e o ADR 0012 (o `id` é o da série). Alternativa descartada: um id próprio por ocorrência, que a API teria de inventar, porque as ocorrências não são gravadas.
- **`desde` pelo `updated_at` do evento, com o evento alterado voltando com todas as ocorrências no intervalo e as canceladas e excluídas com `deletedAt`** (recomendação da triagem): segue o pedido da issue ("levando em conta as exceções"), o ADR 0016 (excluídos com `deletedAt`, numa consulta só) e o ADR 0013. Basta o `updated_at` do evento, porque toda escrita de exceção já o renova. Alternativa descartada: devolver só as ocorrências que mudaram, o que obriga o servidor a saber o que o consumidor já tinha.
- **`changedEventIds` no envelope dos eventos:** sem ele, uma série encurtada para antes de `inicio`, ou um evento excluído que não tinha ocorrência no intervalo, não teria nada em `data`, e o outro app ficaria com ocorrências que não existem mais. O ADR 0016 deixou o envelope aberto a campos novos. Ele sai `null` sem `desde`, porque campo sem valor nunca é omitido. Alternativa descartada: uma ocorrência "fantasma" com `deletedAt` para cada data removida, que exige saber as datas que existiam antes da mudança.
- **Ocorrências virtuais das tarefas com `inicio` e `fim` opcionais e o campo `virtual`** (recomendação da triagem): a issue põe as ocorrências futuras no próprio `/api/v1/tarefas`, o ADR 0014 guarda uma linha real por série aberta, e o ADR 0016 não deixa mudar o que já está no ar. Sem o intervalo, nada muda. Com ele, todas as entradas trazem `virtual`, para o outro app separar as reais das calculadas. Alternativa descartada: um endpoint à parte só para as virtuais.
- **Virtuais a partir de hoje e depois do vencimento, pela mesma conta do `nextRepeatDate`:** é a data que a próxima tarefa vai ter quando a atual for concluída (ADR 0014), então o que o outro app vê bate com o que o kairo vai criar. Alternativa descartada: expandir a partir do vencimento, mostrando datas passadas que o kairo nunca vai criar.
- **Exceções canceladas pela opção `includeCancelled` no `expandOccurrences`:** mantém a recorrência num módulo só (ADR 0012) e não muda o que a agenda, a visão mensal e o agendador recebem. Alternativa descartada: recalcular as canceladas fora do módulo.
- **O ADR 0016 é atualizado, sem ADR novo** (recomendação da triagem): ele já diz que "a issue dos eventos segue este formato". Alternativa descartada: um ADR 0017.

**Fontes da documentação:**

- zod 4.6.7 (instalado) — `node_modules/zod/v4/core/schemas.d.ts` e `node_modules/zod/v4/classic/iso.d.ts` (`z.iso.date()`, só `AAAA-MM-DD` e datas válidas). O `z.iso.datetime({ offset: true })` já é usado pela SPEC-70.
- rrule 2.8.1 (instalado) — não verificada. Usa só o que o `recurrence.ts` já usa (`RRule`, `RRuleSet`, `between`, `after`, `exdate`).
- next 16.4.3 (instalado) — `node_modules/next/dist/docs/01-app/01-getting-started/15-route-handlers.md` (route handler com `GET` e `405` nos outros métodos), como na SPEC-70.
- drizzle-orm 0.45.4 (instalado) — não verificada. Só operadores que o projeto já usa.

**ADR:** `docs/adr/0016-formato-da-api-de-leitura.md` (atualizado na implementação).

## Testes

- `src/lib/api/params.test.ts` (acréscimos): `parseRange` aceita o intervalo de 366 dias, recusa 367, `fim` antes de `inicio`, `2026-02-30`, `2026-11-9`, data com hora e só um dos parâmetros. Sem os dois, `null` com `required: false` e erro com `required: true` (CA2).
- `src/lib/events/recurrence.test.ts` (acréscimos): `includeCancelled` devolve a cancelada com `cancelledAt` e, sem a opção, nada muda. `repeatDatesBetween` com tarefa semanal, atrasada, com `repeatUntil` e mensal no dia 31 confere com o `nextRepeatDate` (CA10).
- `src/lib/events/service.db.test.ts` (acréscimos): `listEventsForApi` sem `since` (comum, série, vários dias, cancelada fora, editada e movida), com `since` (alterado, excluído, cancelada com `deletedAt`, divisão "este e os próximos", série encurtada antes do intervalo, evento anterior ao `since` fora), outro usuário e ordem (CA3 a CA7).
- `src/lib/tasks/service.db.test.ts` (acréscimos): `listTasksForApi` com intervalo, com virtuais da semanal, atrasada, com `repeatUntil`, concluída, excluída e sem regra, e com `desde` (CA9, CA10).
- `src/app/api/v1/eventos/route.db.test.ts` (novo): `401` sem token, `400` sem intervalo e com intervalo inválido, `200` com envelope, os 15 campos e `changedEventIds` (CA1 a CA3).
- `src/app/api/v1/tarefas/route.db.test.ts`: os testes atuais continuam sem mudança (CA8), mais `400` com só `inicio` e `200` com intervalo e `virtual` (CA2, CA9).
- `e2e/api.spec.ts` (teste novo): gera um token em `/ajustes`, cria pela interface um evento semanal e uma tarefa semanal com vencimento hoje e, sem o cookie de sessão, confere `401` sem token e `405` no `POST` de eventos (CA1), as ocorrências do evento num intervalo de 4 semanas (CA3), o `changedEventIds` e a ocorrência cancelada com `deletedAt` depois de excluir "só este" pela interface usando o `syncedAt` como `desde` (CA4) e as virtuais da tarefa no `/api/v1/tarefas` com intervalo (CA9). O token é revogado no fim.
- Comandos: `make test`, `make lint`, `make e2e`.

## Riscos e dúvidas

- O formato vira contrato. O `changedEventIds` e o campo `virtual` entram no ADR 0016, e mudar qualquer um depois exige `/api/v2`.
- O `/api/v1/listas` e o `/api/v1/tarefas` passam a usar a assinatura nova do `apiRoute`. Uma regressão ali quebra um contrato que já está no ar. Os testes da SPEC-70 precisam passar sem mudança.
- A expansão das canceladas mexe no `recurrence.ts`, que a agenda, a visão mensal e o agendador de lembretes usam. A opção fica desligada por padrão, e os testes atuais do módulo precisam passar sem mudança.
- "Hoje" nas ocorrências virtuais é o dia em America/Sao_Paulo no momento da requisição. Duas chamadas, uma antes e outra depois da meia-noite, podem trazer listas diferentes para a mesma tarefa sem que ela tenha mudado, e o `desde` não pega essa diferença. O outro app que quer as virtuais atualizadas precisa pedir sem `desde` de vez em quando. Fica registrado no ADR 0016.
- A transação longa que começa antes do `syncedAt` e termina depois continua com o risco aceito na SPEC-70.

## Histórico

- 2026-11-09: criação.
- 2026-11-09: aprovada.
