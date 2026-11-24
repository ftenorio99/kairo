# SPEC-125: Reordenar tarefas arrastando

**Issue:** #125 · **PRD:** F24 · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-24

## Contexto

A F24 do PRD (desejável, marco M9, item 29 do fatiamento) pede mudar a ordem das tarefas arrastando. Hoje as tarefas abertas de `/tarefas` saem sempre na ordem por vencimento, hora (sem hora antes) e criação (`selectTasks` em `src/lib/tasks/service.ts`), e a pessoa não consegue dizer qual tarefa do dia vem primeiro. O usuário respondeu na issue que segue as recomendações da triagem: a data continua mandando, a ordem manual vale só em `/tarefas`, e tarefa nova ou com data nova entra no fim do grupo.

## Objetivo

Em `/tarefas`, a pessoa arrasta uma tarefa aberta para outra posição entre as tarefas do mesmo vencimento (ou entre as sem data), com o mouse, o toque ou o teclado, e a nova ordem fica salva e volta igual ao recarregar.

## Comportamento esperado

**Grupo:** as tarefas abertas e não excluídas do usuário com o mesmo `dueDate` formam um grupo; as tarefas sem data formam outro grupo. O grupo é do usuário inteiro, não da lista: o filtro por lista só esconde parte dele.

**Ordem em `/tarefas` (abertas):** por vencimento (sem data por último), depois pela posição manual dentro do grupo, depois pela criação. A hora deixa de ordenar dentro do dia em `/tarefas`: a posição manual passa por cima dela. As concluídas continuam pela conclusão mais recente.

**Arrastar:**

1. Cada tarefa aberta cujo grupo tem 2 ou mais tarefas visíveis na tela mostra uma alça de arrastar (ícone `GripVertical` da `lucide-react`) à esquerda do checkbox: um botão com o nome acessível `Reordenar <título>`. Tarefa sozinha no grupo visível e tarefa concluída não têm alça.
2. O arrasto só começa pela alça. No mouse, ao mover o ponteiro com o botão apertado; no toque, depois de segurar a alça por 250 ms (o resto do cartão continua rolando a página normalmente).
3. Pelo teclado: com o foco na alça, Espaço ou Enter pega a tarefa, as setas para cima e para baixo a movem, Espaço ou Enter solta e Esc cancela, voltando à posição de antes.
4. A tarefa só se move entre as do seu grupo. Soltar sobre outro grupo, ou fora da lista, não muda nada: a tarefa volta para onde estava e nada é salvo.
5. Ao soltar numa posição nova, a lista já aparece na ordem nova (otimista) e a ordem é salva. Se o salvamento falhar, a lista volta à ordem de antes e aparece, acima das tarefas abertas, a mensagem `Não foi possível salvar a nova ordem.` com `role="alert"`.
6. Soltar na mesma posição de onde saiu não salva nada.

**Com o filtro por lista ativo** (`?lista=<id>`, `sem-lista` ou `entrada`), arrastar reordena entre as tarefas visíveis; as tarefas escondidas do mesmo grupo mantêm a ordem relativa entre si, e a tarefa movida fica imediatamente antes (ou depois) da tarefa visível sobre a qual foi solta também na visão "Todas".

**Entrada no grupo (fim do grupo):**

| Situação                                                                                              | Posição                                    |
| ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Tarefa criada (formulário, captura rápida, frase interpretada, qualquer caminho que use `createTask`) | fim do grupo do seu vencimento             |
| Edição que muda a data (inclusive tirar ou pôr a data)                                                | fim do grupo da nova data                  |
| Edição que mantém a data (título, hora, lista, repetição, lembretes)                                  | mantém a posição                           |
| Próxima tarefa de uma série recorrente, criada ao concluir                                            | fim do grupo da nova data                  |
| Tarefa reaberta                                                                                       | fim do grupo do seu vencimento             |
| Tarefa concluída ou excluída                                                                          | sai do grupo; as outras não mudam de ordem |

**Onde a ordem manual não vale (substituído pela SPEC-128, que a aplica na agenda, nas atrasadas e na busca; a API segue como está):** a agenda (hoje, semana, mês), as atrasadas da agenda, a busca e a API de leitura continuam exatamente na ordem atual.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                            | Verificação                                                  |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| CA1  | Depois da migração, a ordem das tarefas abertas em `/tarefas` é igual à de antes (vencimento, hora com sem-hora antes, criação), para tarefas com e sem data e com e sem hora.                                                                                                                      | unitário (teste de banco do serviço com a migração aplicada) |
| CA2  | Arrastar com o mouse uma tarefa pela alça para outra posição do mesmo grupo muda a ordem na tela, e a ordem nova continua igual depois de recarregar a página.                                                                                                                                      | e2e                                                          |
| CA3  | Pelo teclado (foco na alça, Espaço, seta para baixo, Espaço) a tarefa desce uma posição e a ordem fica salva ao recarregar; Esc durante o movimento devolve a tarefa à posição original sem salvar.                                                                                                 | e2e                                                          |
| CA4  | No toque, segurar a alça por 250 ms e arrastar reordena; deslizar o dedo fora da alça rola a página e não inicia o arrasto.                                                                                                                                                                         | manual (celular ou emulação de toque do navegador)           |
| CA5  | A alça aparece só em tarefas abertas cujo grupo visível tem 2 ou mais tarefas; não aparece em tarefa concluída nem em tarefa sozinha no seu grupo visível.                                                                                                                                          | unitário (componente)                                        |
| CA6  | Soltar uma tarefa sobre outro grupo (outra data, ou o grupo sem data) não muda a ordem nem a data, e nenhuma chamada de salvar é feita; o serviço recusa um pedido que mova uma tarefa para junto de uma tarefa de outro grupo, concluída, excluída ou de outro usuário, sem mudar nenhuma posição. | unitário (serviço e componente)                              |
| CA7  | Dentro do mesmo dia, uma tarefa com hora pode ficar acima de uma sem hora ou de uma com hora mais cedo, e essa ordem é mantida ao recarregar.                                                                                                                                                       | unitário (serviço)                                           |
| CA8  | Com o filtro de uma lista ativo, mover a tarefa A para logo depois da visível B a deixa logo depois de B também na visão "Todas", e as tarefas de outras listas do mesmo grupo mantêm a ordem relativa entre si.                                                                                    | unitário (serviço)                                           |
| CA9  | Tarefa nova entra no fim do grupo do seu vencimento (inclusive no grupo sem data), não importando a hora.                                                                                                                                                                                           | unitário (serviço)                                           |
| CA10 | Editar a data de uma tarefa a põe no fim do grupo da nova data (inclusive ao tirar a data, indo para o fim das sem data); editar só a hora, o título, a lista, a repetição ou os lembretes mantém a posição; salvar a mesma data de antes mantém a posição.                                         | unitário (serviço)                                           |
| CA11 | Concluir uma tarefa recorrente põe a próxima da série no fim do grupo da nova data; reabrir uma tarefa a põe no fim do grupo do seu vencimento.                                                                                                                                                     | unitário (serviço)                                           |
| CA12 | Se a action de reordenar devolver erro ou lançar exceção, a lista volta à ordem anterior e aparece `Não foi possível salvar a nova ordem.` com `role="alert"`.                                                                                                                                      | unitário (componente)                                        |
| CA13 | Soltar a tarefa na mesma posição de onde saiu não chama a action.                                                                                                                                                                                                                                   | unitário (componente)                                        |
| CA14 | _(substituído pela SPEC-128)_ A agenda (`listTasksInRange`, `listOverdueTasks`), a busca (`searchTasks`) e a API de leitura mantêm a ordem atual mesmo depois de uma reordenação manual que contrarie a hora.                                                                                       | unitário (serviço)                                           |
| CA15 | Reordenar não muda o `updatedAt` de nenhuma tarefa, e a action de reordenar exige sessão e só mexe nas tarefas do usuário logado.                                                                                                                                                                   | unitário (serviço e action)                                  |

## Fora de escopo

- Ordem manual na agenda, nas atrasadas, na busca ou na API (exposição de `position` no JSON da API).
- Reordenar tarefas concluídas e reordenar listas.
- Mover uma tarefa para outro dia arrastando (mudar a data pelo arrasto).
- Cabeçalhos visuais separando os grupos por data.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/tasks-schema.ts`: coluna `position`.
- `drizzle/0014_task_position.sql` (gerado por `pnpm db:generate`, com o `UPDATE` de preenchimento acrescentado à mão) e `drizzle/meta/`.
- `src/lib/tasks/service.ts`: `selectTasks` ganha a escolha da ordem; `listTasks` usa a ordem manual e `searchTasks` a ordem atual; `createTask`, `updateTask`, `completeTaskWithNext` e `reopenTask` calculam a posição de entrada; nova `reorderTask`.
- `src/lib/tasks/schema.ts`: schema zod `reorderTaskSchema`.
- `src/app/actions/tasks.ts`: nova Server Action `reorderTask`, no padrão das outras (sessão, validação, `ActionResult`, revalidação de `/tarefas`).
- `src/app/(app)/tarefas/task-list.tsx`: `DragDropProvider` em volta das abertas, estado otimista da ordem, mensagem de erro.
- `src/app/(app)/tarefas/task-item.tsx`: alça de arrastar e `useSortable` (ou um componente filho só para as abertas).
- Testes: `src/lib/tasks/service.db.test.ts`, `src/app/actions/tasks.test.ts`, `src/app/(app)/tarefas/task-list.test.tsx`, `src/app/(app)/tarefas/task-item.test.tsx`, `e2e/tasks.spec.ts`.
- `package.json` e `pnpm-lock.yaml`: `@dnd-kit/react` e `@dnd-kit/dom` (para configurar o `PointerSensor`).
- Visual segue o `docs/design.md` existente (sem alteração): alça com `text-muted-foreground`, foco com o anel `ring` padrão, alvo de toque de pelo menos 44×44 px.

**Dados:**

- `task.position integer not null default 0`.
- Migração: depois do `ADD COLUMN`, preencher a posição das tarefas não excluídas e abertas com `row_number() over (partition by user_id, due_date order by due_time asc nulls first, created_at asc) - 1`, o que reproduz a ordem atual (CA1). Concluídas e excluídas ficam com 0 (não entram em grupo; recebem a posição ao reabrir).
- Sem índice novo: o grupo é buscado por `user_id` e `due_date`, já cobertos por `task_user_due_date_idx`.
- Posição de entrada: `coalesce(max(position), -1) + 1` entre as tarefas abertas e não excluídas do usuário com `due_date is not distinct from <data>`, calculada na mesma transação da escrita.

**Interfaces:**

- `reorderTask(userId: string, input: { id: string; targetId: string; placement: "before" | "after" }): Promise<boolean>` no serviço. Numa transação: trava com `select … for update` as tarefas abertas e não excluídas do usuário no grupo da tarefa `id`; se `id` ou `targetId` não estiver nesse conjunto (outro grupo, concluída, excluída, de outro usuário, inexistente) ou `id === targetId`, devolve `false` sem escrever. Senão, tira `id` da ordem atual do grupo (posição, criação), põe antes ou depois de `targetId` e grava as posições 0…n-1 só nas linhas que mudaram, sem renovar `updated_at`. Devolve `true`.
- Server Action `reorderTask(input)` → `ActionResult<null>`; `false` do serviço vira `{ ok: false, errors: { id: ["Não foi possível salvar a nova ordem."] } }`.
- Cliente: ao soltar no índice novo `i` do grupo visível, envia `placement: "after"` com o `targetId` da tarefa visível em `i - 1`, ou, se `i === 0`, `placement: "before"` com a tarefa que ficou em `1`.
- `selectTasks(where, status, order: "manual" | "due")`: `"manual"` ordena por `due_date asc nulls last, position asc, created_at asc`; `"due"` mantém a ordem de hoje.

**Decisões:**

- Convivência com a data: a data continua mandando e arrastar só reordena dentro do mesmo vencimento, e as sem data entre si (recomendação da triagem) — mexe pouco na ordem que já existe. Alternativa descartada: ordem totalmente manual, que apagaria a ordem por data em `/tarefas`.
- A ordem manual vale só em `/tarefas`, inclusive com o filtro por lista ativo; agenda, atrasadas e busca ficam na ordem atual (recomendação da triagem). Alternativa descartada: a agenda também respeitar a ordem arrastada.
- Tarefa nova e tarefa cuja data muda entram no fim do grupo (recomendação da triagem). Alternativa descartada: entrar no topo.
- Dentro do dia, a posição manual passa por cima da hora — senão quase nada seria arrastável, porque o arrasto só valeria entre tarefas com a mesma data e a mesma hora. Consequência: uma tarefa nova das 08:00 entra no fim do dia, abaixo de uma das 15:00, até ser arrastada. Alternativa descartada: arrastar só entre tarefas com mesma data e hora.
- Tarefa reaberta entra no fim do grupo, como uma tarefa que chega ao grupo — a posição antiga pode colidir com a ordem atual do grupo. Alternativa descartada: voltar à posição antiga.
- O grupo é do usuário, não da lista, e o servidor reordena relativo a uma tarefa alvo — assim uma só ordem serve para "Todas" e para cada filtro. Alternativa descartada: uma posição por lista, que exigiria outra coluna e não diria a ordem em "Todas".
- Posição inteira renumerada no grupo a cada movimento — os grupos são pequenos (tarefas de um dia), e inteiros são simples de testar. Alternativa descartada: posições fracionárias ou "lexorank", que evitam renumerar mas trazem perda de precisão e mais código.
- Reordenar não renova `updated_at`, uma exceção ao ADR 0004 — a posição não sai na API, e renovar marcaria todas as tarefas do grupo como alteradas para os clientes que sincronizam com `since` (ADR 0016). Alternativa descartada: renovar, seguindo o ADR à risca.
- Biblioteca `@dnd-kit/react` 0.5.x, versão fixada sem `^` — mantida ativamente, traz `PointerSensor` (mouse e toque com atraso) e `KeyboardSensor` por padrão, anúncios de acessibilidade e `group`/`accept` para restringir o arrasto ao grupo; React 19 está nos peers. Alternativas descartadas: `@dnd-kit/core` 6.3.1 + `@dnd-kit/sortable` 10.0.0 (estáveis, mas sem release desde 2024) e arrasto nativo do HTML5 (não funciona com toque no celular e não tem teclado).

**Fontes da documentação:**

- @dnd-kit/react 0.5.3 (`npm view @dnd-kit/react`, peers `react ^18 || ^19`) — Context7 `/websites/dndkit` (useSortable com `handleRef`, `group`, `accept`; `onDragEnd` com `isSortable`/`initialIndex`/`index`; sensores padrão `PointerSensor` com 250 ms no toque e `KeyboardSensor`; plugin `Accessibility`). Versão não confirmada: o Context7 não traz a doc por versão; o ID versionado disponível era 0.1.21.
- @dnd-kit/core 6.3.1 e @dnd-kit/sortable 10.0.0 — `npm view` (data da última publicação), só para a comparação.
- drizzle-orm ^0.45.4 / drizzle-kit ^0.31.11 — não verificada (uso igual ao das migrações existentes, como `drizzle/0013_api_token_scope.sql`).
- gh 2.105.0 — nenhum comando do `gh` no desenho técnico.

**ADR:** nenhum (a ordem manual e a biblioteca de arrastar só afetam `/tarefas`).

## Testes

- `src/lib/tasks/service.db.test.ts` (banco de teste): CA1 (aplica as tarefas com a ordem antiga e confere `listTasks` igual; o preenchimento da migração é conferido rodando o mesmo `UPDATE` sobre linhas com `position` 0), CA6, CA7, CA8, CA9, CA10, CA11, CA14 e CA15 (o `updatedAt` antes e depois de `reorderTask`; tarefa de outro usuário).
- `src/app/actions/tasks.test.ts`: CA15 (sem sessão, a action não chama o serviço; erro do serviço vira `ActionResult` com a mensagem).
- `src/app/(app)/tarefas/task-item.test.tsx` e `task-list.test.tsx`: CA5 (alça presente ou ausente), CA12 (action simulada com erro e com exceção: ordem volta e o alerta aparece), CA13 e a parte de componente do CA6 (simulando o `onDragEnd` com o mesmo índice e com outro grupo).
- `e2e/tasks.spec.ts`: CA2 (cria três tarefas com a mesma data distante, arrasta a terceira para o topo com o mouse, recarrega e confere a ordem) e CA3 (teclado e Esc).
- CA4 manual: na preview do PR, no celular, segurar a alça e arrastar; rolar a lista tocando fora da alça.
- Comandos: `make test`, `make lint`, `make e2e`.

## Passos de produção

- A migração `0014_task_position.sql` roda no container `migrate` do deploy (ADR 0007), sem passo manual; ela preenche a posição das tarefas existentes a partir da ordem atual.

## Riscos e dúvidas

- `@dnd-kit/react` ainda é 0.x: a API pode mudar entre versões menores, por isso a versão fica fixada.
- O teste e2e de arrasto com mouse pode ficar instável com a ativação por distância; se ficar, o CA2 usa `page.mouse` com passos intermediários, e o teclado (CA3) segue como garantia.
- Duas criações simultâneas no mesmo grupo podem receber a mesma posição; o desempate pela criação mantém a ordem estável, e o próximo arrasto renumera o grupo.

## Histórico

- 2026-11-24: criação.
- 2026-11-24: aprovada.
- 2026-11-24: CA14 e "Onde a ordem manual não vale" substituídos pela SPEC-128.
