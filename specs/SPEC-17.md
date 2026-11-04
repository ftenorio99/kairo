# SPEC-17: Visão do dia e da semana com eventos e tarefas juntos

**Issue:** #17 · **PRD:** F4 (base para F8 e para a recorrência dos itens 14 a 16) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-04

## Contexto

A F4 do PRD pede "eventos e tarefas juntos, em ordem de horário; tarefas sem hora aparecem no topo do dia". O PRD também põe a visão do dia como tela inicial (mitigação do risco de abandono), e o `docs/mapeamento-layout-prd.md` acrescenta à F4 o progresso do dia ("6 de 9"), sem análises de ritmo. As tarefas (#10, #11 e #12) e os eventos (#16, ADR 0006) já existem, cada um com a sua tela. Na triagem, o usuário decidiu duas coisas:

- a semana vai de segunda a domingo;
- as tarefas atrasadas aparecem numa seção "Atrasadas" no topo de hoje, só na visão do dia.

## Objetivo

A página inicial `/` mostra o dia (hoje, por padrão), com os eventos e as tarefas daquele dia juntos, em ordem de horário e com o progresso do dia. `/semana` mostra os 7 dias da semana, de segunda a domingo, com a mesma regra, e as duas visões navegam entre dias e semanas.

## Comportamento esperado

**Que itens entram num dia `D`:**

| Item                                       | Entra em `D` quando                                                                                                               |
| ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| Evento (não excluído)                      | `start_date <= D` e `end_date >= D`, a regra de sobreposição do ADR 0006. Um evento de vários dias aparece em cada dia que ocupa. |
| Tarefa (não excluída, aberta ou concluída) | `due_date = D`. Tarefa sem data não entra em nenhum dia.                                                                          |

**Ordem dentro do dia**, do topo para baixo:

1. Eventos sem hora em `D`: os de dia inteiro e os dias do meio de um evento com hora de vários dias.
2. Tarefas sem hora.
3. Itens com hora, por horário crescente. Num evento com hora que começou antes de `D`, o horário de `D` conta como `00:00`. No mesmo horário, os eventos vêm antes das tarefas.
4. Os empates restantes se resolvem pela data de criação.

**Rótulo de horário de cada item:**

| Item                                             | Rótulo               |
| ------------------------------------------------ | -------------------- |
| Tarefa com hora                                  | `09:30`              |
| Tarefa sem hora                                  | nenhum               |
| Evento de dia inteiro                            | `Dia inteiro`        |
| Evento com hora no mesmo dia                     | `09:00–10:00`        |
| Evento com hora de vários dias, no dia do início | `a partir das 22:00` |
| Evento com hora de vários dias, num dia do meio  | `o dia todo`         |
| Evento com hora de vários dias, no último dia    | `até as 02:00`       |

**Visão do dia (`/` e `/?dia=AAAA-MM-DD`):**

| Situação                                              | Resultado                                                                                                                                                                                                                                                                                |
| ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuário logado abre `/`                               | O cabeçalho continua com "kairo" (h1) e os links "Tarefas" e "Eventos", mais "Sair". Embaixo, o título do dia (h2): "Hoje · ter., 10 de nov.", ou só a data num dia que não é hoje. Depois vêm a navegação, o progresso e a lista do dia. Enquanto carrega, aparece "Carregando o dia…". |
| `?dia=` com uma data válida                           | Mostra aquele dia. Sem o parâmetro, ou com um valor que não é uma data válida `AAAA-MM-DD`, mostra hoje.                                                                                                                                                                                 |
| Navegação                                             | Os links "Dia anterior", "Hoje" e "Próximo dia" levam a `/?dia=<data>`, e "Hoje" leva a `/`. Também há o link "Ver semana", para `/semana?dia=<mesma data>`.                                                                                                                             |
| Progresso                                             | "N de M tarefas concluídas", contando só as tarefas com vencimento no dia, sem as atrasadas. Num dia sem tarefas, o progresso não aparece.                                                                                                                                               |
| Dia sem itens                                         | "Nada para este dia."                                                                                                                                                                                                                                                                    |
| Hoje com tarefas abertas de dias anteriores           | Uma seção "Atrasadas (N)" aparece acima da lista do dia, com essas tarefas por vencimento crescente (sem hora antes de com hora, depois por criação) e a data de vencimento formatada como nas tarefas. Num dia que não é hoje, a seção não aparece.                                     |
| Marca a caixa de uma tarefa (no dia ou nas atrasadas) | Chama `completeTask`. Desmarcar chama `reopenTask`, as actions da #10. A tela é atualizada pelo `refresh()`: a tarefa concluída fica no dia, tachada, e sai das atrasadas.                                                                                                               |
| Item de evento                                        | Mostra o rótulo de horário, o título e o local (se houver). Não tem caixa.                                                                                                                                                                                                               |
| Item de tarefa                                        | Mostra a caixa, o rótulo de horário (se houver) e o título, tachado se concluída. O nome da lista não aparece aqui, para não precisar de uma consulta a mais.                                                                                                                            |

**Visão da semana (`/semana` e `/semana?dia=AAAA-MM-DD`):**

| Situação                      | Resultado                                                                                                                                                                                                                                                                   |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuário logado abre `/semana` | Mostra a semana de hoje, de segunda a domingo, com o título "10 a 16 de nov.". Se a semana atravessar meses ou anos, o título mostra os dois ("27 de out. a 2 de nov."), e o ano aparece quando difere do ano de hoje.                                                      |
| `?dia=` com uma data válida   | Mostra a semana que contém aquela data. Um valor inválido vale como hoje.                                                                                                                                                                                                   |
| Cada dia                      | Uma seção com o cabeçalho do dia ("seg., 10 de nov.", marcado como "Hoje" quando for o caso), que leva a `/?dia=<data>`. Embaixo, os itens na mesma ordem e com os mesmos rótulos da visão do dia, e o progresso do dia quando há tarefas. Um dia sem itens mostra "Nada.". |
| Navegação                     | Os links "Semana anterior", "Esta semana" e "Próxima semana" levam a `/semana?dia=<segunda>`, e "Esta semana" leva a `/semana`. Também há o link "Ver dia", para `/?dia=<hoje, se estiver nesta semana, ou a segunda>`.                                                     |
| Atrasadas                     | Não aparecem na semana. Cada tarefa fica no dia do seu vencimento.                                                                                                                                                                                                          |
| Caixa de uma tarefa           | Funciona como na visão do dia.                                                                                                                                                                                                                                              |

**Nas duas visões:**

| Situação                                      | Resultado                                                 |
| --------------------------------------------- | --------------------------------------------------------- |
| Sem sessão                                    | `/` e `/semana` redirecionam para `/login` (proxy da #8). |
| Uma action lança, ou devolve um erro na caixa | O erro aparece no item como alerta, como em `/tarefas`.   |
| Tela de 360 px                                | Nada passa da largura da tela, nas duas visões.           |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Verificação                                            |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| CA1  | `listEventsInRange(userId, from, to)` devolve os eventos não excluídos do usuário que ocupam algum dia entre `from` e `to`, inclusive: um que começou antes de `from` e termina dentro do intervalo, um que começa dentro e termina depois de `to`, e um que cobre o intervalo inteiro. Ficam de fora os que terminam antes de `from` e os que começam depois de `to`.                                                                                   | teste de banco                                         |
| CA2  | `listTasksInRange(userId, from, to)` devolve as tarefas não excluídas do usuário, abertas e concluídas, com `due_date` entre `from` e `to`. `listOverdueTasks(userId, today)` devolve as abertas com `due_date < today`, na ordem do CA6. Nenhuma das duas devolve tarefas sem data, excluídas ou de outro usuário.                                                                                                                                      | teste de banco                                         |
| CA3  | Uma migração nova cria os índices `task_user_due_date_idx` em `task (user_id, due_date)` e `event_user_dates_idx` em `event (user_id, start_date, end_date)`. `make db-migrate` aplica a migração.                                                                                                                                                                                                                                                       | teste de banco (contagem de migrações) + manual (`\d`) |
| CA4  | `buildDays(from, to, events, tasks)` devolve um `AgendaDay` por data, de `from` a `to`, com cada evento repetido nos dias que ele ocupa, cada tarefa no seu dia, os itens na ordem da seção "Ordem dentro do dia" e o progresso `{ completed, total }` das tarefas daquele dia.                                                                                                                                                                          | unitário                                               |
| CA5  | O rótulo de horário de cada item segue a tabela "Rótulo de horário", inclusive os três casos de um evento com hora de vários dias (início, meio e último dia).                                                                                                                                                                                                                                                                                           | unitário                                               |
| CA6  | As atrasadas vêm por `due_date` crescente, as sem hora antes das com hora, depois `due_time` e depois `created_at`. Elas só fazem parte do resultado da visão do dia quando a data pedida é hoje.                                                                                                                                                                                                                                                        | teste de banco + unitário (action)                     |
| CA7  | `weekStart(date)` devolve a segunda-feira da semana da data, inclusive para um domingo, e `addDays` atravessa meses e anos sem mudar de dia pelo fuso. `parseDay(value, today)` devolve a data quando ela é uma `AAAA-MM-DD` válida, e `today` em qualquer outro caso (ausente, `2026-02-30`, texto, lista).                                                                                                                                             | unitário                                               |
| CA8  | As actions `getDayAgenda({ date? })` e `getWeekAgenda({ date? })` chamam `requireSession()` antes do banco (sem sessão, lançam sem chamar o serviço), calculam `today` uma vez em America/Sao_Paulo e o devolvem junto com os dados, e só enxergam itens do usuário da sessão. Leitura não chama `refresh()`.                                                                                                                                            | unitário (sessão e serviço mockados) + teste de banco  |
| CA9  | `/` mostra o h1 "kairo", os links "Tarefas" e "Eventos", o título do dia, a navegação (dia anterior, hoje, próximo dia e "Ver semana"), o progresso quando há tarefas, a seção "Atrasadas (N)" só em hoje e "Nada para este dia." num dia vazio. `?dia=` inválido mostra hoje.                                                                                                                                                                           | unitário (componentes do dia) + e2e                    |
| CA10 | `/semana` mostra os 7 dias de segunda a domingo, com os cabeçalhos levando a `/?dia=`, "Hoje" marcado no dia certo, o título da semana nos formatos da tabela, a navegação entre semanas e "Ver dia". As atrasadas não aparecem.                                                                                                                                                                                                                         | unitário (componentes da semana) + e2e                 |
| CA11 | Nas duas visões, a caixa de uma tarefa chama `completeTask` ou `reopenTask` e tem o rótulo acessível "Concluir <título>" ou "Reabrir <título>". Os erros aparecem como alerta no item.                                                                                                                                                                                                                                                                   | unitário + e2e                                         |
| CA12 | Ponta a ponta: uma tarefa com hora, uma sem hora, um evento com hora e um de dia inteiro criados para o mesmo dia aparecem em `/?dia=` na ordem da spec. Concluir a tarefa muda o progresso. Uma tarefa aberta de ontem aparece em "Atrasadas" em `/` e não aparece em `/?dia=<amanhã>`. Um evento de 3 dias aparece em cada um dos 3 dias de `/semana`. Em 360 px, as duas visões não têm rolagem horizontal. Sem sessão, `/semana` leva para `/login`. | e2e (`e2e/agenda.spec.ts`)                             |
| CA13 | Com um ano de dados no banco de teste (3.650 tarefas e 1.000 eventos de um usuário), `getWeekAgenda` e `getDayAgenda` respondem, cada uma, em menos de 1 s no serviço.                                                                                                                                                                                                                                                                                   | teste de banco                                         |
| CA14 | `make lint`, `make test`, `make e2e` e os checks do CI ficam verdes.                                                                                                                                                                                                                                                                                                                                                                                     | manual (checks do PR)                                  |

## Fora de escopo

- **Visão mensal:** F8, item 17. Aqui só se deixa a consulta por intervalo pronta para ela.
- **Recorrência:** itens 14 a 16. As ocorrências vão entrar pela mesma consulta por intervalo, em outra issue.
- **Criar, editar ou excluir na agenda:** a criação continua em `/tarefas` e `/eventos`, e a captura rápida é a F13 (item 20). Na agenda, a única ação é concluir e reabrir tarefas.
- **Arrastar uma tarefa para um horário:** F17.
- **Grade de horários (linha do tempo por hora) e grade de 7 colunas no computador:** as duas visões são listas por dia.
- **Destaque de cor para "hoje" e "atrasada"** (chips do `docs/design.md`): fica para quando o design system for aplicado às telas.
- **Navegação lateral e barra inferior:** são do layout do M4 (#24).
- **Busca, lembretes e modo escuro.**

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/agenda/dates.ts`: funções puras sobre datas `"AAAA-MM-DD"`, todas em UTC para não mudarem de dia pelo fuso, como o `formatDue`:
  - `addDays(date, n)`;
  - `weekStart(date)`: segunda-feira da semana;
  - `daysBetween(from, to)`: lista de datas, inclusive;
  - `parseDay(value, today)`: aceita só uma `AAAA-MM-DD` que exista no calendário.
- `src/lib/agenda/build.ts`: funções puras.
  - `buildDays(from, to, events, tasks)`: monta os `AgendaDay`.
  - `timeLabel(item, day)` e a chave de ordenação.
- `src/lib/agenda/format.ts`:
  - `formatDayTitle(date, today)`: "Hoje · ter., 10 de nov." ou "ter., 10 de nov.";
  - `formatWeekTitle(start, today)`: "10 a 16 de nov.", "27 de out. a 2 de nov.", com o ano só quando difere do de hoje.

  Os dois reaproveitam o formato de data de `src/lib/tasks/format.ts`.

- `src/lib/agenda/types.ts`: `AgendaItem`, `AgendaDay`, `DayAgenda` e `WeekAgenda` (veja Interfaces).
- `src/lib/agenda/service.ts`:
  - `getDayAgenda(userId, { date, today })`: chama `listEventsInRange` e `listTasksInRange` com `from = to = date` e, se `date === today`, também `listOverdueTasks`. Depois monta o resultado com `buildDays`.
  - `getWeekAgenda(userId, { date, today })`: calcula a semana com `weekStart(date)` e `addDays(start, 6)`, depois faz as mesmas duas consultas.
- `src/lib/events/service.ts`: ganha `listEventsInRange(userId, from, to)`, com `start_date <= to and end_date >= from`, filtrada por `user_id` e `deleted_at is null` e ordenada por `start_date`, `start_time` (nulos primeiro) e `created_at`.
- `src/lib/tasks/service.ts`: ganha duas funções, ambas filtradas por `user_id` e `deleted_at is null`:
  - `listTasksInRange(userId, from, to)`: `due_date between from and to`;
  - `listOverdueTasks(userId, today)`: `completed_at is null and due_date < today`, na ordem do CA6.
- `src/db/tasks-schema.ts` e `src/db/events-schema.ts`: os índices do CA3. A migração `drizzle/0005_agenda_indexes.sql` é gerada com `pnpm db:generate --name agenda_indexes`.
- `src/app/actions/agenda.ts`: arquivo com `"use server"`. Tem `getDayAgenda({ date?: string })` e `getWeekAgenda({ date?: string })`.
  1. Chama `requireSession()`.
  2. Calcula `today` com `todayInSaoPaulo()`.
  3. Faz `parseDay(date, today)`.
  4. Chama o serviço.
  5. Devolve `ActionResult<DayAgenda | WeekAgenda>`.

  Sem schema zod: a única entrada é a data, e `parseDay` já a valida.

- `src/app/page.tsx`: passa a ser a visão do dia. Mantém o cabeçalho atual (h1 "kairo", "Tarefas", "Eventos" e "Sair") e acrescenta um `<Suspense fallback="Carregando o dia…">` com o componente assíncrono que lê `searchParams.dia` e chama `getDayAgenda`.
- `src/app/semana/page.tsx`: visão da semana, com o mesmo cabeçalho e um `<Suspense fallback="Carregando a semana…">`. O `metadata` tem o título "Semana · kairo".
- `src/app/agenda/` (componentes compartilhados, sem rota própria):
  - `day-view.tsx`: título, navegação, progresso, atrasadas e lista;
  - `week-view.tsx`: título, navegação e os 7 dias;
  - `agenda-list.tsx`: a lista de um dia;
  - `agenda-item.tsx`: um item. É Client Component só por causa da caixa da tarefa, que usa a `Checkbox` e chama `completeTask` e `reopenTask` dentro de `useTransition`, com o alerta de erro, como o `TaskItem`.

  As constantes de rota ficam num módulo sem `"use client"` (lição da #16).

- `src/app/page.test.tsx`: passa a mockar a action da agenda e a conferir o cabeçalho e o conteúdo do dia.
- `src/db/migrations.db.test.ts`: passa a esperar 6 migrações.
- `e2e/agenda.spec.ts`: os testes do CA12. Os dados são criados pelas telas `/tarefas` e `/eventos`, com os helpers de `e2e/helpers.ts`, e os títulos levam o sufixo de `uniqueTitle`. Há também um ajuste em `e2e/login.spec.ts`, se a página inicial mudar o que ele confere.

**Dados:** só a migração dos índices. Nenhuma coluna nova.

| Índice                   | Tabela e colunas                        | Para                                  |
| ------------------------ | --------------------------------------- | ------------------------------------- |
| `task_user_due_date_idx` | `task (user_id, due_date)`              | tarefas por intervalo e atrasadas     |
| `event_user_dates_idx`   | `event (user_id, start_date, end_date)` | eventos por sobreposição de intervalo |

**Interfaces:**

- `AgendaItem`:
  - `{ kind: "event"; key: string; event: CalendarEvent; timeLabel: string }`;
  - ou `{ kind: "task"; key: string; task: Task; timeLabel: string | null }`.

  A `key` é `"<kind>:<id>:<data>"`, única por dia.

- `AgendaDay`: `{ date: string; items: AgendaItem[]; progress: { completed: number; total: number } }`.
- `DayAgenda`: `{ today: string; day: AgendaDay; overdue: Task[] }`. `overdue` vem vazio quando o dia não é hoje.
- `WeekAgenda`: `{ today: string; start: string; days: AgendaDay[] }`, com 7 dias.
- Actions (`src/app/actions/agenda.ts`):
  - `getDayAgenda({ date?: string })` → `ActionResult<DayAgenda>`;
  - `getWeekAgenda({ date?: string })` → `ActionResult<WeekAgenda>`.
- Serviço:
  - `listEventsInRange(userId, from, to)` → `CalendarEvent[]`;
  - `listTasksInRange(userId, from, to)` → `Task[]`;
  - `listOverdueTasks(userId, today)` → `Task[]`.
- Rotas: `GET /`, `GET /?dia=AAAA-MM-DD`, `GET /semana` e `GET /semana?dia=AAAA-MM-DD`, todas protegidas pelo proxy (#8).

**Decisões:**

- **A visão do dia fica na própria `/`:** o PRD quer a visão do dia como tela inicial, e a SPEC-11 e a SPEC-16 já deixaram `/tarefas` e `/eventos` livres para isso. Alternativa descartada: `/hoje` com um redirecionamento de `/`, que é um salto a mais a cada abertura do app.
- **O dia e a semana escolhidos ficam em `?dia=AAAA-MM-DD`:** o endereço pode ser compartilhado e recarregado, e um só parâmetro serve às duas visões (a semana usa a semana da data). Alternativas descartadas: segmentos como `/dia/2026-11-10`, uma rota a mais para cada visão, e estado só no cliente, que se perde no recarregar.
- **Data inválida vale como hoje, sem mensagem de erro:** é um endereço digitado ou antigo, e mostrar hoje é o que o usuário quer nesse caso. Alternativa descartada: uma página de erro.
- **Duas consultas por intervalo e a montagem dos dias em função pura:** `buildDays` fica testável sem banco, e a recorrência só vai precisar expandir as ocorrências antes dela. Alternativa descartada: uma consulta SQL com `union` e `generate_series`, mais difícil de testar e de estender com as ocorrências.
- **Os índices compostos com `user_id` na frente:** toda consulta filtra pelo usuário e depois pelas datas. É o caminho para o "menos de 1 segundo com um ano de dados" do PRD. Alternativa descartada: não criar índices, porque com um usuário o volume é baixo, mas o PRD pede a meta com um ano de dados.
- **Lista vertical por dia, também no computador:** a mesma marcação serve ao celular e ao computador, e um evento de vários dias aparece como item em cada dia, sem barras que atravessam colunas. Alternativa descartada: grade de 7 colunas, que no celular precisaria de outra marcação e complica os eventos de vários dias.
- **Ordem com eventos sem hora, depois tarefas sem hora, depois itens com hora:** é o "tarefas sem hora no topo" da F4, e um evento de dia inteiro é contexto do dia inteiro (viagem, feriado). Alternativa descartada: tarefas sem hora antes dos eventos de dia inteiro, que esconderia a viagem embaixo das tarefas.
- **Rótulos "a partir das", "o dia todo" e "até as" nos eventos com hora de vários dias:** dizem em cada dia o que vale para ele, sem repetir o período inteiro. Alternativa descartada: repetir o `formatEventRange` completo em todos os dias, longo demais para uma linha no celular.
- **`today` calculado uma vez na action e devolvido junto:** evita que o filtro e o título usem dias diferentes perto da meia-noite (sugestão da revisão da #16). Alternativa descartada: cada componente calcular o seu.
- **Concluir e reabrir na agenda, sem criar nem editar:** é a ação do dia a dia, e as actions já existem (#10). Criar e editar repetiriam os formulários de `/tarefas` e `/eventos`, e a criação rápida é a F13. Alternativa descartada: reaproveitar os formulários na agenda, o que estoura o tamanho G.
- **Leitura por actions chamadas no Server Component, dentro de `<Suspense>`:** é o padrão de `/tarefas` e `/eventos` com `cacheComponents: true`. Alternativa descartada: chamar o serviço direto na página.
- **Sem ADR novo:** as regras de datas e de sobreposição já estão nos ADRs 0004 e 0006, e as decisões de tela desta spec valem só para a agenda.

**Fontes da documentação:**

- next 16.4.3, doc local:
  - `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`: sessão e `searchParams` dentro de `<Suspense>` com `cacheComponents: true`;
  - `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`: `refresh()` depois das mutações, usado pelas actions de tarefas que a caixa chama.
- drizzle-orm 0.45.4 e drizzle-kit 0.31.11: `index().on(a, b, c)` composto, `lte`, `gte` e `between` de `drizzle-orm`. Os índices de uma coluna e os operadores de comparação já são usados em `src/db/*-schema.ts` e nos serviços. Não foi verificado se o índice composto tem algum formato próprio na geração da migração; a implementação confere no SQL gerado.
- `Intl.DateTimeFormat` com `timeZone: "UTC"`: o mesmo uso de `src/lib/tasks/format.ts`.
- Nenhuma biblioteca nova.

**ADR:** nenhum. Esta spec segue os ADRs 0004 (padrão de dados e "hoje" em America/Sao_Paulo), 0005 (e2e) e 0006 (sobreposição de dias dos eventos).

## Testes

- **`src/lib/agenda/dates.test.ts`** (unit), para o CA7:
  - `weekStart` numa segunda, numa quarta e num domingo;
  - `addDays` atravessando 31/12 e 28/02;
  - `daysBetween` com 7 dias;
  - `parseDay` com uma data válida, ausente, `2026-02-30`, `amanhã` e uma lista.
- **`src/lib/agenda/build.test.ts`** (unit), para os CAs 4 e 5:
  - a ordem com os quatro tipos de item no mesmo dia;
  - um evento e uma tarefa no mesmo horário;
  - um evento com hora de 3 dias, com os rótulos de início, meio e fim e a ordem do meio;
  - um evento de dia inteiro de vários dias;
  - o progresso com tarefas abertas e concluídas;
  - um dia vazio;
  - um intervalo de 7 dias.
- **`src/lib/agenda/format.test.ts`** (unit): os títulos de dia e de semana, inclusive a semana que atravessa o mês e o ano.
- **`src/lib/events/service.db.test.ts`** e **`src/lib/tasks/service.db.test.ts`** (db): `listEventsInRange`, `listTasksInRange` e `listOverdueTasks` com os casos dos CAs 1, 2 e 6, mais o isolamento por usuário e os excluídos.
- **`src/lib/agenda/service.db.test.ts`** (db):
  - o dia de hoje com atrasadas e um dia que não é hoje sem elas (CA6);
  - a semana com um evento de 3 dias;
  - a carga de um ano de dados, inserida em lote direto no banco, medindo `getWeekAgenda` e `getDayAgenda` com `performance.now()` (CA13).
- **`src/app/actions/agenda.test.ts`** (unit), com a sessão, o serviço e o `todayInSaoPaulo` mockados:
  - sem sessão, lança e não chama o serviço;
  - passa `session.user.id`, a data validada e `today` ao serviço;
  - uma data inválida vira `today`;
  - não chama `refresh` (CA8).
- **`src/app/agenda/*.test.tsx`** (unit, jsdom):
  - `DayView`: título, navegação com os `href` certos, progresso, "Atrasadas (N)", dia vazio (CA9);
  - `WeekView`: 7 dias, cabeçalhos com link, "Hoje", título e navegação (CA10);
  - `AgendaItem`: rótulos, caixa com rótulo acessível chamando as actions mockadas, alerta de erro (CA11).
- **`src/app/page.test.tsx`:** cabeçalho com "kairo", "Tarefas" e "Eventos", com a action da agenda mockada.
- **`src/db/migrations.db.test.ts`:** espera 6 migrações (CA3).
- **`e2e/agenda.spec.ts`** (Playwright, ADR 0005), para o CA12:
  - os itens de um dia em `/?dia=2099-05-12`, com datas em 2099 para não cruzar com outros testes;
  - concluir uma tarefa e ver o progresso mudar;
  - uma tarefa de ontem nas atrasadas de `/` e ausente em `/?dia=<amanhã>`;
  - um evento de 3 dias em `/semana?dia=2099-05-13`;
  - 360 px sem rolagem horizontal nas duas visões;
  - `/semana` sem sessão.
- **Manual, registrado no PR:**
  - `make db-migrate` aplica a `0005`, e `\d task` e `\d event` mostram os índices (CA3);
  - checks do PR (CA14).
- **Comandos:** `make lint`, `make test` e `make e2e`.

## Riscos e dúvidas

- **Tamanho:** a issue tem duas visões e fica no limite do G. Se a semana passar do previsto, pare e proponha separar a `/semana` numa issue própria, em vez de aumentar o escopo.
- **Atrasadas no e2e:** os testes dividem o banco (ADR 0005), então as atrasadas de outros testes também aparecem em `/`. O teste procura só a tarefa que ele criou, pelo título único, sem contar o total.
- **"Ontem" no e2e:** o teste das atrasadas cria a tarefa com a data de ontem calculada por `addDays(todayInSaoPaulo(), -1)`. Se o teste rodar na virada da meia-noite, ele pode falhar uma vez. É aceitável, e fica registrado no PR se acontecer.
- **Teste de desempenho no CI:** a meta de 1 s é a do PRD, e com índice a consulta deve levar dezenas de milissegundos. Se o CI for lento a ponto de ficar perto do limite, registre o tempo medido no PR em vez de aumentar o limite.
- **`login.spec.ts`:** ele confere o h1 "kairo" na página inicial. O cabeçalho mantém esse h1, então o teste deve continuar passando. Se mudar, ajuste o teste e registre no PR.
- **Hidratação:** os rótulos e os títulos são formatados no servidor, nos componentes de visão. O `AgendaItem` recebe o texto pronto, e só a caixa roda no cliente.

## Histórico

- 2026-11-04: criação, com as decisões da triagem (semana de segunda a domingo, atrasadas só em hoje).
- 2026-11-04: aprovada.
