# SPEC-131: Ordenar tarefas por data e hora e mostrar a visão do mês no menu

**Issue:** #131 · **PRD:** F8, F24 (e F2, F6) · **Fonte do escopo:** — · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-26

## Contexto

A visão do mês (`/mes`, F8) só é alcançada pelo seletor `Dia | Semana | Mês` da agenda: o menu principal (SPEC-24, SPEC-112) não tem o item. Em `/tarefas`, a SPEC-125 trocou a hora pela posição manual dentro de cada dia, e a SPEC-128 estendeu essa regra às outras telas: a hora não ordena mais nada. Quem quer voltar a ver o dia pela hora precisa arrastar tarefa por tarefa. Esta issue põe "Mês" no menu e cria um botão que grava, uma vez, a ordem por data e hora na posição manual.

A branch `feat/131-ordenar-data-hora` (PR #132) já tem uma implementação, feita antes de a issue entrar na fábrica. Ela é o ponto de partida: a implementação confere cada CA abaixo contra ela e completa o que falta (teste e2e do botão, telas, nota na SPEC-128).

## Objetivo

O menu mostra "Mês" logo depois de "Semana", e o botão "Ordenar por data/hora" de `/tarefas` grava a ordem das tarefas abertas por data e hora, com as sem hora no fim de cada dia.

## Comportamento esperado

**Menu:**

- `NAV_ITEMS` passa a ter 7 itens, nesta ordem: `Hoje`, `Semana`, `Mês` (`/mes`, ícone `CalendarRange`), `Tarefas`, `Eventos`, `Buscar`, `Ajustes`.
- No computador, a barra lateral mostra os 7 links e o botão `Sair` na base, como hoje.
- No celular, a barra inferior passa a `grid-cols-7`, com o rótulo `Mês`, sem o botão `Sair`, e cada link com alvo de pelo menos 44 × 44 px na largura de 360 px.
- O item `Mês` fica destacado (`aria-current="page"`, fundo `--nav-active`) em `/mes`, com ou sem `?dia=`, pela mesma regra dos outros itens.

**Botão "Ordenar por data/hora" em `/tarefas`:**

1. O botão (variante `outline`, tamanho `sm`, ícone `ArrowDownWideNarrow`) fica na barra de controles, à esquerda do botão de listas (`ListManager`), visível em todos os filtros e também com a lista vazia.
2. Ao clicar, o servidor reordena, num grupo por vencimento (`dueDate`), todas as tarefas abertas e não excluídas do usuário que têm data, inclusive as atrasadas e as escondidas pelo filtro por lista ativo.
3. Dentro de cada grupo: as tarefas com hora vêm primeiro, da hora menor para a maior (`00:00` é a menor); as sem hora vêm depois. Entre tarefas com a mesma hora, e entre as sem hora, vale a ordem manual que já tinham (posição e depois criação).
4. A ordem nova é gravada em `task.position`, de 0 a n−1 em cada grupo, só nas tarefas que mudam de posição. `updated_at` não muda.
5. A lista recarrega já na ordem nova. Como a ordem fica na posição manual, ela vale no arrasto seguinte e em Hoje, Semana, Mês, atrasadas e Busca (SPEC-128).
6. Não mudam: as tarefas sem data, as concluídas, as excluídas e as de outro usuário.
7. Enquanto a ordenação roda, o botão fica desabilitado. Um segundo clique logo depois do primeiro não muda nada (a ordenação já ordenada não grava nenhuma posição).
8. Se a ordenação falhar (erro do servidor, rede, sessão expirada), aparece acima das tarefas abertas a mensagem `Não foi possível ordenar as tarefas.` com `role="alert"`, e nenhuma posição muda. A mensagem some no próximo clique no botão ou no próximo arrasto.
9. Sem confirmação e sem desfazer.
10. Tarefa criada depois, ou que ganha data nova, continua entrando no fim do grupo (SPEC-125): o botão não liga um modo permanente.

| Situação                                          | Resultado                                             |
| ------------------------------------------------- | ----------------------------------------------------- |
| Nenhuma tarefa aberta com data                    | Nada é gravado, a lista continua igual, sem mensagem. |
| Grupo com uma tarefa só                           | A posição vira 0 se ainda não for; nada visível muda. |
| Grupo só com tarefas sem hora                     | A ordem manual fica como está.                        |
| Tarefa arrastada das 15:00 para cima da das 08:00 | Depois do clique, a das 08:00 volta para cima.        |

## Telas

### tarefas

**Rota:** /tarefas

**O que aparece:**

- O título `Tarefas`, o filtro por lista e, à direita, o botão `Ordenar por data/hora` seguido do botão de listas.
- O formulário de nova tarefa e a lista das abertas, agrupadas por data, com a alça de arrastar.
- A mensagem de erro, quando houver, acima das tarefas abertas.

**Ações:**

- Clicar em `Ordenar por data/hora` → as abertas ficam por data e hora, e a ordem é gravada.
- A ordenação falha → aparece `Não foi possível ordenar as tarefas.`.

**Estados:**

| Estado     | Como chegar                                                                                                         | Captura                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| padrao     | Três tarefas no mesmo dia futuro, criadas nesta ordem: uma às 15:00, uma sem hora e uma às 08:00, mais uma sem data | sim                            |
| ordenada   | O estado `padrao` depois do clique no botão: 08:00, 15:00, sem hora, e a sem data no fim                            | sim                            |
| erro       | O estado `padrao` com o POST da action interceptado pelo `page.route` e abortado, depois do clique                  | sim                            |
| carregando | O clique, antes de a action responder                                                                               | não — dura menos que a captura |

**Referência:** nenhuma

### menu

**Rota:** /mes

**O que aparece:**

- A barra lateral (computador) ou a barra inferior (celular) com os 7 itens, `Mês` logo depois de `Semana`, e `Mês` destacado como página atual.

**Ações:**

- Tocar em `Mês` → abre `/mes`.

**Estados:**

| Estado | Como chegar         | Captura |
| ------ | ------------------- | ------- |
| padrao | Abrir `/mes` logado | sim     |

**Referência:** nenhuma

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                | Verificação                                                      |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| CA1  | O `AppNav` mostra os 7 links na ordem `Hoje`, `Semana`, `Mês`, `Tarefas`, `Eventos`, `Buscar`, `Ajustes`, com `Mês` apontando para `/mes`, a lista com `grid-cols-7` e `Sair` oculto no celular.                                                                        | unitário (`app-nav.test.tsx`)                                    |
| CA2  | Com o caminho `/mes` (e `/mes?dia=2099-08-20`), o link `Mês` tem `aria-current="page"` e nenhum outro tem.                                                                                                                                                              | unitário (`app-nav.test.tsx`)                                    |
| CA3  | No celular (360 × 740), a barra inferior tem 7 links visíveis, sem `Sair`, cada um com pelo menos 44 × 44 px; tocar em `Mês` abre `/mes`. No computador, a barra lateral mostra `Mês` logo depois de `Semana`.                                                          | e2e (`responsive.spec.ts`)                                       |
| CA4  | `/tarefas` mostra o botão `Ordenar por data/hora` antes do botão de listas, também com a lista vazia e com um filtro por lista ativo.                                                                                                                                   | unitário (`task-list.test.tsx`)                                  |
| CA5  | `sortTasksByDueTime` deixa cada dia com as tarefas com hora pela hora crescente e as sem hora no fim; empates de hora e as sem hora seguem a ordem manual anterior; uma tarefa às `00:00` vem antes de uma às `08:00`.                                                  | unitário (`service.db.test.ts`)                                  |
| CA6  | `sortTasksByDueTime` ordena também as atrasadas e as tarefas de todas as listas, e não muda a posição das sem data, concluídas, excluídas e de outro usuário.                                                                                                           | unitário (`service.db.test.ts`)                                  |
| CA7  | `sortTasksByDueTime` não muda `updated_at` e grava só as tarefas que mudam de posição; uma segunda chamada seguida devolve 0.                                                                                                                                           | unitário (`service.db.test.ts`)                                  |
| CA8  | Depois de ordenar, uma tarefa criada no mesmo dia, com qualquer hora, entra no fim do dia.                                                                                                                                                                              | unitário (`service.db.test.ts`)                                  |
| CA9  | Se a action devolver erro ou lançar exceção, aparece `Não foi possível ordenar as tarefas.` com `role="alert"`; o botão fica desabilitado enquanto a action roda.                                                                                                       | unitário (`task-list.test.tsx`)                                  |
| CA10 | Em `/tarefas`, a pessoa cria no mesmo dia uma tarefa às 15:00, uma sem hora e uma às 08:00, clica em `Ordenar por data/hora` e vê 08:00, 15:00, sem hora; a ordem continua ao recarregar e aparece igual na visão do dia (`/?dia=<data>`) e no mês (`/mes?dia=<data>`). | e2e (`tasks.spec.ts`)                                            |
| CA11 | Depois de ordenar (CA10), arrastar a tarefa sem hora para o topo pelo teclado a deixa no topo, e ela continua lá ao recarregar.                                                                                                                                         | e2e (`tasks.spec.ts`)                                            |
| CA12 | Com um filtro por lista ativo que esconde uma tarefa do dia, clicar no botão também ordena a escondida: na visão `Todas`, o dia aparece inteiro por hora.                                                                                                               | e2e (`tasks.spec.ts`)                                            |
| CA13 | Duplo envio: dois cliques seguidos no botão deixam a mesma ordem do CA10, sem mensagem de erro.                                                                                                                                                                         | e2e (`tasks.spec.ts`)                                            |
| CA14 | Sessão expirada: com os cookies apagados depois de abrir `/tarefas`, o clique mostra `Não foi possível ordenar as tarefas.` e, depois de entrar de novo, a ordem das tarefas é a de antes do clique.                                                                    | e2e (`tasks.spec.ts`)                                            |
| CA15 | Sessão ausente: abrir `/mes` sem login leva para `/login`.                                                                                                                                                                                                              | e2e (`agenda.spec.ts`, teste existente "/mes leva para o login") |
| CA16 | `make screenshots` grava os pares `celular` e `computador` de `tarefas--padrao`, `tarefas--ordenada`, `tarefas--erro` e `menu--padrao`.                                                                                                                                 | e2e (`make screenshots`)                                         |
| CA17 | A SPEC-128 ganha a nota de que a #131 cria a única exceção (o botão), a SPEC-112 registra os 7 links e o `docs/design.md` cita 7 colunas com `Mês`.                                                                                                                     | manual (leitura do diff)                                         |

**Casos adversariais não aplicáveis:** ID de outro usuário na URL ou na API — a action não recebe nenhum ID, só usa a sessão; o isolamento entre usuários é conferido no CA6; entrada vazia ou inválida — o botão não envia dado digitado; abuso de limite — o fluxo não tem regra com limite de tamanho, quantidade ou frequência.

## Fora de escopo

- Desfazer a ordenação ou pedir confirmação antes.
- Um modo de ordenação permanente por hora.
- Ordenar as tarefas sem data (não têm hora útil) ou as concluídas.
- Botão de ordenar em outras telas (Hoje, Semana, Mês, Busca).
- Mudar a API de leitura: ela continua sem `position` (ADR 0016).
- Recolher a barra lateral ou rever o layout da barra do celular para telas menores que 360 px.

## Desenho técnico

**Arquivos e módulos** (já na branch, a conferir):

- `src/components/app-nav-items.ts`: item `Mês` com `CalendarRange` e `"/mes"` em `NavHref`.
- `src/components/app-nav.tsx`: `grid-cols-7`.
- `src/lib/tasks/service.ts`: `sortTasksByDueTime(userId): Promise<number>`, numa transação com `SELECT … FOR UPDATE` das abertas com data, agrupadas por `dueDate`, `sort` estável por `compareDueTime` e `UPDATE` só das posições que mudam.
- `src/lib/tasks/schema.ts`: `SORT_ERROR`.
- `src/app/actions/tasks.ts`: action `sortTasksByDueTime()`, com `requireSession` e `refresh()`.
- `src/app/(app)/tarefas/task-list.tsx`: o botão, `isPending` e a mensagem compartilhada com o erro do arrasto (`orderError`).
- `docs/design.md` e `specs/SPEC-112.md`: 7 colunas (já na branch).

**A completar:**

- `specs/SPEC-128.md`: nota no histórico e em "Comportamento esperado" de que a #131 cria o botão como única exceção à regra "a hora não ordena tarefas".
- `src/lib/tasks/service.db.test.ts`: casos de CA5 a CA8 que faltam (`00:00`, atrasadas, listas, `updated_at`, tarefa nova depois de ordenar).
- `src/app/(app)/tarefas/task-list.test.tsx`: CA4 e o botão desabilitado e a exceção do CA9.
- `src/components/app-nav.test.tsx`: CA2.
- `e2e/responsive.spec.ts`: tocar em `Mês` e a ordem no computador (CA3).
- `e2e/tasks.spec.ts`: CA10 a CA14.
- Telas: alvo `screenshots` no `Makefile`, `playwright.telas.config.ts`, `e2e/telas/tarefas.spec.ts` e `e2e/telas/menu.spec.ts`, `testIgnore: "**/telas/**"` no `playwright.config.ts` e `screenshots/` no `.gitignore`, pelo modelo do guia de telas da fábrica. O projeto ainda não tem o alvo.

**Dados:** nenhuma coluna nem migração; usa `task.position` da SPEC-125.

**Interfaces:**

- `sortTasksByDueTime(userId: string): Promise<number>` no serviço: devolve quantas posições mudaram.
- Server Action `sortTasksByDueTime(): Promise<ActionResult<null>>`: sem entrada; sem sessão, lança `Não autenticado`, e o cliente mostra `SORT_ERROR`.

**Decisões:**

- O botão ordena todas as tarefas abertas com data, inclusive as atrasadas e as escondidas pelo filtro por lista — a SPEC-125 define o grupo de ordem por usuário, não por lista, e a issue pede para ordenar "as tarefas abertas" (recomendação da triagem). Alternativa descartada: ordenar só as visíveis.
- A ordenação acontece uma vez, no clique, e tarefa nova continua entrando no fim do dia — a issue grava a ordem na posição manual, e a SPEC-125 define essa posição de entrada (recomendação da triagem). Alternativa descartada: um modo de ordenação permanente.
- O clique ordena direto, sem diálogo nem desfazer — o critério da issue diz "Ao clicar, as tarefas abertas ficam por data crescente" (recomendação da triagem). Alternativa descartada: pedir confirmação antes.
- A ordenação não renova `updated_at` — a SPEC-125 decidiu o mesmo para a reordenação manual, porque a posição não sai na API (ADR 0016) (recomendação da triagem). Alternativa descartada: renovar nas tarefas que mudam de posição.
- A SPEC-112 e a SPEC-128 ganham nota de que a #131 as altera, e o `docs/design.md` cita 7 colunas — a SPEC-128 fez o mesmo com a SPEC-125 (recomendação da triagem). Alternativa descartada: registrar só na SPEC-131.
- Ordenação no servidor, sem resultado otimista no cliente — a ordem depende de tarefas escondidas pelo filtro, que o cliente não tem. Alternativa descartada: ordenar no cliente com `useOptimistic`, como o arrasto.
- O erro do arrasto e o da ordenação usam a mesma mensagem na mesma posição (`orderError`) — as duas ações mexem na mesma ordem, e uma mensagem só evita duas `role="alert"` ao mesmo tempo. Alternativa descartada: um estado de erro por ação.

**Fontes da documentação:**

- next 16.4.6 — `node_modules/next/dist/docs/` (Server Actions e `refresh` de `next/cache`, já usados pela `reorderTask`).
- drizzle-orm 0.45.4 — não verificada (`transaction` e `.for("update")` já usados no `reorderTask` do projeto).
- lucide-react 1.62.0 — não verificada (ícones `CalendarRange` e `ArrowDownWideNarrow`, já importados na branch e com o `typecheck` verde no CI).
- @playwright/test 1.64.1 — não verificada (`page.route` para o estado `erro` e `context.clearCookies` para o CA14).

**ADR:** nenhum.

## Testes

- `make test`: `service.db.test.ts` (CA5 a CA8, contra o Postgres), `task-list.test.tsx` (CA4, CA9), `app-nav.test.tsx` (CA1, CA2).
- `make e2e`: `responsive.spec.ts` (CA3), `tasks.spec.ts` (CA10 a CA14), `agenda.spec.ts` (CA15, teste existente). Cada teste usa datas próprias no futuro distante (`2099-…`), como os testes da SPEC-125, para não colidir com outros.
- `make screenshots` (CA16), com relógio fixo e os dados das tabelas de estados.
- `make lint`.

## Passos de produção

nenhum

## Riscos e dúvidas

- O botão apaga a ordem arrastada à mão entre tarefas com horas diferentes, sem desfazer; está registrado na decisão de não pedir confirmação.
- Na largura de 360 px, 7 colunas deixam cada alvo perto do mínimo de 44 px; telas mais estreitas podem ficar abaixo, fora do escopo.
- O alvo `make screenshots` é novo no projeto e precisa entrar no CI pelo guia da fábrica; se não rodar na etapa, fica pendente para o CI.

## Histórico

- 2026-11-26: criação, tomando a branch do PR #132 como ponto de partida.
- 2026-11-26: aprovada na issue #131.
