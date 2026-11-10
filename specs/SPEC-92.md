# SPEC-92: Redesenho das telas de tarefas

**Issue:** #92 · **PRD:** F2, F6, F10, F11 · **Classe:** implementacao-simples · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A #91 trocou a identidade visual do kairo pela linguagem de folha de dados técnica ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)): tokens, fontes e componentes base, com o `docs/design.md` como fonte da verdade. As telas herdaram os tokens, mas mantiveram a estrutura antiga. Esta issue adapta a estrutura de `/tarefas` (F2, com as recorrentes da F10 e as listas da F11) ao `docs/design.md`. A edição sai da linha do item e passa para um painel de detalhes no computador e uma folha deslizante no celular (F6). O estado atrasada ganha marca visual. Fluxos, funcionalidades e regras de negócio não mudam.

## Objetivo

A tela `/tarefas` segue a disposição, os componentes e a profundidade do `docs/design.md`, com edição em painel ou folha e com as tarefas de hoje e atrasadas marcadas em âmbar, sem mudar o que o usuário consegue fazer.

## Comportamento esperado

| Situação                                                         | O que acontece                                                                                                                                                                   |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuário clica em "Editar" num item                               | Abre o painel "Editar tarefa" com o mesmo formulário de hoje (título, descrição, lista, data, hora, repetição, lembretes). O item continua na lista, sem trocar pelo formulário. |
| Tela com 768 px ou mais (`md`)                                   | O painel fica ancorado à direita, com 380 a 440 px de largura e altura total, sobre um véu.                                                                                      |
| Tela com menos de 768 px                                         | O painel vira uma folha deslizante, presa à base da tela, com a largura toda e respeitando `safe-area-inset-bottom`.                                                             |
| "Salvar" com dados válidos                                       | Salva, fecha o painel e devolve o foco ao botão "Editar" do item.                                                                                                                |
| "Salvar" com erro (validação ou servidor)                        | O painel continua aberto, com a mensagem de erro em texto `--destructive`, como hoje no formulário.                                                                              |
| "Cancelar", Esc, clique no véu ou arrasto da folha para fora     | Fecha sem salvar e devolve o foco ao botão "Editar".                                                                                                                             |
| Usuário digita um título em "Nova tarefa" e clica em "Adicionar" | Cria a tarefa ali mesmo, sem abrir painel, como hoje.                                                                                                                            |
| Usuário clica em "Mais detalhes" em "Nova tarefa"                | Abre o painel "Nova tarefa" com o título já digitado e a lista padrão do filtro ativo. "Adicionar" cria e fecha.                                                                 |
| Tarefa aberta com vencimento antes de hoje                       | Chip de data em âmbar (`--warning`), com o texto "Atrasada" antes da data.                                                                                                       |
| Tarefa aberta com vencimento hoje                                | Chip de data em âmbar, com o texto "Hoje" no lugar da data e, se houver, a hora.                                                                                                 |
| Tarefa aberta com vencimento depois de hoje                      | Chip de data neutro.                                                                                                                                                             |
| Tarefa sem data                                                  | Nenhum chip de data.                                                                                                                                                             |
| Tarefa concluída                                                 | Título regular, tachado e com opacidade de 45%. O chip de data fica neutro mesmo se a data já passou.                                                                            |
| Item em computador com mouse                                     | "Editar" e "Excluir" aparecem no hover do item e quando o foco do teclado está dentro dele.                                                                                      |
| Item em tela de toque                                            | "Editar" e "Excluir" ficam sempre visíveis.                                                                                                                                      |

"Hoje" é o dia em `America/Sao_Paulo`, pela `todayInSaoPaulo` que a página já usa. A comparação é só pela data: uma tarefa de hoje com hora já passada continua como "Hoje", e não como "Atrasada", como na regra das atrasadas da agenda (`listOverdueTasks`, `dueDate < today`).

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                             | Verificação                                                                 |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| CA1  | "Editar" abre um `dialog` com nome acessível "Editar tarefa" e o formulário preenchido. O item da lista continua visível e não vira formulário.                                                                      | e2e (`e2e/tasks.spec.ts`)                                                   |
| CA2  | A 1280 × 800 px, o painel fica ancorado à direita, com largura entre 380 e 440 px. A 360 × 740 px, ele ocupa a largura toda e fica preso à base da tela. Nos dois casos, a página não ganha rolagem horizontal.      | e2e (`e2e/responsive.spec.ts`)                                              |
| CA3  | "Salvar" com dados válidos grava, fecha o painel e devolve o foco ao botão "Editar" do item.                                                                                                                         | e2e                                                                         |
| CA4  | "Salvar" com erro mantém o painel aberto e mostra a mensagem num `role="alert"`, com texto.                                                                                                                          | unitário (`task-item.test.tsx` ou teste do painel)                          |
| CA5  | "Cancelar" e Esc fecham o painel sem gravar, e o foco volta a "Editar".                                                                                                                                              | e2e (Esc) e unitário (Cancelar)                                             |
| CA6  | "Adicionar" na linha "Nova tarefa" cria a tarefa sem abrir painel. "Mais detalhes" abre o `dialog` "Nova tarefa" com o título digitado e a lista do filtro ativo, e "Adicionar" nele cria a tarefa e fecha o painel. | e2e (`createTask` do `e2e/helpers.ts` passa a usar o painel quando há data) |
| CA7  | Tarefa aberta com `dueDate` antes de hoje mostra um chip com "Atrasada" e a data, com texto e contorno `--warning`.                                                                                                  | unitário                                                                    |
| CA8  | Tarefa aberta com `dueDate` igual a hoje mostra um chip com "Hoje" (e a hora, se houver), com texto e contorno `--warning`. Uma tarefa de hoje com hora já passada continua "Hoje".                                  | unitário                                                                    |
| CA9  | Tarefa com data depois de hoje, ou concluída com qualquer data, mostra o chip de data neutro. Tarefa sem data não mostra chip de data.                                                                               | unitário                                                                    |
| CA10 | O horário e a data do chip usam `font-mono`. O nome da lista vira um chip neutro, e o resumo da repetição continua visível no item.                                                                                  | unitário                                                                    |
| CA11 | Tarefa concluída mostra o título com `line-through` e opacidade de 45%, em peso regular.                                                                                                                             | unitário                                                                    |
| CA12 | Com ponteiro fino (`hover: hover`), "Editar" e "Excluir" ficam ocultos até o hover ou o foco dentro do item, e alcançáveis por Tab. Com toque (`hover: none`), ficam sempre visíveis.                                | unitário (classes) e manual no celular                                      |
| CA13 | O filtro de listas usa chips retangulares: neutro para as opções e selecionado (`--nav-active`) para a ativa, com o `aria-current` de hoje. O gerenciador de listas mantém as mesmas ações e confirmações.           | unitário (`list-filter.test.tsx`, `list-manager.test.tsx`)                  |
| CA14 | Em `/tarefas`, com o painel aberto e fechado, nenhum elemento tem `border-radius` nem `box-shadow`, e o véu usa `rgba(18, 18, 18, 0.4)`.                                                                             | e2e (`e2e/design.spec.ts` passa a abrir o painel)                           |
| CA15 | Concluir, reabrir, excluir com confirmação, concluir uma recorrente (gera a próxima), lembretes e o filtro `?lista=` funcionam como antes: os testes de hoje passam, ajustados só nos localizadores do formulário.   | `make test` e `make e2e`                                                    |
| CA16 | No modo escuro, o painel usa `--popover` com contorno `--rule`, e o chip âmbar usa o `--warning` escuro (`#f5a524`).                                                                                                 | manual (homologação, com o tema escuro)                                     |

## Fora de escopo

- **Prioridade (F12):** não existe no código. A SPEC-12 a separou para o item 24 do fatiamento, e a issue não cria funcionalidades. A triagem citou "ordenação por prioridade"; ela não se aplica.
- **Ação de reagendar** no hover, citada no `docs/design.md`: não existe hoje e é funcionalidade nova.
- Mudar fluxos, campos do formulário, validações, ordem das tarefas ou regras de negócio.
- Alterar os tokens ou os componentes base da #91. Se faltar algum componente (o painel), ele entra em `src/components/ui/` e no `docs/design.md` por esta issue.
- As outras telas do redesenho: agenda (#93), captura, busca e caixa de entrada (#94), login, ajustes e navegação (#95).
- Marcar atraso na agenda, que já tem a seção de atrasadas e é da #93.

## Desenho técnico

**Arquivos e módulos:**

- `src/components/ui/sheet.tsx` (novo): painel lateral e folha deslizante sobre o `Drawer` do `@base-ui/react`, com `Sheet`, `SheetContent` (título, descrição opcional, corpo rolável) e o véu. Em `md` e acima, `swipeDirection="right"` e popup à direita com `w-[min(440px,100vw)] md:min-w-[380px]`. Abaixo de `md`, `swipeDirection="down"`, presa à base e com `pb-[env(safe-area-inset-bottom)]`. Sem `rounded*` e sem `shadow*`, com `bg-popover`, `border-rule` e véu `bg-[rgba(18,18,18,0.4)]`.
- `src/app/(app)/tarefas/task-item.tsx`: tira o modo `"edit"` em linha. O estado `editing` abre o `Sheet` com o `TaskForm mode="edit"`, e `onDone` e `onCancel` fecham. Nova disposição: checkbox, título, chips (data, lista, repetição) e as ações, com `opacity-0 group-hover:opacity-100 group-focus-within:opacity-100` sob `[@media(hover:hover)]` e visíveis sem condição em `hover: none`. A confirmação de exclusão continua em linha, como hoje.
- `src/app/(app)/tarefas/due-chip.tsx` (novo): recebe `dueDate`, `dueTime`, `today` e `completed` e devolve o chip urgente, neutro ou nada. Reusa a `formatDue` de `src/lib/tasks/format.ts`.
- `src/lib/tasks/format.ts`: nova função pura `dueStatus(dueDate, today, completed): "overdue" | "today" | "upcoming" | null`, ao lado da `formatDue`.
- `src/app/(app)/tarefas/task-form.tsx`: o modo `create` passa a ter duas apresentações. A linha (título e "Adicionar") continua como hoje, e "Mais detalhes" abre o `Sheet` "Nova tarefa" com o formulário completo, iniciado com o título digitado. A lógica de envio, a validação e os campos não mudam.
- `src/app/(app)/tarefas/task-list.tsx`, `list-filter.tsx` e `list-manager.tsx`: classes da nova identidade (fios, faixas `--muted` nos cabeçalhos de grupo, chips do filtro, separação de 32 px entre grupos) sem mudança de comportamento.
- Testes: `task-item.test.tsx`, `task-form.test.tsx`, `list-filter.test.tsx`, `list-manager.test.tsx`, novo `due-chip.test.tsx` e `src/lib/tasks/format.test.ts`. E2E: `e2e/helpers.ts`, `e2e/tasks.spec.ts`, `e2e/lists.spec.ts`, `e2e/responsive.spec.ts`, `e2e/design.spec.ts`.
- `docs/design.md`: entrada do painel (`Sheet`) em "Componentes" e linha no histórico.

**Dados:** nenhum. Sem migração.

**Interfaces:**

- `Sheet({ open, onOpenChange, title, children })` em `src/components/ui/sheet.tsx`. O `title` vira o nome acessível do `dialog` ("Editar tarefa" ou "Nova tarefa").
- `dueStatus(dueDate: string | null, today: string, completed: boolean)` em `src/lib/tasks/format.ts`.
- `DueChip({ dueDate, dueTime, today, completed })`.

**Decisões:**

- **Edição e criação em painel** (recomendação da triagem): a edição troca a forma em linha pelo painel à direita no computador e pela folha no celular, com o mesmo formulário e as mesmas ações. A criação mantém a linha rápida (título e "Adicionar"), e "Mais detalhes" abre o painel. O corpo da issue pede o painel na criação e na edição, e o `docs/design.md` (Layout e espaçamento) o define. Manter a linha rápida preserva o fluxo de criação de hoje, que a issue não muda. Alternativa descartada: manter a edição em linha, só com o visual novo. Também descartada: abrir o painel para toda criação, o que mudaria o fluxo de anotar só o título.
- **Componente do painel:** `Drawer` do `@base-ui/react` 1.9, que já é dependência e traz foco preso, Esc, retorno do foco e o arrasto para fechar a folha. Alternativa descartada: `Dialog` com animação própria, que não tem o arrasto da folha, ou uma biblioteca nova como a `vaul`.
- **Tarefa atrasada** (recomendação da triagem): chip de data urgente em `--warning`, com o texto "Atrasada" ou "Hoje" para não depender só da cor. Isso porque a issue lista o estado, o `docs/design.md` (Chips e filtros) define o chip, e a ADR 0018 deixa o âmbar para quando uma issue pedir. A regra de atraso compara só a data, como a `listOverdueTasks`. Alternativa descartada: deixar o âmbar sem uso em `/tarefas`.
- **Disposição do item** (recomendação da triagem): checkbox, título e chips em linha, com a data em `font-mono`, e as ações que já existem (Editar e Excluir) no hover e sempre visíveis no toque. Isso porque o `docs/design.md` (Cartões de tarefa e itens da agenda) define essa disposição. Reagendar fica de fora. Alternativa descartada: manter as ações em linha separada embaixo do item.
- **Concluída** (recomendação da triagem): título regular, tachado e com opacidade de 45%, pela seção "Tipografia" do `docs/design.md`.
- **Listas** (recomendação da triagem, corrigida): o filtro vira chips retangulares (neutro e selecionado), e o gerenciador segue os botões e campos do `docs/design.md`, sem mudar o que faz. A triagem citou também a ordenação por prioridade, que não existe no código (ver "Fora de escopo"). Fonte: "Chips e filtros" do `docs/design.md` e o "Fora do escopo" da issue.

**Fontes da documentação:**

- `@base-ui/react` 1.9.0: `node_modules/@base-ui/react/docs/react/components/drawer.md` (`swipeDirection`, `modal`, `Drawer.Popup`, `Drawer.Backdrop`) e `dialog.md` (`open` e `onOpenChange`).
- Next.js 16.4.3: sem API nova de Next nesta issue.
- `gh` 2.103.3: nenhum comando no desenho técnico.

**ADR:** nenhum. O painel aplica a ADR 0018 e o `docs/design.md`, sem decisão que afete outras issues além do componente reutilizável.

## Testes

- **Unitários (`make test`):**
  - `src/lib/tasks/format.test.ts`: `dueStatus` com data de ontem, de hoje, de amanhã, sem data e concluída (CA7 a CA9).
  - `due-chip.test.tsx`: texto "Atrasada" e "Hoje", classes `text-warning` e `border-warning`, `font-mono` e nenhum chip sem data (CA7 a CA10).
  - `task-item.test.tsx`: "Editar" abre o `dialog` "Editar tarefa"; o erro do servidor fica no painel com `role="alert"`; "Cancelar" fecha; concluída com `line-through` e `opacity-45`; classes das ações no hover e no toque (CA1, CA4, CA5, CA11, CA12).
  - `task-form.test.tsx`: "Mais detalhes" abre o painel "Nova tarefa" com o título digitado (CA6).
  - `list-filter.test.tsx` e `list-manager.test.tsx`: chips e `aria-current`, e o comportamento de hoje (CA13).
- **Ponta a ponta (`make e2e`):**
  - `e2e/tasks.spec.ts`: editar pelo painel, Esc fecha e devolve o foco, salvar fecha (CA1, CA3, CA5, CA15).
  - `e2e/helpers.ts`: `createTask` com data usa "Mais detalhes" e o `dialog` "Nova tarefa" (CA6). Os outros specs que criam tarefas continuam passando.
  - `e2e/responsive.spec.ts`: posição e largura do painel a 1280 px e a 360 px, sem rolagem horizontal (CA2).
  - `e2e/design.spec.ts`: `/tarefas` com o painel aberto, sem `border-radius` nem `box-shadow` e com a cor do véu (CA14).
- **Manual:** modo escuro na homologação (CA16) e ações sempre visíveis num celular de verdade (CA12).

## Passos de produção

nenhum

## Riscos e dúvidas

- **Localizadores dos testes ponta a ponta:** 24 chamadas usam `createTask` ou a região "Nova tarefa". O helper concentra a mudança, mas os testes de listas e de responsividade localizam o formulário de edição dentro do item e precisam ser reescritos.
- **Estilos embutidos do `Drawer`:** a demo usa `rounded`, sombras e `--bleed`. O componente do projeto não pode herdar nada disso, e o CA14 é o que confere.
- **Painel e captura rápida no celular:** a barra inferior e a captura rápida ficam por baixo do véu. Se a folha cobrir a captura, é o efeito esperado de um painel modal.
- **Tamanho:** o painel reutilizável, os testes ponta a ponta e as quatro telas de listas fecham no G da triagem. Se a implementação passar disso, a parte das listas (CA13) pode virar uma issue separada.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
