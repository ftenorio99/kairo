# SPEC-16: Modelo, API e telas de eventos

**Issue:** #16 · **PRD:** F3 (base para F4, F5, F7, F8, F15 e F20) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-04

## Contexto

A F3 do PRD pede "criar, editar e excluir eventos com início, fim, local e descrição". Esta issue cria o modelo de dados, as Server Actions e as telas, no mesmo padrão das tarefas (ADR 0004, SPEC-10 e SPEC-11). Na triagem, o usuário decidiu três coisas:

- um evento pode ser de dia inteiro;
- o fim pode cair em outro dia;
- até a #17, a tela mostra os eventos de hoje em diante, com um link para os passados.

O jeito de guardar o horário fica no ADR 0006, porque a #17, a recorrência, os lembretes e a F20 dependem dele.

## Objetivo

O usuário logado abre `/eventos` e consegue ver, criar, editar e excluir os seus eventos, com hora ou de dia inteiro e de um ou de vários dias, com validação no servidor e telas que funcionam a partir de 360 px de largura.

## Comportamento esperado

**Servidor** (Server Actions de `src/app/actions/events.ts`):

| Situação                                                           | Resultado                                                                                                                                                                |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `createEvent` com título, início e fim válidos                     | Grava o evento do usuário logado e devolve `{ ok: true, data: event }`.                                                                                                  |
| Título vazio, só espaços ou com mais de 200 caracteres             | `{ ok: false, errors: { title: [...] } }`. Nada é gravado.                                                                                                               |
| Descrição com mais de 5.000 caracteres, ou local com mais de 500   | Erro no campo `description` ou `location`.                                                                                                                               |
| Data fora de `AAAA-MM-DD` ou hora fora de `HH:MM`                  | Erro no campo correspondente (`startDate`, `startTime`, `endDate` ou `endTime`).                                                                                         |
| `allDay: false` sem `startTime` ou sem `endTime`                   | Erro no campo que falta: "Informe a hora de início." ou "Informe a hora de fim.".                                                                                        |
| `allDay: true` com alguma hora preenchida                          | Erro no campo da hora: "Evento de dia inteiro não tem hora.".                                                                                                            |
| Com hora, e o fim igual ao início ou antes dele                    | Erro em `endTime` (mesmo dia) ou em `endDate` (dia anterior): "O fim precisa ser depois do início.".                                                                     |
| Dia inteiro com `endDate` antes de `startDate`                     | Erro em `endDate`: "O fim precisa ser depois do início.". `endDate` igual a `startDate` é válido (evento de um dia).                                                     |
| `updateEvent` com `id` e todos os campos válidos                   | Substitui todos os campos do evento e renova `updatedAt`.                                                                                                                |
| `deleteEvent`                                                      | Marca `deletedAt`. O evento some de todas as listagens e não pode mais ser editado.                                                                                      |
| Operação sobre um evento inexistente, excluído ou de outro usuário | `{ ok: false, errors: { id: ["Evento não encontrado."] } }`.                                                                                                             |
| `listEvents({ period: "upcoming" })` (padrão)                      | Eventos com `endDate` igual a hoje (America/Sao_Paulo) ou posterior. Inclui os que já começaram e ainda não terminaram, e os de hoje que já acabaram. Ordem: veja o CA7. |
| `listEvents({ period: "past" })`                                   | Eventos com `endDate` antes de hoje, do mais recente para o mais antigo.                                                                                                 |
| Qualquer action sem sessão                                         | Lança `Error("Não autenticado")` (`requireSession()`, ADR 0003), sem tocar no banco.                                                                                     |

**Telas:**

| Situação                                                        | Resultado                                                                                                                                                                                                                                                   |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuário logado abre `/`                                         | Vê um link "Eventos", ao lado de "Tarefas", que leva para `/eventos`.                                                                                                                                                                                       |
| Abre `/eventos`                                                 | Vê o cabeçalho, com "Eventos", um link "Início" para `/` e o botão "Sair". Embaixo, o formulário de novo evento, a lista "Próximos eventos" e o link "Ver eventos passados" (`/eventos?periodo=passados`). Enquanto carrega, aparece "Carregando eventos…". |
| Abre `/eventos?periodo=passados`                                | Vê a lista "Eventos passados", sem o formulário, e o link "Ver próximos eventos" (`/eventos`).                                                                                                                                                              |
| Sem eventos na lista                                            | "Nenhum evento próximo." ou "Nenhum evento passado.".                                                                                                                                                                                                       |
| Formulário de novo evento                                       | Campos: título, a caixa "Dia inteiro", início (data e hora) e fim (data e hora). "Mais detalhes" mostra local e descrição, e começa fechado. A data de início vem preenchida com hoje.                                                                      |
| Marca "Dia inteiro"                                             | As horas de início e de fim são escondidas e enviadas como `null`. Desmarcar mostra as horas de novo, vazias.                                                                                                                                               |
| Preenche a hora de início com a hora de fim vazia               | A hora de fim recebe o início mais 1 hora. Se isso passar da meia-noite, a data de fim avança um dia.                                                                                                                                                       |
| Muda a data de início e a data de fim está vazia ou é anterior  | A data de fim recebe a mesma data do início.                                                                                                                                                                                                                |
| Clica em "Adicionar" com tudo válido                            | O evento é criado e aparece na lista na posição certa (ou fica só em "passados", se terminou antes de hoje). O formulário é limpo, volta à data de hoje, e o foco volta para o título.                                                                      |
| A action devolve erros de campo                                 | A mensagem aparece embaixo do campo, marcado com `aria-invalid`. O que foi digitado continua lá.                                                                                                                                                            |
| Exibição de um evento                                           | O título, o período formatado (CA11), o local (se houver) e um trecho da descrição (até 2 linhas).                                                                                                                                                          |
| "Editar" num evento                                             | O item vira o mesmo formulário, preenchido, com "Salvar" e "Cancelar". "Salvar" grava e volta ao modo de leitura. "Cancelar" descarta as mudanças.                                                                                                          |
| "Excluir" num evento                                            | O botão é trocado por "Confirmar exclusão" e "Cancelar". Confirmar exclui, e o evento some.                                                                                                                                                                 |
| A action responde "Evento não encontrado." ou lança uma exceção | No primeiro caso, a mensagem aparece como alerta no item. No segundo, aparece "Não foi possível salvar. Tente de novo.", e o que foi digitado continua lá. Enquanto a action roda, os controles daquele formulário ou item ficam desabilitados.             |
| Tela de 360 px de largura                                       | Nada passa da largura da tela, e os botões de cada item continuam alcançáveis.                                                                                                                                                                              |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Verificação                                           |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| CA1  | Uma migração nova cria a tabela `event` com `id`, `user_id` (FK para `user`, `on delete cascade`), `title`, `description`, `location`, `start_date` e `end_date` (`date`, não nulas), `start_time` e `end_time` (`time`), `created_at`, `updated_at` e `deleted_at` (`timestamptz`), mais um índice por `user_id`. Dois checks: as horas são nulas juntas ou preenchidas juntas, e o fim vem depois do início (regras do ADR 0006). `make db-migrate` aplica a migração.              | teste de banco + manual                               |
| CA2  | `createEvent` grava e devolve o evento do usuário da sessão, com o título sem espaços nas pontas, `allDay` derivado das horas e as horas em `"HH:MM"`. A descrição e o local vazios viram `null`.                                                                                                                                                                                                                                                                                     | teste de banco                                        |
| CA3  | A validação faz todas as recusas da tabela "Servidor" (limites de texto, formatos, horas exigidas ou proibidas por `allDay` e fim depois do início) e devolve os erros por campo, sem gravar nada.                                                                                                                                                                                                                                                                                    | unitário (schema) + teste de banco                    |
| CA4  | O banco recusa, pelos checks, um evento com só uma das horas, com hora e fim igual ou anterior ao início, e de dia inteiro com `end_date` antes de `start_date`, mesmo que o serviço seja chamado sem passar pelo zod.                                                                                                                                                                                                                                                                | teste de banco                                        |
| CA5  | `updateEvent` substitui todos os campos e renova `updatedAt`. Ele passa um evento com hora para dia inteiro (as horas viram `null`) e de volta, e aplica as mesmas validações do CA3.                                                                                                                                                                                                                                                                                                 | teste de banco                                        |
| CA6  | `deleteEvent` preenche `deletedAt` e `updatedAt`. Depois disso, o evento não aparece em `listEvents`, e `updateEvent` e `deleteEvent` respondem "Evento não encontrado.".                                                                                                                                                                                                                                                                                                             | teste de banco                                        |
| CA7  | Com um `today` fixo, `listEvents("upcoming")` devolve os eventos com `end_date >= today`, inclusive um de vários dias que começou antes de hoje, na ordem `start_date` crescente, depois os sem hora antes dos com hora, depois `start_time` crescente, depois `created_at`. `listEvents("past")` devolve os com `end_date < today`, por `start_date` decrescente, depois `start_time` decrescente com os sem hora no fim, depois `created_at` decrescente. Excluídos nunca aparecem. | teste de banco                                        |
| CA8  | Toda action chama `requireSession()` antes de acessar o banco, e sem sessão lança "Não autenticado" sem chamar o serviço. As operações só enxergam eventos do usuário: o de outro usuário responde "Evento não encontrado." e não aparece na listagem. As mutações bem-sucedidas chamam `refresh()`, e as com erro não chamam.                                                                                                                                                        | unitário (sessão e serviço mockados) + teste de banco |
| CA9  | `/eventos` mostra o formulário e os próximos eventos na ordem do CA7, o estado vazio e o link para os passados. `/eventos?periodo=passados` mostra os passados, sem formulário, e o link de volta. `/` ganha o link "Eventos". Sem sessão, `/eventos` redireciona para `/login` (proxy da #8).                                                                                                                                                                                        | unitário (`EventList`, página inicial) + e2e          |
| CA10 | O formulário envia `createEvent` ou `updateEvent` com todos os campos. Com "Dia inteiro", as horas ficam escondidas e vão como `null`. Ele preenche a hora de fim (início + 1 h, avançando a data se passar da meia-noite) e a data de fim, como na tabela "Telas", sem sobrescrever um fim já válido. Os erros aparecem por campo, com `aria-invalid` e `aria-describedby`, e os valores ficam. Em sucesso na criação, o formulário é limpo e o foco volta para o título.            | unitário (`EventForm`, action mockada)                |
| CA11 | `formatEventRange(event, today)` devolve: "sex., 10 de nov., 09:30–10:30" (com hora, mesmo dia); "sex., 10 de nov., 22:00 – sáb., 11 de nov., 02:00" (com hora, vários dias); "sex., 10 de nov. · dia inteiro"; e "sex., 10 de nov. – dom., 12 de nov. · dia inteiro". O ano aparece em cada data que não for do ano de `today`, como no `formatDue` das tarefas.                                                                                                                     | unitário (`format.ts`)                                |
| CA12 | "Editar" abre o formulário preenchido, inclusive com "Dia inteiro" marcado quando é o caso. "Salvar" chama `updateEvent`, e "Cancelar" volta sem chamar. "Excluir" só chama `deleteEvent` depois de "Confirmar exclusão". "Evento não encontrado." aparece como alerta no item. Exceção mostra "Não foi possível salvar. Tente de novo.", e os controles ficam desabilitados enquanto a action roda.                                                                                  | unitário (`EventItem`)                                |
| CA13 | Ponta a ponta, em `/eventos`: criar um evento com hora, editá-lo para dia inteiro de vários dias, ver o novo período na lista e excluí-lo. Um evento criado com fim antes de hoje aparece em "Eventos passados" e não em "Próximos eventos". Em 360 px de largura, a página não tem rolagem horizontal.                                                                                                                                                                               | e2e (`e2e/events.spec.ts`)                            |
| CA14 | `make lint`, `make test`, `make e2e` e os checks do CI ficam verdes.                                                                                                                                                                                                                                                                                                                                                                                                                  | manual (checks do PR)                                 |

## Fora de escopo

- **Visão do dia e da semana com eventos e tarefas juntos, e a `/` virar a agenda:** ficam com a #17.
- **Recorrência e o "só este" / "este e os próximos":** itens 14 e 15.
- **Lembretes:** M4 (#25, #26 e #27).
- **Visão mensal:** F8, item 17.
- **Busca:** F15.
- **Participantes, convites, anexos e link de reunião próprio:** fora do PRD. O link vai no local ou na descrição (`docs/mapeamento-layout-prd.md`).
- **Mais de um fuso horário:** fora do PRD (ADR 0006).
- **Atualização otimista, desfazer a exclusão e restaurar eventos excluídos.**
- **Paginação dos eventos passados:** com um usuário e um ano de dados, a lista inteira cabe. Se pesar, vira outra issue.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/events-schema.ts`: tabela `event` com Drizzle, no mesmo estilo de `src/db/tasks-schema.ts`. Usa `date` com `mode: "string"`, `time`, `timestamp` com `withTimezone: true`, os dois `check()` e o índice `event_user_id_idx`.
- `src/db/schema.ts`: passa a reexportar `./events-schema`.
- `drizzle/0004_events.sql` e os metadados, gerados com `pnpm db:generate --name events`.
- `src/lib/events/schema.ts`: schemas do zod 4.
  - `eventFields`:
    - `title`: `trim`, 1 a 200;
    - `description`: até 5.000, e a string vazia vira `null`;
    - `location`: até 500, e a string vazia vira `null`;
    - `allDay`: `boolean`;
    - `startDate` e `endDate`: `z.iso.date()`;
    - `startTime` e `endTime`: `HH:MM` ou `null`.
  - `createEventInput`: `eventFields` com um `superRefine` para as regras de `allDay` e de fim depois do início. As datas `AAAA-MM-DD` e as horas `HH:MM` comparam certo como texto. Cada erro vai no campo da tabela "Servidor".
  - `updateEventInput`: `createEventInput` mais o `id`.
  - `listEventsInput`: `{ period: "upcoming" | "past" }`, com `"upcoming"` como padrão.
  - `eventId`.

  O título e a descrição reaproveitam as constantes e as mensagens de `src/lib/tasks/schema.ts` quando forem iguais. O `fieldErrors` é importado de lá.

- `src/lib/events/types.ts`: o tipo `CalendarEvent` (veja Interfaces). Reaproveita o `ActionResult` de `src/lib/tasks/types.ts`.
- `src/lib/events/service.ts`: funções puras de acesso ao banco, que recebem `userId` e filtram `user_id` e `deleted_at is null`. Toda escrita renova `updated_at`.
  - `createEvent(userId, input)`;
  - `listEvents(userId, { period, today })`, em que `today` (`"AAAA-MM-DD"`) vem da action, para o teste fixar a data;
  - `updateEvent(userId, id, input)`;
  - `deleteEvent(userId, id)`.

  Cada uma devolve o `CalendarEvent` ou `null` quando não encontra. O `allDay` é derivado de `start_time is null`, e as horas saem normalizadas para `"HH:MM"`.

- `src/app/actions/events.ts`: arquivo com `"use server"`. As actions `createEvent`, `updateEvent`, `deleteEvent` e `listEvents` seguem os mesmos passos de `src/app/actions/tasks.ts`: `requireSession()`, zod, serviço e `refresh()` só no sucesso. `listEvents` passa `todayInSaoPaulo()` ao serviço.
- `src/lib/events/format.ts`: `formatEventRange(event, today)`, que monta as datas com o `formatDue` e o `todayInSaoPaulo` de `src/lib/tasks/format.ts`, e `addOneHour(date, time)` → `{ date, time }`, para o preenchimento automático do fim.
- `src/app/eventos/page.tsx` (Server Component): `metadata` com o título "Eventos · kairo". Tem o cabeçalho estático e um `<Suspense fallback="Carregando eventos…">` com o componente assíncrono que lê `searchParams.periodo` e chama a action `listEvents`. Qualquer valor diferente de `"passados"` vale como próximos. Se a leitura devolver `ok: false`, mostra "Não foi possível carregar os eventos.".
- `src/app/eventos/event-list.tsx` (Client Component): `EventList({ events, period, today })`. Mostra o `EventForm` de criação (só em `upcoming`), a região com o título da lista ("Próximos eventos" ou "Eventos passados"), o estado vazio e o link para o outro período.
- `src/app/eventos/event-form.tsx` (Client Component): `EventForm({ mode, event?, today, onDone?, onCancel? })`, reaproveitado na criação e na edição. Tem campos controlados, a caixa "Dia inteiro", o preenchimento automático do fim, "Mais detalhes" na criação e `useTransition` com o tratamento de erros, como o `TaskForm`.
- `src/app/eventos/event-item.tsx` (Client Component): `EventItem({ event, today })`, com os modos leitura, edição e confirmação de exclusão, como o `TaskItem`.
- `src/app/page.tsx`: ganha o link "Eventos", ao lado de "Tarefas".
- `src/test/db.ts`: o `truncate` passa a incluir `"event"`.
- `src/db/migrations.db.test.ts`: passa a esperar 5 migrações.
- `e2e/events.spec.ts` e, se precisar, um `createEvent(page, ...)` em `e2e/helpers.ts`. Os títulos levam o sufixo de `uniqueTitle` (ADR 0005).

**Dados:** tabela `event`, com as regras de horário do ADR 0006.

| Coluna        | Tipo                   | Regra                                                  |
| ------------- | ---------------------- | ------------------------------------------------------ |
| `id`          | `text` PK              | UUID gerado no servidor                                |
| `user_id`     | `text` not null        | FK `user.id`, `on delete cascade`, índice              |
| `title`       | `text` not null        | 1 a 200 caracteres (zod)                               |
| `description` | `text`                 | até 5.000 caracteres (zod)                             |
| `location`    | `text`                 | até 500 caracteres (zod)                               |
| `start_date`  | `date` not null        | data local (America/Sao_Paulo)                         |
| `start_time`  | `time`                 | hora local; nula = dia inteiro                         |
| `end_date`    | `date` not null        | data local; no dia inteiro, é o último dia (inclusiva) |
| `end_time`    | `time`                 | hora local; nula junto com `start_time`                |
| `created_at`  | `timestamptz` not null | `default now()`                                        |
| `updated_at`  | `timestamptz` not null | `default now()`, renovado em toda escrita              |
| `deleted_at`  | `timestamptz`          | `null` = ativo                                         |

Os dois checks são estes:

- `event_times_together`: `(start_time is null) = (end_time is null)`;
- `event_end_after_start`: `end_date > start_date or (end_date = start_date and (start_time is null or end_time > start_time))`.

**Interfaces** (`src/app/actions/events.ts`):

- `createEvent(input)` → `ActionResult<CalendarEvent>`
- `updateEvent(input: { id, ...todos os campos })` → `ActionResult<CalendarEvent>`
- `deleteEvent(id)` → `ActionResult<CalendarEvent>`
- `listEvents({ period?: "upcoming" | "past" })` → `ActionResult<CalendarEvent[]>`
- Entrada de criação e edição: `{ title, description?, location?, allDay, startDate, startTime, endDate, endTime }`, com as horas em `"HH:MM"` ou `null`.
- `CalendarEvent`: `{ id, title, description: string | null, location: string | null, allDay: boolean, startDate: string, startTime: string | null, endDate: string, endTime: string | null, createdAt: Date, updatedAt: Date }`.
- Rotas: `GET /eventos` e `GET /eventos?periodo=passados`, protegidas pelo proxy (#8).
- Componentes:
  - `EventList({ events, period, today })`;
  - `EventForm({ mode, event?, today, onDone?, onCancel? })`;
  - `EventItem({ event, today })`.
- Funções:
  - `formatEventRange(event, today)` → `string`;
  - `addOneHour(date, time)` → `{ date, time }`.

**Decisões:**

- **Horário em data e hora locais, com o dia inteiro sendo o evento sem hora (ADR 0006):** segue o ADR 0004, não inventa uma hora para o dia inteiro, e serve ao RRULE com horário local e à sobreposição de dias da #17. Alternativa descartada: `start_at` e `end_at` em `timestamptz` com uma coluna `all_day`.
- **`allDay` derivado, sem coluna própria:** as horas nulas já dizem isso, e uma coluna a mais seria mais uma regra para manter em sincronia. Alternativa descartada: coluna `all_day boolean`.
- **Regras de horário também em checks do banco, não só no zod:** a #17, a recorrência e a F20 vão ler essas colunas confiando nelas, e um check custa uma linha. Alternativa descartada: validar só no zod, como o resto dos campos.
- **`updateEvent` substitui todos os campos, sem atualização parcial:** as regras de horário cruzam quatro campos e o `allDay`, e validar uma atualização parcial exigiria ler o evento antes. O formulário sempre tem todos os campos. Alternativa descartada: atualização parcial como a das tarefas (SPEC-10).
- **"Próximos" = `end_date >= hoje`:** um evento de vários dias em andamento continua visível, como pede a triagem, e a regra não depende da hora atual, então um evento de hoje que já acabou fica na lista até o fim do dia. Alternativa descartada: comparar com o instante atual, que tiraria da lista um evento das 9h às 10h às 10h01 e exigiria converter o fuso na consulta.
- **Rota `/eventos`, com os passados em `?periodo=passados`:** a `/` vai ser a visão do dia da #17, como a SPEC-11 já previu para `/tarefas`, e o filtro por `searchParams` repete o padrão do filtro de listas de `/tarefas`. Alternativas descartadas: `/agenda`, que é o nome natural da visão da #17, e a rota `/eventos/passados`, uma página a mais com o mesmo conteúdo.
- **Preenchimento automático do fim (início + 1 h e a mesma data):** evita digitar quatro campos a cada evento, como faz o Google Agenda que o app substitui. Ele só preenche um fim vazio ou anterior ao início. Alternativa descartada: deixar os campos de fim sempre vazios.
- **Tipo `CalendarEvent`, não `Event`:** evita a confusão com o `Event` do DOM nos Client Components. Alternativa descartada: `Event`, que obrigaria a cuidar das importações em cada arquivo.
- **Local com até 500 caracteres:** cabe um endereço ou um link de reunião (`docs/mapeamento-layout-prd.md`). Alternativa descartada: 200, como o título, que corta links longos.
- **Formatação reaproveitando o `formatDue` das tarefas:** é o mesmo texto de data das tarefas, e evita uma segunda regra de ano e de fuso. Alternativa descartada: mover os helpers de data para um `src/lib/dates/`, uma refatoração fora do escopo, que a #17 pode fazer se precisar.

**Fontes da documentação:**

- next 16.4.3, doc local:
  - `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`: ler a sessão e os `searchParams` dentro de `<Suspense>` com `cacheComponents: true` (`next.config.ts`);
  - `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`: Server Functions com a sessão conferida em cada uma e `refresh()` de `next/cache`;
  - `node_modules/next/dist/docs/01-app/02-guides/forms.md`: estados de envio.
- drizzle-orm 0.45.4 e drizzle-kit 0.31.11: versões instaladas. `date`, `time`, `timestamp` e `check()` já são usados em `src/db/tasks-schema.ts`, e a migração `0002_tasks.sql` foi gerada com eles. Sem consulta nova nesta etapa.
- zod 4.6.7: versão no lockfile. `z.iso.date()`, `superRefine` e `z.flattenError()` estão no padrão de `src/lib/tasks/schema.ts`. O `superRefine` vem do conhecimento do modelo, sem verificação. Se a API do zod 4 pedir `.check()` no lugar, a implementação usa o equivalente e registra no PR.
- Nenhuma biblioteca nova.

**ADR:** `docs/adr/0006-modelo-de-horario-dos-eventos.md` (aceito), com o modelo de horário. As regras gerais de dados e mutações continuam no ADR 0004, e as de teste de ponta a ponta no ADR 0005.

## Testes

- **`src/lib/events/schema.test.ts`** (unit), para o CA3:
  - título vazio e com 201 caracteres;
  - descrição com 5.001 caracteres e local com 501;
  - data e hora em formato errado;
  - `allDay: false` sem cada hora, e `allDay: true` com hora;
  - fim igual ao início, fim antes no mesmo dia e fim num dia anterior;
  - dia inteiro com fim antes e com fim igual (este último é válido);
  - evento das 22:00 às 02:00 do dia seguinte (válido).
- **`src/lib/events/service.db.test.ts`** (db):
  - criação com `allDay` derivado e as horas em `"HH:MM"` (CA2);
  - inserts diretos que violam cada check (CA4);
  - substituição completa, a troca de com hora para dia inteiro e de volta, e `updated_at` maior depois de cada escrita (CA5);
  - exclusão e tentativa de editar e de excluir de novo (CA6);
  - ordem das duas listagens com um `today` fixo, com eventos com e sem hora, de vários dias em andamento, de hoje já terminados e passados (CA7);
  - isolamento entre dois usuários (CA8).
- **`src/app/actions/events.test.ts`** (unit), com a sessão, o serviço e `next/cache` mockados:
  - sem sessão, lança e não chama o serviço;
  - passa `session.user.id` e `todayInSaoPaulo()` ao serviço;
  - erro de validação não chama o serviço nem `refresh`;
  - sucesso chama `refresh` (CA8).
- **`src/lib/events/format.test.ts`** (unit), para o CA11:
  - os quatro formatos;
  - outro ano;
  - `addOneHour` com `23:30` virando o dia seguinte às `00:30`;
  - `2026-01-01`, que não pode virar 31/12.
- **`src/app/eventos/event-form.test.tsx`** (unit, jsdom), para o CA10:
  - envio com e sem "Dia inteiro";
  - o preenchimento automático do fim;
  - um fim já válido que não é sobrescrito;
  - erros por campo;
  - limpeza e foco depois de criar.
- **`src/app/eventos/event-item.test.tsx`** (unit, jsdom): editar, salvar, cancelar, exclusão em dois cliques, "Evento não encontrado." e exceção (CA12).
- **`src/app/eventos/event-list.test.tsx`** (unit, jsdom): ordem igual à recebida, estados vazios, formulário só em próximos, e os links entre os períodos (CA9).
- **`src/app/page.test.tsx`:** confere o link "Eventos" (CA9).
- **`src/db/migrations.db.test.ts`:** espera 5 migrações (CA1).
- **`e2e/events.spec.ts`** (Playwright, ADR 0005), para o CA13:
  - o fluxo com hora, a edição para dia inteiro de vários dias e a exclusão;
  - um evento terminado antes de hoje indo para os passados;
  - um `describe` com `viewport` de 360 px conferindo que `document.documentElement.scrollWidth <= 360`;
  - um teste sem sessão (`storageState` vazio) indo para `/login` (CA9).
- **Manual, registrado no PR:**
  - `make db-migrate` aplica a `0004`, e `\d event` no `psql` mostra os checks e o índice (CA1);
  - checks do PR (CA14).
- **Comandos:** `make lint`, `make test` e `make e2e`.

## Riscos e dúvidas

- **Tamanho:** a issue junta modelo, API e telas, e fica no limite do G. Se as telas passarem do previsto, pare e proponha separar as telas numa issue própria, em vez de aumentar o escopo.
- **Checks com `time`:** se o drizzle-kit não gerar bem o check que compara `time` com `null`, escreva o SQL do check na migração gerada e registre no PR.
- **"Hoje" no servidor:** `listEvents` usa `todayInSaoPaulo()`. Perto da meia-noite, a lista pode mudar entre duas visitas, e esse é o comportamento esperado.
- **Horário de verão:** o Brasil não tem horário de verão hoje. O `addOneHour` soma uma hora na hora local, sem fuso, e isso basta. Se o horário de verão voltar, os lembretes (#26) é que precisam tratar, não esta issue.
- **Hidratação:** `formatEventRange` roda no cliente com o `today` vindo do servidor e formata em UTC, como o `formatDue`. Se houver aviso de hidratação, formate no servidor e registre no PR.

## Histórico

- 2026-11-04: criação, com as decisões da triagem (dia inteiro, vários dias, próximos e passados).
- 2026-11-04: aprovada.
