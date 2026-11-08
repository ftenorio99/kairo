# SPEC-50: Editar e excluir "só este" e "este e os próximos"

**Issue:** #50 · **PRD:** F7 (item 15 do fatiamento, M5) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-07

## Contexto

A F7 do PRD pede eventos recorrentes com "Editar ou excluir 'só este' ou 'este e os próximos'". A #49 (SPEC-49, ADR 0012) criou a regra de repetição em duas colunas, a expansão com a `rrule` e a ocorrência identificada pelo par (`id`, `occurrenceDate`), e deixou editar e excluir valendo só para a série inteira. Esta issue cria as exceções. O PRD trata as exceções como risco médio ("Recorrência com exceções gera bugs") e manda cobri-las com testes unitários. Na triagem, o usuário escolheu editar as ocorrências pela visão do dia, que até aqui era só leitura para eventos (SPEC-17).

## Objetivo

Na visão do dia, uma ocorrência de evento recorrente pode ser editada ou excluída só nela, dela em diante ou na série inteira. A agenda, a visão mensal e os lembretes passam a respeitar essas exceções.

## Comportamento esperado

**Visão do dia** (`/` e `/?dia=AAAA-MM-DD`): cada evento da lista "Itens do dia" ganha os botões **Editar** e **Excluir**. A semana e o mês continuam sem esses botões e levam ao dia, como hoje.

| Evento     | "Editar"                                                                                                                                                                                       | "Excluir"                                                                                                                                                            |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Não repete | Abre o formulário de evento no próprio item, preenchido, como em `/eventos` (SPEC-16).                                                                                                         | Troca os botões por **Confirmar exclusão** e **Cancelar**, como em `/eventos`.                                                                                       |
| Repete     | Troca os botões pela pergunta "Editar qual?", com **Só este**, **Este e os próximos**, **Todos** e **Cancelar**. A escolha abre o formulário no item, preenchido conforme a tabela de alcance. | Troca os botões pela pergunta "Excluir qual?", com **Só este**, **Este e os próximos**, **Todos** e **Cancelar**. A escolha exclui na hora, sem segunda confirmação. |

**Alcance**, para uma ocorrência com data de início **D** (`occurrenceDate`) de uma série que começa em **S**:

| Alcance                | Formulário vem com                                                                                                               | Salvar                                                                                                                                                                                                                                                          | Excluir                                                                          |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| **Só este**            | Os dados da ocorrência (título, dia inteiro, datas, horas, local, descrição). **Repetir**, **Até** e **Lembretes** não aparecem. | Grava uma exceção da série para **D** com os campos do formulário. A ocorrência passa a aparecer com esses dados, inclusive em outra data, se as datas mudaram. As outras ocorrências não mudam.                                                                | Grava uma exceção cancelada para **D**. A ocorrência some da agenda.             |
| **Este e os próximos** | Os dados da ocorrência, com **Repetir**, **Até** e **Lembretes** da série.                                                       | Com **D = S**, é igual a **Todos**. Senão, a série original passa a terminar em **D − 1 dia** (`repeat_until`), e uma série nova é criada com os campos do formulário. Ela começa na data de início do formulário e copia os lembretes que o formulário mandar. | Com **D = S**, exclui a série. Senão, a série passa a terminar em **D − 1 dia**. |
| **Todos**              | Os dados da série (as datas da primeira ocorrência), lidos do servidor.                                                          | Como a edição de hoje (SPEC-49).                                                                                                                                                                                                                                | Como a exclusão de hoje: a série some.                                           |

**Exceções já existentes:**

- Editar uma ocorrência que já tem exceção atualiza a mesma exceção. Excluir "só este" de uma ocorrência editada a torna cancelada.
- Editar **Todos** mantém as exceções cuja data **D** continua sendo uma ocorrência da regra nova: a cancelada continua cancelada, e a editada continua com os próprios dados. As outras exceções são descartadas.
- Em **Este e os próximos**, as exceções da série original com data a partir de **D** passam para a série nova quando a data continua sendo uma ocorrência dela. As outras são descartadas.

**Lembretes:**

- A ocorrência editada em "só este" dispara os lembretes da série, calculados sobre a data e a hora dela. Um lembrete incompatível com o horário dela (por exemplo, "15 minutos antes" numa ocorrência que virou dia inteiro) não dispara para essa ocorrência.
- A ocorrência cancelada não dispara.
- A série nova de "este e os próximos" tem os próprios lembretes, gravados a partir do formulário, que vem preenchido com os da série.

**Validação:** o formulário de "só este" usa as regras de horário de sempre (ADR 0006, SPEC-16). A regra da duração contra o intervalo (SPEC-49, CA3) não vale para uma ocorrência sozinha. "Este e os próximos" e "Todos" usam todas as regras da SPEC-49.

**Erros:**

| Situação                                                                                         | Resultado                                                                                     |
| ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| A ocorrência não existe mais: a série foi excluída, a data foi cancelada ou não pertence à regra | Alerta "Ocorrência não encontrada." no item, sem gravar nada.                                 |
| A action lança uma exceção                                                                       | Alerta "Não foi possível salvar. Tente de novo.", com o que foi digitado ainda no formulário. |

**Lista de `/eventos`:** "Editar" e "Excluir" continuam valendo para a série inteira, porque a linha representa a série (SPEC-49). A próxima ocorrência pula as datas canceladas.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Verificação                                                                                                     |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| CA1  | `expandOccurrences(event, from, to, exceptions)` não devolve a ocorrência de uma data cancelada. Ela devolve a ocorrência editada com os próprios dados (título, horas, local, descrição, datas) e o `occurrenceDate` original, inclusive quando ela foi movida para dentro do intervalo a partir de uma data fora dele, e não quando foi movida para fora. Sem exceções, o resultado é igual ao de hoje.                                                | unitário (`src/lib/events/recurrence.test.ts`)                                                                  |
| CA2  | `isOccurrence(event, date, exceptions)` é verdadeiro só para uma data da regra, até o **Até** e não cancelada. Os casos testados: uma data fora do dia da semana de uma série semanal, uma data depois do **Até**, uma data cancelada e uma data válida.                                                                                                                                                                                                 | unitário (`src/lib/events/recurrence.test.ts`)                                                                  |
| CA3  | Excluir "só este" grava uma exceção cancelada, e `listEventsInRange` deixa de devolver essa ocorrência e devolve as vizinhas. Excluir "só este" de novo na mesma data devolve "Ocorrência não encontrada.".                                                                                                                                                                                                                                              | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA4  | Editar "só este" grava uma exceção com os campos novos, e `listEventsInRange` devolve a ocorrência com eles. Editar de novo a mesma ocorrência atualiza a mesma linha (uma linha por série e data). Mover a ocorrência para outro dia a faz aparecer no dia novo e sumir do original.                                                                                                                                                                    | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA5  | "Este e os próximos" numa série semanal sem fim, na 3ª ocorrência: a série original passa a ter `repeat_until` = **D − 1**, e uma série nova começa em **D** com os campos editados e os lembretes enviados. A agenda das semanas antes de **D** mostra os dados antigos, e a de **D** em diante, os novos, sem ocorrência em dobro. Na 1ª ocorrência, a operação é igual a editar a série.                                                              | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA6  | Excluir "este e os próximos" na 3ª ocorrência deixa só as duas primeiras. Na 1ª ocorrência, a série é excluída.                                                                                                                                                                                                                                                                                                                                          | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA7  | Exceções sobrevivem como na seção "Exceções já existentes". Mudar o título de **Todos** mantém uma data cancelada e uma ocorrência editada. Mudar a série de semanal para diária mantém as exceções, que continuam sendo datas da regra. Mudar o dia de início para outro dia da semana descarta a exceção que deixou de ser data da regra. Em "este e os próximos", uma exceção posterior a **D** passa para a série nova.                              | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA8  | O agendador não envia o lembrete de uma ocorrência cancelada. Para uma ocorrência editada de 10:00 para 15:00 com "15 minutos antes", envia às 14:45 e não às 09:45. Para uma ocorrência editada para dia inteiro, não envia o "15 minutos antes".                                                                                                                                                                                                       | unitário (`src/lib/reminders/scheduler.db.test.ts`)                                                             |
| CA9  | As actions `updateEventOccurrence` e `deleteEventOccurrence` exigem a sessão, validam a entrada com o zod e devolvem "Ocorrência não encontrada." para uma série de outro usuário, excluída, ou para uma data que não é ocorrência. O formulário de "só este" não aplica a regra de duração contra o intervalo: um evento diário editado em "só este" para durar 2 dias é aceito.                                                                        | unitário (`src/lib/events/schema.test.ts` para o zod; `src/lib/events/service.db.test.ts` para o dono e a data) |
| CA10 | Na visão do dia, um evento comum mostra **Editar** e **Excluir** com o comportamento de `/eventos`. Um evento recorrente mostra a pergunta com as quatro opções. **Só este** abre o formulário sem **Repetir**, **Até** e **Lembretes**. **Todos** abre o formulário com os dados da série. **Cancelar** volta sem chamar nenhuma action. "Ocorrência não encontrada." aparece como alerta no item. Os itens da semana e do mês continuam sem os botões. | unitário (`src/app/agenda/agenda-item.test.tsx`, `src/app/agenda/week-view.test.tsx`)                           |
| CA11 | `listEvents` (lista de `/eventos`) mostra como próxima ocorrência a primeira data não cancelada.                                                                                                                                                                                                                                                                                                                                                         | unitário (`src/lib/events/service.db.test.ts`)                                                                  |
| CA12 | Ponta a ponta: criar em `/eventos` um evento semanal de dia inteiro começando hoje. Na visão do dia da semana seguinte, editar "só este" mudando o título, e o título novo aparece só nesse dia. Na semana depois, excluir "este e os próximos", e as semanas seguintes ficam sem ocorrência enquanto o dia de hoje continua com a original.                                                                                                             | e2e (`e2e/events.spec.ts`)                                                                                      |

## Fora de escopo

- **Editar ou excluir ocorrências na semana, no mês ou em `/eventos`:** a escolha do usuário foi a visão do dia (triagem, pergunta 1).
- **Lembretes próprios de uma ocorrência:** em "só este", a ocorrência usa os lembretes da série (recomendação 4 da triagem).
- **Mudar a regra numa ocorrência só:** **Repetir** e **Até** só existem em "Este e os próximos" e "Todos".
- **Mostrar em `/eventos` os dados de uma ocorrência editada:** a linha da série mostra a próxima ocorrência pela regra, só pulando as canceladas.
- **Desfazer uma exceção** (voltar a ocorrência para os dados da série) por um botão próprio: dá para editar "só este" de novo com os dados da série.
- **Exceções na API de leitura (F20):** é do M6, que vai usar o mesmo `expandOccurrences` com as exceções.
- **Tarefas recorrentes (F10):** é da #51.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/events-schema.ts`: tabela `event_exception` (seção Dados).
- `drizzle/0009_event_exceptions.sql` e `drizzle/meta/`: migração gerada pelo `drizzle-kit generate`, com o nome mudado para esse. Se a #51 entrar antes, use o próximo número livre.
- `src/lib/events/types.ts`: tipo `EventException` e o tipo `OccurrenceScope = "this" | "following" | "all"`.
- `src/lib/events/recurrence.ts`:
  - `expandOccurrences`, `nextOccurrence` e `lastOccurrence` ganham o parâmetro opcional `exceptions: EventException[] = []`;
  - a regra vira um `RRuleSet` com um `exdate` por exceção, cancelada ou editada;
  - as ocorrências editadas entram a partir das próprias linhas, com os campos delas e o `occurrenceDate` original;
  - função nova `isOccurrence(event, date, exceptions)`.

  Continua sendo o único módulo que conhece a `rrule`.

- `src/lib/events/schema.ts`:
  - `occurrenceInput`: `{ id, occurrenceDate, scope: "this" | "following" }` com os campos de evento;
  - no `scope: "this"`, sem `repeat`, `repeatUntil` e `reminders`, e só com o `checkSchedule`;
  - no `"following"`, com as regras da SPEC-49;
  - `deleteOccurrenceInput`: `{ id, occurrenceDate, scope: "this" | "following" }`.
- `src/lib/events/service.ts`:
  - `listEventsInRange` passa a carregar as exceções das séries do intervalo e as editadas cujas datas caem no intervalo (mesmo que a data original fique fora dele), e as passa ao `expandOccurrences`;
  - `listEvents` passa as exceções ao `nextOccurrence` e ao `lastOccurrence`;
  - novas `getEvent`, `updateEventOccurrence` e `deleteEventOccurrence`, cada uma numa transação;
  - `updateEvent` aplica a regra de sobrevivência das exceções (CA7).

  Toda escrita numa exceção renova o `updated_at` da série (ADR 0004).

- `src/lib/reminders/scheduler.ts`: `eventCandidates` carrega as exceções das séries da janela e as editadas cujo início cai nela. Ele gera os candidatos pelas ocorrências com exceções, usando a data, a hora, o título e o local de cada uma. Um lembrete incompatível com o horário da ocorrência é pulado com o `reminderScheduleError`.
- `src/app/actions/events.ts`: novas `getEvent(id)`, `updateEventOccurrence(input)` e `deleteEventOccurrence(input)`, no padrão das existentes (sessão, zod, serviço, `refresh()`).
- `src/app/agenda/agenda-item.tsx`:
  - prop nova `editable?: { today: string; allDayTime: string | null }`;
  - com ela, o item de evento ganha **Editar** e **Excluir**, a pergunta de alcance e o `EventForm`.
- `src/app/agenda/agenda-list.tsx`: repassa o `editable` para os itens.
- `src/app/agenda/day-view.tsx`: recebe o `allDayTime` e passa o `editable` só na lista "Itens do dia".
- `src/app/(app)/page.tsx`: busca o `getReminderSettings()` junto com o `getDayAgenda`, como `/eventos`.
- `src/app/(app)/eventos/event-form.tsx`: prop nova `occurrence?: { date: string; scope: "this" | "following" }`.
  - Com ela, salvar chama o `updateEventOccurrence`.
  - No `"this"`, **Repetir**, **Até** e **Lembretes** ficam escondidos.
- `docs/adr/0013-excecoes-de-eventos-recorrentes.md` (novo).
- Testes: `src/lib/events/recurrence.test.ts`, `src/lib/events/schema.test.ts`, `src/lib/events/service.db.test.ts`, `src/lib/reminders/scheduler.db.test.ts`, `src/app/agenda/agenda-item.test.tsx`, `src/app/agenda/week-view.test.tsx`, `src/app/(app)/eventos/event-form.test.tsx` e `e2e/events.spec.ts`. Conferido na `main`: todos existem.

**Dados:** tabela nova `event_exception`, sem mudança nas existentes:

| Coluna                                   | Tipo                               | Regra                                    |
| ---------------------------------------- | ---------------------------------- | ---------------------------------------- |
| `id`                                     | `text` PK                          | `crypto.randomUUID()`                    |
| `user_id`                                | `text` not null                    | FK `user`, cascade                       |
| `event_id`                               | `text` not null                    | FK `event`, cascade                      |
| `occurrence_date`                        | `date` not null                    | data original da ocorrência na série     |
| `cancelled`                              | `boolean` not null default `false` |                                          |
| `title`, `description`, `location`       | `text`                             | `title` obrigatório quando não cancelada |
| `start_date`, `end_date`                 | `date`                             | obrigatórias quando não cancelada        |
| `start_time`, `end_time`                 | `time`                             | juntas ou nulas, como no `event`         |
| `created_at`, `updated_at`, `deleted_at` | `timestamptz`                      | ADR 0004                                 |

- Checks: `event_exception_fields` (cancelada, ou `title`, `start_date` e `end_date` preenchidos), `event_exception_times_together` e `event_exception_end_after_start` (as mesmas regras do `event`, só quando não cancelada).
- Índice único parcial `event_exception_event_date_key` em (`event_id`, `occurrence_date`) `where deleted_at is null`: uma exceção ativa por ocorrência.
- Índice `event_exception_user_dates_idx` em (`user_id`, `start_date`, `end_date`), para achar as editadas movidas para o intervalo.

**Interfaces:**

- `type EventException = { occurrenceDate: string; cancelled: boolean; title: string | null; description: string | null; location: string | null; allDay: boolean; startDate: string | null; startTime: string | null; endDate: string | null; endTime: string | null; updatedAt: Date }`.
- `expandOccurrences(event, from, to, exceptions?)`, `nextOccurrence(event, today, exceptions?)` e `lastOccurrence(event, exceptions?)`: com `exceptions` vazio ou ausente, o resultado é igual ao de hoje.
- `isOccurrence(event: Recurring, date: string, exceptions?: EventException[]): boolean`.
- `getEvent(userId, id): Promise<CalendarEvent | null>`: a série, com as datas originais.
- `updateEventOccurrence(userId, input): Promise<CalendarEvent | null>`: devolve a ocorrência editada (`"this"`) ou a série nova (`"following"`); `null` quando a ocorrência não existe.
- `deleteEventOccurrence(userId, { id, occurrenceDate, scope }): Promise<boolean>`: `false` quando a ocorrência não existe.
- Actions: `getEvent(id)`, `updateEventOccurrence(input)` e `deleteEventOccurrence(input)` devolvem `ActionResult`. O erro "Ocorrência não encontrada." vai no campo `id`.

**Decisões:**

- **Três alcances, "Só este", "Este e os próximos" e "Todos"** (recomendação da triagem). A F7 pede os dois primeiros, e a edição da série inteira da #49 continua existindo. Alternativa descartada: só os dois da F7, que tiraria a edição da série inteira.
- **"Só este" grava uma exceção presa à data original, e o formulário não tem Repetir, Até nem Lembretes** (recomendação da triagem). O ADR 0012 identifica a ocorrência por (`id`, `occurrenceDate`) e prevê as exceções numa tabela própria. Na RFC 5545, que o PRD manda seguir, a exceção é um `EXDATE` ou uma instância com `RECURRENCE-ID`. Alternativa descartada: transformar a ocorrência num evento avulso, que perderia o vínculo com a série.
- **"Este e os próximos" encerra a série em D − 1 e cria uma série nova** (recomendação da triagem). Usa o modelo de duas colunas do ADR 0012 sem mudar o formato da regra. Alternativa descartada: um "corte" dentro da mesma série, que exigiria interpretar a regra em toda consulta.
- **Lembretes seguem as ocorrências** (recomendação da triagem). A editada dispara os da série no novo horário, a cancelada não dispara e a série nova copia os da original. A SPEC-49 diz que "cada lembrete do evento dispara em cada ocorrência", e o PRD trata lembrete perdido como risco alto. Alternativa descartada: o usuário refazer os lembretes, o que arrisca perder avisos.
- **As exceções sobrevivem à edição de "Todos" quando a data continua valendo** (recomendação da triagem). Na RFC 5545, um `RECURRENCE-ID` que não casa com uma instância é ignorado. Alternativa descartada: apagar todas as exceções a cada edição da série, o que desfaria mudanças sem o usuário pedir.
- **Editar e excluir ocorrências pela visão do dia** (resposta do usuário à pergunta 1 da triagem). É onde a ocorrência aparece com a data dela. Isso revê a decisão da SPEC-17 de não editar na agenda, só para eventos e só no dia. Alternativas descartadas: "Ver ocorrências" em `/eventos`, ou só a próxima ocorrência.
- **O alcance é escolhido antes de abrir o formulário, e não ao salvar.** O formulário precisa saber o alcance para vir preenchido certo: "Todos" mostra as datas da série, e "Só este" esconde Repetir. Alternativa descartada: perguntar ao salvar, como o Google Agenda, que obrigaria a trocar os dados do formulário depois de editados.
- **Excluir com alcance não pede uma segunda confirmação.** A pergunta "Excluir qual?" já é o segundo clique, como o "Confirmar exclusão" da SPEC-16. Alternativa descartada: alcance e depois confirmação, com três cliques.
- **`RRuleSet` com `exdate` para as datas com exceção.** As editadas entram pelas próprias linhas, com as datas e os campos delas. É o caminho que o ADR 0012 previu ("a #50 vai precisar do `RRuleSet`"), e a biblioteca já pula as datas excluídas no `between`, no `after` e no `before`. Alternativa descartada: filtrar as datas depois da expansão, o que deixaria o `nextOccurrence` e o `lastOccurrence` devolverem uma data cancelada.
- **Exceção numa tabela própria com os campos copiados, e não um JSON de diferenças.** Os checks do banco garantem as mesmas regras de horário do `event`, e a consulta acha uma ocorrência movida pelas datas dela. Alternativa descartada: uma coluna `jsonb` com só os campos mudados, que o banco não valida.
- **A lista de `/eventos` só pula as datas canceladas.** Ela não mostra os dados de uma ocorrência editada, para a linha continuar sendo a da série. Alternativa descartada: mostrar o período da editada, o que exigiria um tipo novo de linha na lista.

**Fontes da documentação:**

- rrule 2.8.1 (`package.json`) — Context7 `/jkbrzt/rrule`: `RRuleSet.prototype.exdate(dt)` ("Dates included that way will not be generated, even if some inclusive rrule or rdate matches them") e "Important: Use UTC dates". Versão não confirmada: a doc do Context7 não separa por versão, e a `rrule` não está instalada no `node_modules` da cópia compartilhada.
- drizzle-orm ^0.45.4 e zod ^4.6.7 — sem decisão nova de biblioteca. O índice único parcial e os checks seguem o padrão do `src/db/events-schema.ts`, e o zod segue o `superRefine` com `when` da SPEC-49.
- Next.js 16.4.3 — sem API nova: as actions e o `refresh()` seguem o padrão de `src/app/actions/events.ts`.

**ADR:** `docs/adr/0013-excecoes-de-eventos-recorrentes.md` (proposto), com a tabela de exceções, a divisão da série em "este e os próximos" e a regra de sobrevivência. Ele vale também para a F20.

## Testes

- `make test`:
  - `recurrence.test.ts`: CA1 e CA2, com datas fixas e os dois fusos do CA2 da SPEC-49 nos casos novos;
  - `schema.test.ts`: o zod do CA9 (sem regra de duração no "só este", com ela no "este e os próximos");
  - `service.db.test.ts` (eventos): CA3 a CA7, CA11 e a parte de dono e data do CA9;
  - `scheduler.db.test.ts`: CA8, com `now` e `send` injetados, como na SPEC-26;
  - `agenda-item.test.tsx` e `week-view.test.tsx`: CA10, com as actions simuladas;
  - `event-form.test.tsx`: o formulário com `occurrence` esconde os campos no `"this"` e chama `updateEventOccurrence`.
- `make e2e`: o CA12 em `e2e/events.spec.ts`, com datas calculadas a partir de hoje e localizadores com `exact: true` nos nomes curtos ("Todos", "Só este").
- `make lint`.

## Riscos e dúvidas

- **Tamanho:** a issue está no limite do G. Se a parte da agenda (CA10) passar do previsto, a interface pode ir para uma issue própria, com o serviço e o agendador entregues primeiro. A divisão seria combinada na issue, e não decidida na implementação.
- **Migração em paralelo com a #51:** a #51 também cria uma migração. A que entrar depois renumera a sua e gera de novo o `drizzle/meta/`.
- **Ocorrência movida para longe:** uma ocorrência editada para uma data muito distante da original precisa da consulta pelas datas da exceção (índice `event_exception_user_dates_idx`). Sem ela, a agenda não a encontraria.
- **Edição da série e lembretes:** como na SPEC-49, uma escrita na série (inclusive numa exceção) renova o `updated_at`. O agendador ignora disparos anteriores a ela, então uma ocorrência vencida e não enviada há menos de 1 hora não sai depois da edição.

## Histórico

- 2026-11-07: criação.
- 2026-11-07: aprovada.
