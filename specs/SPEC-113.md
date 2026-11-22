# SPEC-113: Padronizar cartões de evento/agenda e reduzir ruído visual em Tarefas

**Issue:** #113 · **PRD:** F2, F3, F4, F11 · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-21

## Contexto

O `docs/design.md` ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)) define cartões compactos em linha com ações reveladas no hover/foco (no mouse) e sempre visíveis em toque, já aplicados em `TaskItem` (#92). Porém, três pontos ainda quebram a densidade e a consistência visual:

- Em `EventItem` (`/eventos`) e `EventAgendaItem` (agenda do dia), os botões `Editar` e `Excluir` ocupam sempre uma linha inteira abaixo do conteúdo e o título usa peso regular (`font-normal`), inflando a altura de cada evento em relação às tarefas.
- Na agenda (`agenda-row.tsx`), a coluna fixa `12ch` de horário é renderizada mesmo na seção **Atrasadas** (onde o horário é sempre vazio porque a data aparece no `DueChip`) e espreme títulos em telas estreitas (`< 768 px`).
- Em `/tarefas` (`task-list.tsx` e `list-manager.tsx`), `ListFilter`, a faixa larga `Gerenciar listas` (`bg-muted border-y`) e `NewTask` ficam empilhados com `space-y-8`, empurrando a lista de tarefas abertas para baixo da dobra.

## Objetivo

Cartões de eventos seguem o mesmo layout compacto e reveal de ações de `TaskItem`, a seção Atrasadas e a agenda no celular aproveitam toda a largura disponível sem coluna de horário vazia, e `/tarefas` destaca a lista de tarefas deixando o gerenciamento de listas discreto.

## Comportamento esperado

| Área                                         | Comportamento                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EventItem` (`/eventos` e `/busca`)          | Layout em linha (`group flex items-start gap-3 border bg-card p-3`) com título em `font-medium` à esquerda e ações (`Editar`, `Excluir`) à direita. Em dispositivos com mouse (`@media(hover:hover)`), as ações ficam ocultas (`opacity-0`) em repouso e aparecem no `group-hover` e `group-focus-within`; no modo `confirm-delete` e em telas de toque, ficam sempre visíveis.                                  |
| `EventAgendaItem` (visão do dia)             | Título em `font-medium`. No modo `view`, conteúdo e ações ficam alinhados em linha (`flex items-start justify-between gap-2`), com as ações reveladas no `group-hover`/`group-focus-within` em mouse e sempre visíveis em toque. Nos modos `ask` ("Editar qual?" / "Excluir qual?") e `confirm-delete`, os botões ficam sempre visíveis.                                                                         |
| Seção **Atrasadas** (`DayView`)              | As tarefas atrasadas não renderizam a coluna vazia de `12ch`: usam layout `flex items-start gap-3 border bg-card p-3` (checkbox + título + `DueChip`), aproveitando a largura total.                                                                                                                                                                                                                             |
| Itens da agenda no celular (`< 768 px`)      | Em telas estreitas, o horário (`TimeCell`, quando presente) aparece em uma linha compacta acima do título/conteúdo (em vez de ocupar `12ch` fixos à esquerda), mantendo `grid-cols-[12ch_1rem_minmax(0,1fr)]` a partir de `md` (`>= 768 px`) conforme `docs/design.md`.                                                                                                                                          |
| Tela `/tarefas` (`TaskList` e `ListManager`) | O espaçamento entre `ListFilter` e `NewTask` cai de `space-y-8` para `space-y-4`. O acionador `Gerenciar listas` deixa de ser uma faixa larga `bg-muted border-y` e passa a ser um botão discreto (`variant="ghost"` ou `outline`, `size="sm"`) alinhado junto à barra de filtros, que abre o gerenciamento de listas dentro de um `Sheet` (`title="Gerenciar listas"`) ou painel compacto recolhido por padrão. |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                                                                                   | Verificação                                                                                             |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| CA1 | Em `EventItem` e `EventAgendaItem`, o título usa `font-medium`, o item tem a classe `group` e o bloco de ações (`data-slot="event-actions"`) aplica `[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100` no modo `view`, permanecendo visível em `confirm-delete` e `ask`. | unitário (`event-item.test.tsx`, `event-agenda-item.test.tsx`)                                          |
| CA2 | Na seção **Atrasadas** de `DayView`, cada item não renderiza `data-slot="time-cell"` e o título começa imediatamente ao lado do checkbox, sem coluna vazia de `12ch`.                                                                                                                                                                                      | unitário (`day-view.test.tsx`, `agenda-item.test.tsx`) e e2e (`e2e/agenda.spec.ts`)                     |
| CA3 | Em 1280 px, os itens da agenda (exceto Atrasadas) mantêm a coluna de horário de `12ch` (`grid-cols-[12ch_1rem_minmax(0,1fr)]`), alinhando todos os títulos na mesma posição horizontal. Em 360 px, o horário fica empilhado acima do título (sem reservar `12ch` à esquerda) e não há rolagem horizontal.                                                  | unitário (`agenda-row` / `agenda-item.test.tsx`) e e2e (`e2e/agenda.spec.ts`, `e2e/responsive.spec.ts`) |
| CA4 | Em `/tarefas`, o gerenciamento de listas abre pelo controle `Gerenciar listas` (recolhido/fechado por padrão), sem a faixa larga `bg-muted border-y` entre os filtros e o formulário de nova tarefa; criar, renomear e excluir listas continuam funcionando integralmente.                                                                                 | unitário (`list-manager.test.tsx`, `task-list.test.tsx`) e e2e (`e2e/lists.spec.ts`)                    |
| CA5 | Em `/tarefas`, o bloco de filtros (`ListFilter`) e o formulário `Nova tarefa` ficam agrupados com espaçamento compacto (`space-y-4`, 16 px), mantendo 32 px (`space-y-8`) antes das seções de listas de tarefas e de `Concluídas`.                                                                                                                         | unitário (`task-list.test.tsx`)                                                                         |
| CA6 | Editar e excluir eventos (simples e recorrentes com "Só este", "Este e os próximos", "Todos") continuam funcionando em `/eventos` e em `/`.                                                                                                                                                                                                                | e2e (`e2e/events.spec.ts`, `e2e/agenda.spec.ts`)                                                        |
| CA7 | Nenhuma tela tocada (`/`, `/eventos`, `/tarefas`, `/busca`) tem `border-radius`, `box-shadow` ou rolagem horizontal em 360 px e 1280 px, nos temas claro e escuro.                                                                                                                                                                                         | e2e (`e2e/design.spec.ts`, `e2e/responsive.spec.ts`)                                                    |
| CA8 | `docs/design.md` registra a responsividade da coluna de horário no celular e a omissão dela em Atrasadas.                                                                                                                                                                                                                                                  | revisão do diff                                                                                         |
| CA9 | `make test` e `make lint` verdes.                                                                                                                                                                                                                                                                                                                          | CI                                                                                                      |

## Fora de escopo

- Alterar navegação principal, `<h1>` da agenda ou seletor `Dia | Semana | Mês` (cobertos na #112).
- Alterar padding geral das páginas (`p-4` → `md:p-8`), `QuickCapture`, `Sheet` ou grade de Semana/Mês (cobertos na #114).
- Alterar regras de negócio de recorrência, ordenação de tarefas ou exclusão de listas.

## Desenho técnico

**Arquivos e módulos:**

- `src/app/(app)/eventos/event-item.tsx`:
  - Troca `<li className="space-y-2 border bg-card p-3">` por `<li className="group flex items-start gap-3 border bg-card p-3">`.
  - Título ganha `font-medium`.
  - Ações ganham `data-slot="event-actions"` e o mesmo `cn(...)` de hover/foco de `TaskItem` (`!confirming && "[@media(hover:hover)]:opacity-0 ..."`).
  - Erro fica dentro da coluna de conteúdo (`min-w-0 flex-1`).
- `src/app/agenda/event-agenda-item.tsx`:
  - Adiciona `group` na `<li>`, `font-medium` no título e coloca conteúdo + ações lado a lado no modo `view` com `data-slot="event-actions"` e reveal no hover/foco em desktop (`mode.name === "view"`). Nos modos `ask` e `confirm-delete`, mantém os botões sempre visíveis abaixo do título.
- `src/app/agenda/agenda-row.tsx` e `src/app/agenda/agenda-item.tsx`:
  - `ROW_CLASS`: no mobile (`< md`), usa `flex items-start gap-3 border bg-card p-3` (ou grid sem a coluna de `12ch`), e em `md:` usa `md:grid md:grid-cols-[12ch_1rem_minmax(0,1fr)] md:items-start md:gap-x-3`. No mobile, `TimeCell` aparece dentro da coluna de conteúdo (acima do título, só quando `label` não for `null`), e em `md:` ocupa a primeira coluna de `12ch`.
  - Quando `overdueToday` está definido (seção **Atrasadas**), `AgendaItem` usa layout compacto `flex items-start gap-3 border bg-card p-3` sem `TimeCell`.
- `src/app/(app)/tarefas/task-list.tsx` e `src/app/(app)/tarefas/list-manager.tsx`:
  - `TaskList` agrupa cabeçalho de filtros (`ListFilter` + botão discreto `Gerenciar listas`) e `NewTask` em um container `space-y-4`, mantendo `space-y-8` para as seções `Tarefas abertas` e `Concluídas`.
  - `ListManager` troca `<details>`/`<summary>` em faixa larga por um `<Button variant="ghost" size="sm">Gerenciar listas</Button>` que abre um `<Sheet title="Gerenciar listas">` contendo `NewListForm` e a lista de `ListRow`s (mantendo os mesmos formulários, labels e textos de confirmação).
- `docs/design.md`: atualiza a descrição de "Cartões de tarefa e itens da agenda".
- Testes: `event-item.test.tsx`, `event-agenda-item.test.tsx`, `agenda-item.test.tsx`, `day-view.test.tsx`, `list-manager.test.tsx`, `task-list.test.tsx`, `e2e/events.spec.ts`, `e2e/agenda.spec.ts`, `e2e/lists.spec.ts`, `e2e/responsive.spec.ts`, `e2e/design.spec.ts`.

**Dados:** nenhum.

**Interfaces:** nenhuma rota ou Server Action nova. `ListManager` mantém as mesmas props (`lists`, `activeListId`).

**Decisões:**

- Adotar em `EventItem` e `EventAgendaItem` o mesmo padrão de hover/foco/toque de `TaskItem` — alinha todos os cartões do app à especificação de "Cartões de tarefa e itens da agenda" no `docs/design.md` e elimina a linha extra de ações em cada evento. Alternativa descartada: manter ações sempre visíveis abaixo do título. (recomendação da triagem)
- Remover a coluna de `12ch` na seção Atrasadas e empilhar o horário acima do título abaixo de 768 px — preserva o alinhamento tabular em desktop e devolve ~140 px úteis de largura ao título no celular e em Atrasadas. Alternativa descartada: manter `grid-cols-[12ch_1rem_minmax(0,1fr)]` fixo em todas as telas e seções. (recomendação da triagem)
- Abrir `ListManager` via botão discreto + `Sheet` ao lado de `ListFilter`, com `space-y-4` até `NewTask` — reduz ruído visual de uma ação rara sem perder nenhuma funcionalidade de CRUD de listas. Alternativa descartada: manter a faixa larga `<details>`/`<summary>` entre os filtros e a criação de tarefas. (recomendação da triagem)

**Fontes da documentação:** nenhuma decisão de biblioteca. Reutiliza o componente `Sheet` (`src/components/ui/sheet.tsx`) e classes Tailwind já existentes no projeto.

**ADR:** nenhum (aplica a ADR 0018).

## Testes

- **Unitários (Vitest, `make test`):**
  - `event-item.test.tsx` e `event-agenda-item.test.tsx`: `font-medium`, `group`, `data-slot="event-actions"` com classes de hover/foco no `view` e sempre visível em `confirm-delete`/`ask`.
  - `agenda-item.test.tsx` e `day-view.test.tsx`: ausência de `time-cell` em Atrasadas; presença de `time-cell` nos itens do dia.
  - `list-manager.test.tsx` e `task-list.test.tsx`: botão `Gerenciar listas` abre o `Sheet` com criar, renomear e excluir lista; espaçamento `space-y-4` entre filtros e `Nova tarefa`.
- **Ponta a ponta (Playwright, `make e2e`):**
  - `e2e/lists.spec.ts`: abrir `Gerenciar listas` pelo botão (agora abre `dialog` "Gerenciar listas") e testar criar, renomear e excluir lista.
  - `e2e/events.spec.ts` e `e2e/agenda.spec.ts`: confirmar edição/exclusão de eventos e alinhamento das linhas da agenda em 1280 px e 360 px.
  - `e2e/design.spec.ts` e `e2e/responsive.spec.ts`: sem `border-radius`, `box-shadow` ou rolagem horizontal.

## Passos de produção

nenhum

## Riscos e dúvidas

- `e2e/lists.spec.ts` atualmente clica no `<summary>` "Gerenciar listas"; como o `Button` mantém o mesmo nome acessível ("Gerenciar listas"), o clique continua compatível, mas é preciso garantir que o `Sheet` feche sem atrapalhar a navegação ao excluir a lista ativa.
- Na agenda, `TimeCell` precisa evitar duplicação no DOM (ou usar `aria-hidden` no layout duplicado): preferir um único `<span data-slot="time-cell">` posicionado por CSS Grid (`grid-cols-[1rem_minmax(0,1fr)]` no mobile com o horário em `col-start-2` na primeira linha e `md:grid-cols-[12ch_1rem_minmax(0,1fr)]` no desktop com o horário em `md:col-start-1 md:row-span-2`), mantendo um único nó no DOM e acessibilidade limpa.

## Histórico

- 2026-11-21: criação.
- 2026-11-21: aprovada.
