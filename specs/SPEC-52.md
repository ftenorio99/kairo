# SPEC-52: Visão mensal

**Issue:** #52 · **PRD:** F8 (item 17 do fatiamento, M5) · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

A F8 do PRD pede o "calendário do mês com eventos e tarefas com data", e o `docs/mapeamento-layout-prd.md` lista a "visão mensal completa" entre as telas que faltam no layout. As visões do dia e da semana (SPEC-17) já definem que itens entram num dia e em que ordem. A recorrência da #49 (SPEC-49, ADR 0012) faz o `listEventsInRange` devolver as ocorrências dos eventos recorrentes. Esta spec segue a SPEC-49 como está publicada, e a implementação só começa depois do merge da #49; se a SPEC-49 mudar no portão de aprovação, esta spec é ajustada.

## Objetivo

`/mes` mostra o calendário do mês, em semanas de segunda a domingo, com os eventos e as tarefas com data de cada dia, navegável mês a mês e ligado às visões do dia e da semana.

## Comportamento esperado

**Endereço:** `/mes` mostra o mês de hoje, e `/mes?dia=AAAA-MM-DD` mostra o mês que contém a data. Um valor inválido vale como hoje, como no `parseDay` da SPEC-17.

**Grade:**

- A grade tem as semanas completas, de segunda a domingo, que contêm algum dia do mês: de 4 a 6 linhas.
- O cabeçalho das colunas traz as abreviações "seg.", "ter.", "qua.", "qui.", "sex.", "sáb." e "dom.".
- Os dias dos meses vizinhos aparecem esmaecidos, com os itens deles.
- O dia de hoje tem destaque visual (fundo e número em negrito) e o texto "Hoje" para leitores de tela.
- O título (h2) é o mês e o ano: "novembro de 2026".

**O que entra em cada dia:** a regra da SPEC-17, com a mesma ordem. São os eventos que ocupam o dia (inclusive as ocorrências dos recorrentes, pela SPEC-49) e as tarefas com vencimento no dia, abertas e concluídas. As atrasadas não entram, como na semana.

**Célula:**

| Largura da tela | O que a célula mostra                                                                                                                                                                                |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 768 px ou mais  | O número do dia e até 3 itens, cada um numa linha cortada com reticências: o rótulo de horário, quando houver, e o título. Concluídas aparecem tachadas. Com mais de 3 itens, a última linha é "+N". |
| Menos de 768 px | O número do dia e, se houver itens, a quantidade (ex.: "3").                                                                                                                                         |
| Dia sem itens   | Só o número do dia.                                                                                                                                                                                  |

- A célula inteira é um link para `/?dia=<data>`. O nome acessível dela é a data por extenso e a quantidade de itens (ex.: "sex., 13 de nov., 3 itens"; "1 item"; sem itens, só a data).
- A grade não tem caixa para concluir tarefa: isso continua na visão do dia.

**Navegação:**

- O `nav` "Navegar entre meses" tem os links "Mês anterior", "Este mês", "Próximo mês" e "Ver semana".
- "Mês anterior" e "Próximo mês" levam ao dia 1 do mês vizinho, e "Este mês" leva a `/mes`.
- "Ver semana" leva à semana de hoje, quando hoje está no mês, ou à semana do dia 1.
- A visão da semana ganha o link "Ver mês", que leva ao mês do dia em foco dela (o mesmo do "Ver dia").

**Estados:**

- Enquanto carrega, aparece "Carregando o mês…".
- Se a leitura falhar, aparece "Não foi possível carregar o mês." (`role="alert"`), como na semana.
- Sem sessão, `/mes` leva para o login.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                                                                                                                   | Verificação                                           |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------- |
| CA1 | `monthGrid(date)` devolve o dia 1 do mês, o primeiro dia (segunda) e o último dia (domingo) da grade. Casos: novembro de 2026 (começa num domingo: grade de 26/10 a 6/12, 6 semanas); fevereiro de 2027 (começa numa segunda e tem 28 dias: 4 semanas exatas); dezembro de 2026 (a grade passa para janeiro de 2027). `addMonths` leva de 31/01 para fevereiro sem pular o mês.            | unitário (`src/lib/agenda/dates.test.ts`)             |
| CA2 | `formatMonthTitle` devolve "novembro de 2026"; o rótulo acessível da célula segue os exemplos da seção Célula (zero, um e vários itens).                                                                                                                                                                                                                                                   | unitário (`src/lib/agenda/format.test.ts`)            |
| CA3 | `getMonthAgenda` devolve os dias da grade, cada um com os itens na ordem da SPEC-17: um evento de vários dias que atravessa a virada do mês aparece em cada dia; tarefas abertas e concluídas entram no dia do vencimento; tarefas atrasadas e sem data não entram. Uma série semanal da SPEC-49 aparece em cada semana da grade.                                                          | unitário (`src/lib/agenda/service.db.test.ts`)        |
| CA4 | `getMonthAgenda` de um mês com um ano de dados (365 eventos e 365 tarefas, um por dia, mais 20 séries diárias sem fim) termina em menos de 1 s no banco de teste.                                                                                                                                                                                                                          | unitário (`src/lib/agenda/service.db.test.ts`)        |
| CA5 | O componente `MonthView`, com a agenda pronta, mostra: o título, o cabeçalho das 7 colunas, os dias vizinhos esmaecidos, o destaque de hoje, até 3 itens e "+N" com 5 itens, a quantidade em telas estreitas, as concluídas tachadas, os links de cada dia para `/?dia=` com o nome acessível e os 4 links de navegação com os endereços certos (inclusive "Ver semana" num mês sem hoje). | unitário (`src/app/agenda/month-view.test.tsx`)       |
| CA6 | A visão da semana tem o link "Ver mês", com o endereço do mês do dia em foco.                                                                                                                                                                                                                                                                                                              | unitário (`src/app/agenda/week-view.test.tsx`)        |
| CA7 | O cabeçalho de `/mes` mantém o h1 "kairo", como as outras telas (SPEC-24).                                                                                                                                                                                                                                                                                                                 | unitário (`src/app/(app)/headers.test.tsx`)           |
| CA8 | Criar um evento e uma tarefa em datas de um mês de 2099, abrir `/mes?dia=<data>` e ver os dois no dia certo; clicar no dia leva à visão do dia; "Próximo mês" muda o título.                                                                                                                                                                                                               | e2e (`e2e/agenda.spec.ts`)                            |
| CA9 | `/mes` não tem rolagem horizontal em 360 px nem em 1280 px, com um item de título longo; sem sessão, `/mes` leva para o login.                                                                                                                                                                                                                                                             | e2e (`e2e/responsive.spec.ts` e `e2e/agenda.spec.ts`) |

## Fora de escopo

- **Item "Mês" no menu principal:** a tela é aberta pelo link "Ver mês" da semana (recomendação 4 da triagem).
- **Concluir, criar ou editar itens na grade:** continua na visão do dia e nas telas de tarefas e eventos.
- **Atrasadas no mês:** como na semana, ficam só na visão do dia.
- **Eventos de vários dias como uma barra contínua entre as células:** cada dia mostra o evento como um item, como na semana.
- **Recorrência:** é da #49. Esta issue só mostra o que o `listEventsInRange` devolve.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/agenda/dates.ts`: `monthStart(date)`, `addMonths(date, months)` (sempre a partir do dia 1) e `monthGrid(date)`, que devolve `{ month, start, end }` (o dia 1, a segunda do começo e o domingo do fim), usando o `weekStart` que já existe.
- `src/lib/agenda/format.ts`: `formatMonthTitle(month)` ("novembro de 2026", com `Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" })`) e `formatDayCellLabel(date, count, today)`, com o rótulo acessível da célula.
- `src/lib/agenda/types.ts`: tipo `MonthAgenda = { today: string; month: string; start: string; days: AgendaDay[] }`.
- `src/lib/agenda/service.ts`: `getMonthAgenda(userId, { date, today })`, que lê `listEventsInRange` e `listTasksInRange` do intervalo da grade e monta os dias com o `buildDays`, como o `getWeekAgenda`.
- `src/app/actions/agenda.ts`: Server Action `getMonthAgenda({ date? })`, no mesmo molde do `getWeekAgenda` (sessão, `todayInSaoPaulo`, `parseDay`).
- `src/app/agenda/routes.ts`: `monthHref(date)`, que devolve `/mes?dia=<data>`.
- `src/app/agenda/month-view.tsx` (novo): Server Component de apresentação, sem estado nem efeitos, que recebe a `MonthAgenda` pronta. As duas formas da célula ficam no mesmo HTML, alternadas por classes do Tailwind (`hidden md:block` e `md:hidden`), sem JavaScript de largura.
- `src/app/(app)/mes/page.tsx` (novo): página com `metadata` "Mês · kairo", `AppHeader` e a leitura dentro de `<Suspense>`, como `src/app/(app)/semana/page.tsx`.
- `src/app/agenda/week-view.tsx`: link "Ver mês", com `monthHref(focus)`.
- Testes:
  - `src/lib/agenda/dates.test.ts`, `src/lib/agenda/format.test.ts`, `src/lib/agenda/service.db.test.ts`, `src/app/agenda/week-view.test.tsx` e `src/app/(app)/headers.test.tsx`, que já existem e ganham casos;
  - `src/app/agenda/month-view.test.tsx`, novo;
  - `e2e/agenda.spec.ts` e `e2e/responsive.spec.ts` (a lista `SCREENS` ganha `/mes`).
- Fixtures: `src/app/agenda/fixtures.ts`, para montar a `MonthAgenda` do teste do componente.
- Conferido na `main`: os arquivos citados como existentes estão nesses caminhos. Nenhum arquivo servido novo: a `public/` e o `Dockerfile` não mudam.

**Dados:** nenhuma mudança.

**Interfaces:**

- `getMonthAgenda(input?: { date?: string }): Promise<ActionResult<MonthAgenda>>`.
- `MonthView({ agenda }: { agenda: MonthAgenda })`.
- `monthGrid(date: string): { month: string; start: string; end: string }`, datas `AAAA-MM-DD`.

**Decisões:**

- **Grade de semanas de segunda a domingo, com os dias vizinhos esmaecidos e os itens deles** (recomendação da triagem). A semana de segunda a domingo é a decisão da triagem da #17, já no `weekStart`. Alternativa descartada: só os dias do mês, com células vazias nas pontas.
- **Cada dia tem os itens e a ordem da SPEC-17, sem as atrasadas** (recomendação da triagem). A F8 pede "eventos e tarefas com data", e a SPEC-17 já define o dia. Alternativa descartada: só as tarefas abertas.
- **Célula compacta, com até 3 itens e "+N" a partir de 768 px e a quantidade abaixo disso; o dia é um link para a visão do dia, sem caixa de concluir** (recomendação da triagem). A SPEC-24 exige 360 px sem rolagem horizontal e muda o layout em 768 px, e concluir tarefas é da visão do dia. Alternativa descartada: rolar a grade na horizontal no celular.
- **Rota `/mes?dia=`, com "Ver mês" na semana e sem item novo no menu** (recomendação da triagem). Segue a convenção do `?dia=` e dos links entre as visões. Alternativa descartada: um sexto item na barra do celular.
- **Hoje destacado e título "novembro de 2026"** (recomendação da triagem). A visão do dia já marca o dia atual. Alternativa descartada: sem destaque.
- **`MonthView` como Server Component de apresentação, e a página só com a leitura no `<Suspense>`.** O teste unitário cobre o componente com os dados prontos, porque o Testing Library não renderiza a página assíncrona dentro do `<Suspense>` (lição da #17). Alternativa descartada: testar a página inteira no jsdom.
- **As duas formas da célula no mesmo HTML, alternadas por classe.** Não depende de JavaScript nem de medir a largura no cliente, e o componente continua sem `"use client"`. Alternativa descartada: um hook de `matchMedia`, que obrigaria a um Client Component.
- **`getMonthAgenda` reaproveita o `buildDays`.** É o mesmo cálculo do dia e da semana, num intervalo maior. Alternativa descartada: uma consulta agregada por dia, que duplicaria a regra de ordem.

**Fontes da documentação:**

- next 16.4.3 — `node_modules/next/dist/docs/` (páginas com `searchParams` assíncrono e `<Suspense>` com `cacheComponents`), no mesmo padrão de `src/app/(app)/semana/page.tsx`.
- Nenhuma biblioteca nova. O `Intl.DateTimeFormat` é do runtime (Node 22 com ICU completo, já usado em `src/lib/agenda/format.ts`).

**ADR:** nenhum.

## Testes

- `make test`:
  - `dates.test.ts`: o CA1.
  - `format.test.ts`: o CA2.
  - `service.db.test.ts`: o CA3 e o CA4. O CA4 mede o tempo com `performance.now()`. A parte da série semanal usa o serviço de eventos da SPEC-49.
  - `month-view.test.tsx`: o CA5, com a agenda montada por `fixtures.ts`. As duas formas da célula são conferidas no DOM, pelas classes, porque o jsdom não aplica media queries.
  - `week-view.test.tsx`: o CA6.
  - `headers.test.tsx`: o CA7, com `getMonthAgenda` no `vi.mock` de `@/app/actions/agenda`.
- `make e2e`: o CA8 e o CA9, com datas em 2099, como os outros testes da agenda. Os localizadores usam `exact: true` em nomes curtos ("Mês anterior", "Próximo mês", "Ver mês"), porque o Playwright casa nomes por substring e "Ver mês" contém "mês".
- `make lint`.

## Riscos e dúvidas

- **Dependência da #49:** sem o merge dela, o `listEventsInRange` não devolve ocorrências, e a parte recorrente do CA3 não roda. A implementação começa depois do merge da #49.
- **Largura entre 768 px e 1024 px:** com a barra lateral de 260 px, cada coluna fica com uns 70 px. As linhas cortadas com reticências cabem, mas mostram pouco do título. O CA9 confere a falta de rolagem em 360 px e em 1280 px; a faixa do meio fica para a revisão visual no PR.
- **Nome acessível da célula:** o link envolve o número e os títulos. O `aria-label` com a data e a quantidade substitui esse texto para leitores de tela, e os títulos ficam acessíveis na visão do dia.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
