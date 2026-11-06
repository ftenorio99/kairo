# SPEC-49: Regras de recorrência e exibição de eventos recorrentes

**Issue:** #49 · **PRD:** F7 (item 14 do fatiamento, M5) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

A F7 do PRD pede eventos recorrentes: "repetição diária, semanal, mensal e anual, com fim opcional. Editar ou excluir 'só este' ou 'este e os próximos'". O fatiamento divide a F7 em duas partes: esta issue (item 14) cria a regra e mostra as ocorrências, e a #50 (item 15) trata das exceções. Ela usa o modelo de horário do ADR 0006, que já prevê a recorrência sobre data e hora locais, e os lembretes do ADR 0011, que deixa para a recorrência decidir como o lembrete vale em cada ocorrência. A visão mensal (#52), as tarefas recorrentes (#51) e a API de leitura (F20) vão ler a mesma expansão.

## Objetivo

Um evento pode repetir todo dia, toda semana, todo mês ou todo ano, até uma data ou sem fim. Cada ocorrência aparece na visão do dia e da semana e dispara os lembretes do evento.

## Comportamento esperado

**Formulário de evento** (criar e editar, em `/eventos`):

- Ganha o campo **Repetir**, com as opções "Não repete" (padrão), "Todo dia", "Toda semana", "Todo mês" e "Todo ano".
- Com uma repetição escolhida, aparece o campo **Até** (data, opcional). Vazio quer dizer sem fim. Voltar para "Não repete" limpa o **Até**.
- A regra parte da data de início do evento:

| Repetição   | Ocorrências                                                                                  |
| ----------- | -------------------------------------------------------------------------------------------- |
| Todo dia    | Todos os dias a partir do início.                                                            |
| Toda semana | No mesmo dia da semana do início.                                                            |
| Todo mês    | No mesmo dia do mês do início. Nos meses sem esse dia (ex.: 31 em abril), não há ocorrência. |
| Todo ano    | No mesmo dia e mês do início. Um evento de 29/02 só ocorre nos anos bissextos.               |

- O **Até** é inclusivo: uma ocorrência que começa nessa data ainda acontece.
- Cada ocorrência tem a mesma duração do evento original, com as mesmas horas. Um evento de sexta a domingo que repete toda semana ocupa sexta, sábado e domingo de cada semana.

**Erros de validação** (mensagem embaixo do campo, como nos outros erros do formulário):

| Situação                                                                                       | Campo         | Mensagem                                           |
| ---------------------------------------------------------------------------------------------- | ------------- | -------------------------------------------------- |
| **Até** antes da data de início                                                                | `repeatUntil` | "A repetição termina antes do início."             |
| **Até** preenchido com "Não repete"                                                            | `repeatUntil` | "Escolha a repetição antes da data final."         |
| A ocorrência não termina antes da seguinte começar (ex.: evento de 2 dias que repete todo dia) | `repeat`      | "O evento dura mais que o intervalo da repetição." |

**Visões do dia e da semana** (`/` e `/semana`): cada ocorrência aparece nos dias que ocupa, com o mesmo rótulo de horário e a mesma ordem de um evento comum (SPEC-17).

**Lista de `/eventos`:**

- Uma série aparece uma vez só. A linha mostra o período da **próxima ocorrência**, contada a partir de hoje (a ocorrência em andamento conta), e embaixo o resumo da regra: "Repete todo dia", "Repete toda semana", "Repete todo mês" ou "Repete todo ano", seguido de ", até 20/12/2026" quando houver fim (com o ano, como no formato de datas da lista).
- Em **Próximos**, a série fica enquanto tiver uma ocorrência que termina hoje ou depois, ordenada pela data da próxima ocorrência. Sem nenhuma ocorrência assim, ela vai para **Passados**, ordenada pela última ocorrência e mostrando o período dela.

**Editar e excluir:** valem para a série inteira. Editar a regra, o horário ou a data de início muda todas as ocorrências; excluir apaga a série. O histórico de envio dos lembretes já disparados continua no log.

**Lembretes:** cada lembrete do evento dispara em cada ocorrência, com o instante calculado sobre a data da ocorrência (`computeDueAt`, SPEC-26). Cada disparo é uma linha própria em `reminder_delivery`. A trava `(reminder_id, scheduled_for)` já separa uma ocorrência da outra.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Verificação                                                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1  | `expandOccurrences(event, from, to)` devolve as ocorrências que ocupam algum dia entre `from` e `to`, cada uma com `occurrenceDate`, `startDate` e `endDate` deslocados e as horas do original. Cobre as quatro repetições; o **Até** inclusivo; a série sem fim; mensal no dia 31 (pula fevereiro, abril, junho, setembro e novembro); anual em 29/02 (só anos bissextos); evento de vários dias que começou antes de `from` e ainda ocupa `from`; e um evento sem repetição, que volta como ocorrência única só se ocupar o intervalo. | unitário (`src/lib/events/recurrence.test.ts`)                                                                                                 |
| CA2  | Com o processo rodando em `TZ=UTC` e em `TZ=America/Sao_Paulo`, a expansão devolve as mesmas datas: nenhuma ocorrência muda de dia por causa do fuso.                                                                                                                                                                                                                                                                                                                                                                                    | unitário (`src/lib/events/recurrence.test.ts`, com o fuso trocado no teste)                                                                    |
| CA3  | A validação recusa, com as mensagens da tabela de erros: **Até** antes do início; **Até** sem repetição; e duração maior ou igual ao intervalo (evento de dia inteiro de 2 dias com "Todo dia"; evento das 22:00 às 23:00 de 7 dias com "Toda semana"). Aceita um evento das 22:00 às 02:00 com "Todo dia". Uma hora malformada não gera também o erro de duração.                                                                                                                                                                       | unitário (`src/lib/events/schema.test.ts`)                                                                                                     |
| CA4  | Criar e editar evento grava e devolve `repeat` e `repeatUntil`; editar para "Não repete" grava os dois como `null`. O banco recusa `repeat_until` sem `repeat` e `repeat_until` antes de `start_date`.                                                                                                                                                                                                                                                                                                                                   | unitário (`src/lib/events/service.db.test.ts`)                                                                                                 |
| CA5  | `listEventsInRange` devolve uma entrada por ocorrência no intervalo, inclusive de séries que começaram antes dele, e nenhuma depois do **Até**. A visão da semana de um evento semanal de dia inteiro, criado 10 semanas antes, mostra a ocorrência só no dia da semana certo.                                                                                                                                                                                                                                                           | unitário (`src/lib/agenda/service.db.test.ts`)                                                                                                 |
| CA6  | Na lista de `/eventos`, a série aparece uma vez, com o período da próxima ocorrência e o resumo da regra. Uma série cujo **Até** já passou vai para **Passados**, com o período da última ocorrência.                                                                                                                                                                                                                                                                                                                                    | unitário (`src/lib/events/service.db.test.ts` para a próxima e a última ocorrência; `src/app/(app)/eventos/event-item.test.tsx` para o resumo) |
| CA7  | O formulário mostra **Repetir** com as cinco opções e o **Até** só com uma repetição escolhida; voltar para "Não repete" limpa o **Até**. Ao editar, os campos vêm preenchidos com a regra salva.                                                                                                                                                                                                                                                                                                                                        | unitário (`src/app/(app)/eventos/event-form.test.tsx`)                                                                                         |
| CA8  | Um evento semanal com lembrete "15 minutos antes", criado 3 semanas antes da ocorrência atual, faz o `runReminderTick` enviar uma vez no horário da ocorrência desta semana, com `scheduled_for` dessa ocorrência. Uma segunda chamada não reenvia, e as ocorrências anteriores à gravação não geram linha. Um evento de dia inteiro que repete todo mês, com "No dia anterior", dispara na véspera da ocorrência.                                                                                                                       | unitário (`src/lib/reminders/scheduler.db.test.ts`)                                                                                            |
| CA9  | `getWeekAgenda` de uma semana com 50 eventos diários sem fim, criados 1 ano antes, termina em menos de 1 s no banco de teste.                                                                                                                                                                                                                                                                                                                                                                                                            | unitário (`src/lib/agenda/service.db.test.ts`)                                                                                                 |
| CA10 | Criar em `/eventos` um evento de dia inteiro com "Toda semana", até a data 14 dias depois do início, mostra a série uma vez em `/eventos`, com o resumo "Repete toda semana, até …". A `/semana` da semana seguinte mostra a ocorrência no dia certo. Na semana depois do **Até**, não há ocorrência.                                                                                                                                                                                                                                    | e2e (`e2e/events.spec.ts`)                                                                                                                     |

## Fora de escopo

- **Editar ou excluir "só este" e "este e os próximos":** são da #50 (item 15).
- **Tarefas recorrentes (F10):** são da #51.
- **Visão mensal (F8):** é da #52, que vai usar o `listEventsInRange` desta issue.
- **Intervalo ("a cada 2 semanas"), vários dias da semana e "depois de N ocorrências":** a F7 não pede (recomendações 1 e 2 da triagem).
- **Ícone ou texto de repetição nas visões do dia e da semana:** a série se identifica pela lista de `/eventos`.
- **Ocorrências na API de leitura (F20):** é do M6, que vai reaproveitar o `expandOccurrences`.

## Desenho técnico

**Arquivos e módulos:**

- `package.json` e `pnpm-lock.yaml`: dependência `rrule` `2.8.1`.
- `src/db/events-schema.ts`: colunas `repeat` e `repeat_until` e os checks da seção Dados.
- `drizzle/0008_event_recurrence.sql` e `drizzle/meta/`: migração gerada pelo `drizzle-kit generate`, com o nome mudado para esse.
- `src/lib/events/recurrence.ts` (novo): `expandOccurrences`, `nextOccurrence`, `lastOccurrence`, `REPEAT_OPTIONS` e a regra de duração contra o intervalo, usada pela validação. É o único lugar que conhece a `rrule`.
- `src/lib/events/types.ts`: `CalendarEvent` ganha `repeat: Repeat | null`, `repeatUntil: string | null` e `occurrenceDate: string` (a data de início da ocorrência; num evento comum, igual a `startDate`).
- `src/lib/events/schema.ts`: campos `repeat` e `repeatUntil` em `eventFields` e um terceiro `superRefine` com as regras do CA3, rodando só com os campos de horário e de repetição válidos (opção `when`, como os outros dois).
- `src/lib/events/service.ts`:
  - `columns` grava as duas colunas e `toEvent` as lê;
  - `listEventsInRange` busca os eventos comuns e as séries do intervalo e expande as séries;
  - `listEvents` calcula a próxima ou a última ocorrência das séries e ordena a lista em TypeScript, depois da consulta.
- `src/lib/events/format.ts`: `formatRepeat(event)`, com o resumo ("Repete toda semana, até 20/12/2026").
- `src/lib/agenda/build.ts`: a key do item de evento passa a ser `event:<id>:<occurrenceDate>:<dia>`, para duas ocorrências da mesma série no mesmo dia (ex.: um evento diário das 22:00 às 02:00) não repetirem a key.
- `src/lib/reminders/scheduler.ts`: `eventCandidates` passa a gerar um candidato por ocorrência na janela de ±8 dias, com `item.date` igual à data da ocorrência. Ele busca as séries que podem ter ocorrência na janela, além dos eventos comuns com `start_date` nela.
- `src/app/(app)/eventos/event-form.tsx`: campos **Repetir** (`<select>` nativo, como o de lista em `src/app/(app)/tarefas/task-form.tsx`) e **Até** (`Input type="date"`).
- `src/app/(app)/eventos/event-item.tsx`: mostra o período da ocorrência (`formatEventRange` com as datas da ocorrência) e a linha do `formatRepeat`.
- `src/app/actions/events.ts`: sem mudança de assinatura; os campos novos passam pelo `createEventInput` e pelo `updateEventInput`.
- `docs/adr/0012-recorrencia-de-eventos.md` (novo).
- Testes: `src/lib/events/recurrence.test.ts` (novo), `src/lib/events/schema.test.ts`, `src/lib/events/service.db.test.ts`, `src/lib/events/format.test.ts`, `src/lib/agenda/build.test.ts`, `src/lib/agenda/service.db.test.ts`, `src/lib/reminders/scheduler.db.test.ts`, `src/app/(app)/eventos/event-form.test.tsx`, `src/app/(app)/eventos/event-item.test.tsx` e `e2e/events.spec.ts`. Conferido na `main`: esses arquivos existem nesses caminhos, menos o `recurrence.test.ts`.
- Fixtures que montam `CalendarEvent` à mão ganham os três campos novos: `src/app/agenda/fixtures.ts` e os testes que importam esse tipo (procurar por `CalendarEvent` e por `reminders: []` em `src/`).

**Dados:** migração na tabela `event`, sem perda de dados (as colunas novas são opcionais e começam nulas):

- `repeat text` (nulo = não repete), com o check `event_repeat_valid`: `repeat in ('daily', 'weekly', 'monthly', 'yearly')`.
- `repeat_until date` (nulo = sem fim), com o check `event_repeat_until_valid`: `repeat_until is null or (repeat is not null and repeat_until >= start_date)`.
- A regra de duração contra o intervalo fica só na validação (CA3), porque depende do intervalo mínimo de cada repetição.
- Nenhum índice novo: as séries de um usuário são poucas, e `event_user_dates_idx` continua servindo aos eventos comuns.

**Interfaces:**

- `type Repeat = "daily" | "weekly" | "monthly" | "yearly"`.
- `expandOccurrences(event: CalendarEvent, from: string, to: string): CalendarEvent[]`: datas `AAAA-MM-DD`. Expande da data `from − duração` até `to` e fica com as ocorrências que se sobrepõem a `[from, to]` pela regra do ADR 0006.
- `nextOccurrence(event, today): CalendarEvent | null` e `lastOccurrence(event): CalendarEvent | null`. A `lastOccurrence` devolve `null` na série sem fim.
- `repeatSpanError({ repeat, allDay, startDate, startTime, endDate, endTime }): string | null`: a regra do CA3. Intervalo mínimo de 1 dia no diário, 7 no semanal, 28 no mensal e 365 no anual. A ocorrência precisa terminar até o início da seguinte: no dia inteiro, `endDate < startDate + intervalo`; com hora, (`endDate`, `endTime`) ≤ (`startDate + intervalo`, `startTime`).
- Server Actions de evento: `repeat?: Repeat | null` e `repeatUntil?: string | null`. Ausentes, valem `null`, porque a edição substitui todos os campos (SPEC-16).

**Consultas:**

- **Agenda:** `listEventsInRange(userId, from, to)` busca os eventos comuns como hoje (`repeat is null`, sobreposição de datas) e as séries com `repeat is not null`, `start_date <= to` e (`repeat_until is null` ou `repeat_until + (end_date - start_date) >= from`). A expansão roda em TypeScript, e o resultado sai na ordem atual (data e hora da ocorrência, depois `created_at`).
- **Agendador:** `eventCandidates` usa a mesma consulta das séries, com a janela de ±8 dias.

**Decisões:**

- **Só as quatro frequências, a cada 1 período, a partir do início** (recomendação da triagem). A semanal repete no dia da semana do início, a mensal no dia do mês e a anual no dia e mês. A F7 lista exatamente essas quatro repetições. Alternativa descartada: intervalo e vários dias da semana, como no Google Agenda.
- **Fim "nunca" ou "até uma data", inclusivo** (recomendação da triagem). A F7 pede "fim opcional", e o ADR 0006 já usa a data de fim inclusiva. Alternativa descartada: "depois de N ocorrências".
- **Dia que não existe no mês ou no ano é pulado** (recomendação da triagem). É o comportamento do RRULE (RFC 5545), que o PRD manda usar. Alternativa descartada: cair no último dia do mês.
- **Os lembretes valem para cada ocorrência, nesta issue** (recomendação da triagem). O ADR 0011 deixa essa regra para a recorrência, e o PRD trata lembrete perdido como risco alto. Alternativa descartada: desabilitar o campo Lembrete nos eventos recorrentes até outra issue.
- **A série aparece uma vez em `/eventos`, com a próxima ocorrência e o resumo da regra** (recomendação da triagem). A lista mostra registros com edição pelo `id`, e uma série sem fim teria ocorrências infinitas. Alternativa descartada: uma linha por ocorrência.
- **Editar e excluir valem para a série inteira** (recomendação da triagem). "Só este" e "este e os próximos" são da #50, pelo fatiamento do PRD. Alternativa descartada: nenhuma; é o limite do item 14.
- **Cada ocorrência mantém a duração do original e ocupa os dias pela sobreposição** (recomendação da triagem). O ADR 0006 (Consequências) já prevê isso. Alternativa descartada: nenhuma.
- **Regra guardada em duas colunas (`repeat`, `repeat_until`), e não como texto RRULE.** O SQL filtra as séries pelo fim sem interpretar texto, e os checks do banco garantem a regra. A #50 pode acrescentar as exceções numa tabela própria. Alternativa descartada: coluna `rrule text` com a regra RFC 5545, que exigiria interpretar o texto em toda consulta e validar a string inteira.
- **Expansão com a biblioteca `rrule`, só em datas e em horário "flutuante".** O PRD manda usar uma biblioteca RRULE, e a #50 vai precisar do `RRuleSet` para as exceções. O `DTSTART` é `Date.UTC(ano, mês, dia)` da data de início, sem hora; o `UNTIL` é o **Até** do mesmo jeito; as datas devolvidas são lidas com `getUTC*`. Assim a hora e o fuso do processo nunca entram na conta, e as horas do evento vêm do original. Alternativa descartada: expansão feita à mão, que resolveria as quatro frequências de hoje, mas teria de ser trocada na #50.
- **Expansão em TypeScript, não no SQL.** É o mesmo motivo da SPEC-26: um cálculo só, testado pelo CA1 e usado pela agenda, pela lista e pelo agendador. Alternativa descartada: `generate_series` no Postgres, que duplicaria a regra.
- **`occurrenceDate` no `CalendarEvent`, em vez de um tipo `Occurrence` à parte.** As telas e o `buildDays` já recebem `CalendarEvent`, e uma ocorrência é um evento com as datas deslocadas. Alternativa descartada: um tipo novo, que obrigaria a mudar todas as telas da agenda.

**Fontes da documentação:**

- rrule 2.8.1 (versão atual no npm, a instalar) — Context7 `/jkbrzt/rrule`: "Important: Use UTC dates" (horário flutuante, datas devolvidas lidas com `getUTC*`) e `RRule.prototype.between(after, before, inc)`. Versão não confirmada na doc do Context7, que não separa por versão.
- drizzle-orm ^0.45.4 e zod ^4.6.7 — sem decisão nova; seguem os padrões das SPEC-16 e SPEC-26 (`superRefine` com `when`).

**ADR:** `docs/adr/0012-recorrencia-de-eventos.md` (proposto): regra em duas colunas, expansão em TypeScript com `rrule` em horário flutuante e a ocorrência como `CalendarEvent` com `occurrenceDate`. Ele vale também para a #50, a #51, a #52 e a F20.

## Testes

- `make test`:
  - `recurrence.test.ts`: os casos do CA1 e do CA2. O CA2 troca o `process.env.TZ` e reimporta o módulo, ou roda os mesmos casos em dois arquivos com fusos diferentes.
  - `schema.test.ts`: o CA3, incluindo o caso da hora malformada.
  - `service.db.test.ts` (eventos): o CA4 e a parte de serviço do CA6.
  - `agenda/service.db.test.ts`: o CA5 e o CA9 (tempo medido com `performance.now()`).
  - `scheduler.db.test.ts`: o CA8, com `now` e `send` injetados, como na SPEC-26.
  - `build.test.ts`: a key nova com duas ocorrências no mesmo dia.
  - `event-form.test.tsx` e `event-item.test.tsx`: o CA7 e o resumo do CA6, no componente, com os dados prontos.
- `make e2e`: o CA10 em `e2e/events.spec.ts`, com datas calculadas a partir de hoje. Os localizadores usam `exact: true` em nomes curtos ("Repetir", "Até"), porque o Playwright casa nomes por substring.
- `make lint`.

## Riscos e dúvidas

- **Fuso:** se a `rrule` receber um `Date` com hora local em vez de `Date.UTC`, as ocorrências mudam de dia no servidor em UTC. O CA2 roda os dois fusos para pegar isso.
- **Séries antigas no agendador:** a janela de ±8 dias continua limitando as ocorrências, mas a consulta das séries não filtra por `start_date >= from`. Uma série de anos atrás entra como candidata em todo tick e é expandida só na janela. O custo é aceitável com um usuário, e o CA9 mede a agenda.
- **Edição da série e lembretes:** editar uma série renova o `updated_at` do evento, e o agendador ignora disparos anteriores a essa gravação (SPEC-26). Uma ocorrência já vencida e não enviada há menos de 1 hora não sai depois de uma edição. É o mesmo comportamento de um evento comum.
- **Fixtures:** o `CalendarEvent` ganha campos obrigatórios. Os testes e fixtures que o montam à mão quebram no `tsc` até serem atualizados; a lista de arquivos aponta onde procurar.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
