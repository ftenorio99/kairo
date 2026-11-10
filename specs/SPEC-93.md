# SPEC-93: Redesenho das telas da agenda

**Issue:** #93 · **PRD:** F3, F4, F6, F7, F8 · **Classe:** implementacao-simples · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A #91 trocou a identidade visual do kairo pela linguagem de folha de dados técnica ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)), com o `docs/design.md` como fonte da verdade. As telas herdaram os tokens, mas mantiveram a estrutura antiga. Esta issue adapta as visões do dia (F4, na página inicial), da semana (F4, `/semana`) e do mês (F8, `/mes`), e a tela `/eventos` (F3), com a criação e a edição, inclusive das séries (F7). A edição de eventos sai da linha do item e vai para o painel que a SPEC-92 cria para as tarefas. Os horários passam a formar uma coluna em JetBrains Mono. Fluxos, funcionalidades e regras de negócio não mudam.

## Objetivo

As telas da agenda e de eventos seguem a disposição, os componentes e a profundidade do `docs/design.md`, com os horários alinhados em coluna mono, os eventos editados no painel e as atrasadas de hoje marcadas em âmbar, sem mudar o que o usuário consegue fazer.

## Comportamento esperado

| Situação                                                              | O que acontece                                                                                                                                                                                                                                     |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lista do dia, da semana ou das atrasadas                              | Cada item mostra primeiro a coluna de horário, de largura fixa (12 caracteres), em `font-mono` com `tabular-nums`, e depois o título e os detalhes. Um rótulo maior que a coluna ("a partir das 09:00") quebra dentro dela, sem empurrar o título. |
| Item sem horário (tarefa sem hora, "Dia inteiro", "o dia todo")       | O rótulo ocupa a mesma coluna. A tarefa sem hora deixa a coluna vazia, e o título continua alinhado com os demais.                                                                                                                                 |
| Seção "Atrasadas" na visão de hoje                                    | Cada tarefa mostra a data de vencimento como chip urgente em `--warning`, com o texto "Atrasada" antes da data, igual a `/tarefas` (SPEC-92).                                                                                                      |
| Dia de hoje na semana                                                 | O cabeçalho do dia ganha o texto "Hoje" (como agora) e um fio de 1 px em `--rule` à esquerda da seção.                                                                                                                                             |
| Dia de hoje no mês                                                    | A célula ganha contorno de 1 px em `--rule` e o número em peso 700, sem fundo tingido. O `aria-current="date"` e o rótulo "Hoje, …" continuam.                                                                                                     |
| Grade do mês                                                          | As células se separam por fios de 1 px em `--border`, sem fio duplo entre vizinhas. Os dias de fora do mês continuam esmaecidos.                                                                                                                   |
| Navegação (anterior, hoje, próximo e a troca entre dia, semana e mês) | Botões secundários (`outline`), com os mesmos textos e destinos de hoje.                                                                                                                                                                           |
| "Editar" num evento que não repete (em `/eventos` ou na lista do dia) | Abre o painel "Editar evento" com o `EventForm` de hoje. O item continua na lista.                                                                                                                                                                 |
| "Editar" num evento de série, na lista do dia                         | A pergunta "Editar qual?" ("Só este", "Este e os próximos", "Todos") continua no item, como hoje. A escolha abre o painel "Editar evento" com o formulário do alcance escolhido.                                                                   |
| "Salvar" com dados válidos                                            | Salva, fecha o painel e devolve o foco ao botão "Editar" do item.                                                                                                                                                                                  |
| "Salvar" com erro                                                     | O painel continua aberto, com a mensagem em texto `--destructive`.                                                                                                                                                                                 |
| "Cancelar", Esc, clique no véu ou arrasto da folha                    | Fecha sem salvar e devolve o foco ao botão "Editar".                                                                                                                                                                                               |
| "Adicionar" no formulário "Novo evento" de `/eventos`                 | Cria o evento ali mesmo, sem abrir painel, como hoje.                                                                                                                                                                                              |
| "Mais detalhes" em "Novo evento"                                      | Abre o painel "Novo evento" com o que já foi preenchido (título, dia inteiro, início e fim) e os campos de local e descrição. "Adicionar" cria e fecha.                                                                                            |
| Excluir (evento simples ou série)                                     | Igual a hoje: confirmação ou "Excluir qual?" em linha no item.                                                                                                                                                                                     |

O painel, a folha e o véu são os do componente `Sheet` da SPEC-92 (`src/components/ui/sheet.tsx`): à direita, com 380 a 440 px, a partir de 768 px, e preso à base com a largura toda abaixo disso.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                    | Verificação                                                                         |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| CA1  | Nas listas do dia, da semana e das atrasadas, o horário de cada item fica numa coluna de largura fixa, em `font-mono` com `tabular-nums`. Os títulos de itens com e sem horário começam na mesma posição horizontal.        | unitário (`agenda-item.test.tsx`) e e2e (posição do título em `e2e/agenda.spec.ts`) |
| CA2  | Um rótulo longo ("a partir das 09:00") quebra dentro da coluna e não muda a posição do título.                                                                                                                              | unitário                                                                            |
| CA3  | Na visão de hoje, cada atrasada mostra um chip com "Atrasada" e a data, com texto e contorno `--warning`, usando o `DueChip` da SPEC-92. Em outros dias, a seção não aparece, como hoje.                                    | unitário (`day-view.test.tsx`)                                                      |
| CA4  | Na semana, a seção de hoje tem o texto "Hoje" e o fio em `--rule`. No mês, a célula de hoje tem contorno em `--rule`, número em peso 700, `aria-current="date"` e nenhuma classe `bg-primary`.                              | unitário (`week-view.test.tsx`, `month-view.test.tsx`)                              |
| CA5  | A grade do mês não tem fio duplo: cada célula tem fio à direita e embaixo, e a grade tem fio em cima e à esquerda.                                                                                                          | unitário (classes) e manual                                                         |
| CA6  | Em `/eventos` e na lista do dia, "Editar" num evento que não repete abre um `dialog` com nome "Editar evento" e o formulário preenchido, e o item não vira formulário.                                                      | e2e (`e2e/events.spec.ts`)                                                          |
| CA7  | Num evento de série na lista do dia, "Editar qual?" aparece no item. "Só este", "Este e os próximos" e "Todos" abrem o `dialog` "Editar evento" com o formulário desse alcance, e salvar grava com o mesmo alcance de hoje. | e2e (teste "edita só uma ocorrência…" de `e2e/events.spec.ts`) e unitário           |
| CA8  | "Salvar" válido fecha o painel e devolve o foco a "Editar". "Cancelar" e Esc fecham sem gravar e devolvem o foco.                                                                                                           | e2e (Esc e salvar) e unitário (Cancelar)                                            |
| CA9  | Um erro ao salvar mantém o painel aberto, com a mensagem num `role="alert"`.                                                                                                                                                | unitário                                                                            |
| CA10 | "Adicionar" em "Novo evento" cria sem abrir painel. "Mais detalhes" abre o `dialog` "Novo evento" com título, dia inteiro, início e fim já preenchidos, e "Adicionar" nele cria e fecha.                                    | e2e e unitário (`event-form.test.tsx`)                                              |
| CA11 | A 360 × 740 px e a 1280 × 800 px, as visões do dia e da semana e `/eventos`, com o painel aberto, não têm rolagem horizontal.                                                                                               | e2e (`e2e/agenda.spec.ts`, `e2e/events.spec.ts`)                                    |
| CA12 | Em `/`, `/semana`, `/mes` e `/eventos`, com o painel de evento aberto e fechado, nenhum elemento tem `border-radius` nem `box-shadow`.                                                                                      | e2e (`e2e/design.spec.ts`)                                                          |
| CA13 | Criar, editar e excluir eventos simples e séries, concluir tarefas na agenda, o progresso do dia e a navegação entre períodos funcionam como antes: os testes de hoje passam, ajustados só nos localizadores do formulário. | `make test` e `make e2e`                                                            |
| CA14 | No modo escuro, a coluna de horário, o contorno de hoje e o chip âmbar usam os tokens escuros (`--rule`, `--warning` `#f5a524`).                                                                                            | manual (homologação, com o tema escuro)                                             |

## Fora de escopo

- Mudar textos de horário (`eventTimeLabel`), a ordem dos itens, os destinos da navegação ou as regras de recorrência (ADR 0012 e ADR 0013).
- Levar a pergunta "Editar qual?" ou "Excluir qual?" para dentro do painel.
- Grade de horas (linha do tempo por hora) na visão do dia ou da semana: é estrutura nova, além do redesenho.
- Editar tarefas pela agenda: hoje a agenda só conclui e reabre, e isso continua.
- O componente `Sheet` e o `DueChip`, que são da #92. Esta issue só os usa.
- As outras telas do redesenho: tarefas (#92), captura, busca e caixa de entrada (#94), login, ajustes e navegação (#95).

## Desenho técnico

**Arquivos e módulos:**

- `src/app/agenda/agenda-item.tsx`: nova disposição em duas colunas (`grid grid-cols-[12ch_1fr] gap-3`), com a coluna de horário em `font-mono tabular-nums text-muted-foreground` e `wrap-break-word`. Vale para tarefas e eventos sem edição.
- `src/app/agenda/event-agenda-item.tsx`: a mesma disposição. O modo `edit` deixa de trocar o item pelo formulário e abre o `Sheet` com o `EventForm`, e a pergunta de alcance continua no item.
- `src/app/agenda/day-view.tsx`: as atrasadas usam o `DueChip` da SPEC-92 no lugar do `timeLabel` de data. A navegação mantém o `NAV_LINK` (`outline`).
- `src/app/agenda/week-view.tsx`: seção de hoje com `border-l border-rule pl-3` e fios entre os dias. `src/app/agenda/month-view.tsx`: grade com `border-t border-l` e células com `border-r border-b`, sem `bg-primary/10` em hoje e com `outline outline-1 outline-rule -outline-offset-1` na célula de hoje.
- `src/app/(app)/eventos/event-item.tsx`: o modo `edit` abre o `Sheet` em vez de trocar o item.
- `src/app/(app)/eventos/event-form.tsx`: nova prop `initial` (título, dia inteiro, início e fim) para o painel de criação, e "Mais detalhes" em `mode="create"` abre o `Sheet` "Novo evento" em vez de expandir na linha. Envio, validação e campos não mudam.
- `src/app/(app)/eventos/event-list.tsx`: fios e faixas da nova identidade nas seções, sem mudar a troca entre próximos e passados.
- Testes: `agenda-item.test.tsx`, `day-view.test.tsx`, `week-view.test.tsx`, `month-view.test.tsx`, `event-item.test.tsx`, `event-form.test.tsx`, `event-list.test.tsx`. E2E: `e2e/agenda.spec.ts`, `e2e/events.spec.ts`, `e2e/design.spec.ts`.
- `docs/design.md`: a coluna de horário em "Cartões de tarefa e itens da agenda" e o destaque de hoje, com linha no histórico.

**Dados:** nenhum. Sem migração.

**Interfaces:**

- `EventForm` ganha `initial?: { title: string; allDay: boolean; startDate: string; startTime: string; endDate: string; endTime: string }`, usada só em `mode="create"`.
- Reusa `Sheet({ open, onOpenChange, title, children })` e `DueChip({ dueDate, dueTime, today, completed })` da SPEC-92.

**Decisões:**

- **Edição e criação de eventos em painel** (recomendação da triagem, ajustada): o mesmo painel da #92 em `/eventos` e na lista do dia, com o mesmo `EventForm`. A criação mantém o formulário em linha, e só "Mais detalhes" abre o painel, como na SPEC-92. A triagem pôs a escolha do alcance da série "dentro do painel". A spec a mantém no item, como está hoje, porque a issue não muda fluxos, e a pergunta é anterior ao formulário. Alternativa descartada: manter a edição em linha só nos eventos, o que deixaria dois padrões de edição no app.
- **Horários alinhados** (recomendação da triagem): coluna fixa de 12 caracteres em `font-mono` com `tabular-nums`, antes do título, nas listas do dia, da semana e das atrasadas. 12 caracteres cabem "09:00–10:00" (11) e "Dia inteiro" (11) numa linha, e os rótulos maiores quebram. Isso porque o corpo da issue pede horários alinhados, e o `docs/design.md` define a mono e o horário antes do título. Alternativa descartada: só trocar a fonte, sem a coluna. Também descartada: encurtar os rótulos, o que mudaria textos fora do escopo.
- **Atrasadas na visão de hoje** (recomendação da triagem): o `DueChip` da SPEC-92, em `--warning`, com "Atrasada". Fonte: o `docs/design.md` (Chips e filtros) e a ADR 0018. Alternativa descartada: seção sem marca visual.
- **Dia de hoje na semana e no mês** (recomendação da triagem): fio em `--rule` e número em peso 700, sem o `bg-primary/10`, com o `aria-current` mantido. Isso porque o `docs/design.md` (Profundidade) diz que o contorno de destaque usa `--rule` e reserva o vermelho para marca e erro. Alternativa descartada: manter o fundo tingido.
- **Grade do mês** (recomendação da triagem): fios de 1 px em `--border`, sem fio duplo, pela seção "Profundidade" do `docs/design.md`. O `outline` na célula de hoje evita mudar o tamanho da célula. Alternativa descartada: `border` em toda célula, que dobra o fio entre vizinhas.
- **Navegação** (recomendação da triagem): botões `outline`, com os mesmos textos e destinos, pela seção "Botões" do `docs/design.md`.

**Fontes da documentação:**

- `@base-ui/react` 1.9.0: `node_modules/@base-ui/react/docs/react/components/drawer.md`, pelo `Sheet` da SPEC-92.
- Tailwind CSS 4.3.3: não verificada (classes `grid-cols-[12ch_1fr]`, `outline-rule` e `-outline-offset-1` seguem o uso de valores arbitrários e de cores de tema já presente no projeto).
- `gh` 2.103.3: nenhum comando no desenho técnico.

**ADR:** nenhum.

## Testes

- **Unitários (`make test`):**
  - `agenda-item.test.tsx`: a coluna de horário com `font-mono` e `tabular-nums`, o rótulo longo dentro dela e o título na segunda coluna (CA1, CA2).
  - `day-view.test.tsx`: as atrasadas com o chip "Atrasada" em `text-warning` (CA3).
  - `week-view.test.tsx` e `month-view.test.tsx`: o destaque de hoje, a ausência de `bg-primary` e os fios da grade (CA4, CA5).
  - `event-item.test.tsx` e um teste do `event-agenda-item`: "Editar" abre o `dialog` "Editar evento"; o alcance escolhido chega ao formulário; o erro fica no painel; "Cancelar" fecha (CA6, CA7, CA8, CA9).
  - `event-form.test.tsx`: "Mais detalhes" abre o painel "Novo evento" com os valores já preenchidos (CA10).
- **Ponta a ponta (`make e2e`):**
  - `e2e/events.spec.ts`: editar pelo painel em `/eventos` e na visão do dia, inclusive "Só este"; Esc fecha e devolve o foco; sem rolagem horizontal com o painel aberto (CA6 a CA8, CA11, CA13).
  - `e2e/agenda.spec.ts`: títulos alinhados entre um item com hora e um sem hora; sem rolagem horizontal no dia e na semana (CA1, CA11, CA13).
  - `e2e/design.spec.ts`: `/eventos` com o painel aberto, além das páginas que já confere (CA12).
- **Manual:** modo escuro na homologação (CA14) e a grade do mês no celular (CA5).

## Passos de produção

nenhum

## Riscos e dúvidas

- **Ordem com a #92:** esta issue usa o `Sheet` e o `DueChip` da SPEC-92. Se a #93 for implementada antes, ela precisa criar os dois com a interface da SPEC-92, e a #92 passa a usá-los.
- **Localizadores dos testes ponta a ponta:** os testes de eventos localizam o formulário de edição dentro do item (`listitem` com "Salvar") e precisam passar a localizar o `dialog`.
- **Coluna de 12 caracteres no celular:** a 360 px, a coluna tira cerca de 100 px do título. Se os títulos ficarem estreitos demais, a coluna pode cair para 6 caracteres abaixo de 768 px, com o rótulo quebrando em duas linhas.
- **Tamanho:** cinco telas e dois pontos de edição fecham no G da triagem. Se passar, a parte de `/eventos` (CA6 e CA10 em `/eventos`) pode virar uma issue separada.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
