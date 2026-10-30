# SPEC-12: Listas de tarefas

**Issue:** #12 · **PRD:** F11 · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-10-30

## Contexto

A F11 do PRD pede "agrupar tarefas em listas (ex.: Casa, Trabalho, Compras) e filtrar por lista". A #10 criou o modelo de tarefas (ADR 0004), e a #11 criou as telas de `/tarefas`. A triagem dividiu o item 7 do fatiamento: esta issue fica só com as listas, e a prioridade (F12) vai para uma issue nova. Depois das listas vêm a captura rápida (F13), que cria tarefas sem lista, e a API de leitura (F20), que vai expor as listas e o "alterados desde".

## Objetivo

O usuário cria, renomeia e exclui listas, põe cada tarefa em no máximo uma lista e filtra `/tarefas` por lista, sem perder nenhuma tarefa quando exclui uma lista.

## Comportamento esperado

| Situação                                                                                                                                           | Resultado                                                                                                                                                               |
| -------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Abre `/tarefas` sem filtro                                                                                                                         | Vê o filtro de listas com "Todas" marcado, depois "Sem lista" e as listas em ordem alfabética. Aparecem todas as tarefas, abertas e concluídas, na ordem de hoje (#10). |
| Escolhe uma lista no filtro                                                                                                                        | A URL passa a `/tarefas?lista=<id>`. Só as tarefas daquela lista aparecem, nas abertas e nas concluídas, na mesma ordem. Recarregar a página mantém o filtro.           |
| Escolhe "Sem lista"                                                                                                                                | A URL passa a `/tarefas?lista=sem-lista`, e só as tarefas sem lista aparecem.                                                                                           |
| `?lista=` com um id que não existe, é de outro usuário ou foi excluído                                                                             | A tela mostra "Lista não encontrada." e um link para "Todas". Nenhuma tarefa aparece.                                                                                   |
| Cria uma lista em "Gerenciar listas"                                                                                                               | A lista aparece no filtro e no campo "Lista" dos formulários.                                                                                                           |
| Nome vazio, só com espaços, com mais de 50 caracteres, ou igual ao de outra lista do usuário (sem diferença de maiúsculas e de espaços nas pontas) | A mensagem aparece embaixo do campo, e nada é gravado.                                                                                                                  |
| Renomeia uma lista                                                                                                                                 | O nome novo aparece no filtro, nos formulários e nas tarefas. As tarefas continuam na lista.                                                                            |
| Clica em "Excluir" numa lista                                                                                                                      | Aparece um aviso com a contagem: "N tarefas vão ficar sem lista." (ou "Nenhuma tarefa vai ficar sem lista."), com "Confirmar exclusão" e "Cancelar".                    |
| Confirma a exclusão                                                                                                                                | A lista some. As tarefas dela, abertas e concluídas, ficam sem lista e continuam na tela. Se o filtro estava nessa lista, a tela volta para "Todas".                    |
| Cria uma tarefa com "Todas" ou "Sem lista" no filtro                                                                                               | A tarefa nasce sem lista, a menos que o usuário escolha uma no campo "Lista" de "Mais detalhes".                                                                        |
| Cria uma tarefa com uma lista no filtro                                                                                                            | A tarefa nasce naquela lista, mesmo sem abrir "Mais detalhes". O campo "Lista" vem preenchido com ela e pode ser trocado.                                               |
| Edita uma tarefa                                                                                                                                   | O formulário tem o campo "Lista", com a lista atual ou "Sem lista". Salvar grava a escolha.                                                                             |
| Tarefa com lista                                                                                                                                   | O nome da lista aparece no item, abaixo do título.                                                                                                                      |
| A action recebe uma lista que não existe, é de outro usuário ou foi excluída                                                                       | O formulário mostra "Lista não encontrada." embaixo do campo "Lista", e a tarefa não muda.                                                                              |
| Tela de 360 px                                                                                                                                     | O filtro, a gestão de listas e os formulários cabem sem rolagem horizontal, com um nome de lista de 50 caracteres sem espaços.                                          |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                         | Verificação                                                         |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| CA1  | A migração `drizzle/0003_*.sql` cria a tabela `task_list` e a coluna `task.list_id`, que aceita `null`. As tarefas existentes ficam com `list_id` nulo. Rodar as migrações de novo não aplica nada, e o teste de migrações passa a contar 4.                                                                     | unitário de banco (`migrations.db.test.ts`)                         |
| CA2  | `createList`, `renameList` e `listLists` do serviço gravam e leem só as listas do usuário informado e não excluídas, com `listLists` em ordem alfabética (sem diferença de maiúsculas). Toda escrita renova `updated_at`.                                                                                        | unitário de banco (`lists/service.db.test.ts`)                      |
| CA3  | O nome tem de 1 a 50 caracteres depois de cortar os espaços das pontas. Um nome igual ao de outra lista não excluída do mesmo usuário, sem diferença de maiúsculas, é recusado com "Já existe uma lista com esse nome." no campo `name`, inclusive na renomeação. O nome de uma lista excluída pode ser reusado. | unitário (`lists/schema.test.ts`) + unitário de banco               |
| CA4  | `deleteList` marca `deleted_at` na lista e, na mesma transação, põe `list_id = null` e renova `updated_at` em todas as tarefas não excluídas dela, abertas e concluídas. Lista inexistente, excluída ou de outro usuário devolve `null` e não muda nada.                                                         | unitário de banco                                                   |
| CA5  | `countListTasks(userId, listId)` devolve quantas tarefas não excluídas (abertas e concluídas) estão na lista. A tela de exclusão mostra essa contagem antes de confirmar.                                                                                                                                        | unitário de banco + unitário (componente)                           |
| CA6  | `createTask` e `updateTask` aceitam `listId` (`string` ou `null`). Uma lista que não existe, foi excluída ou é de outro usuário é recusada com "Lista não encontrada." no campo `listId`, sem gravar. `updateTask` sem `listId` não muda a lista.                                                                | unitário de banco (`tasks/service.db.test.ts`) + unitário (actions) |
| CA7  | `listTasks` aceita `listId`: ausente devolve todas, `null` só as sem lista e um id só as daquela lista. A ordem das abertas e das concluídas continua a da #10. `Task` passa a ter `listId: string \| null`.                                                                                                     | unitário de banco                                                   |
| CA8  | As Server Actions `createList`, `renameList`, `deleteList`, `listLists` e `countListTasks` (`src/app/actions/lists.ts`) chamam `requireSession()` antes de tudo, validam com zod, devolvem `{ ok, data }` ou `{ ok: false, errors }` e chamam `refresh()` só nas mutações bem-sucedidas.                         | unitário (`actions/lists.test.ts`, sessão mockada)                  |
| CA9  | O filtro de `/tarefas` tem "Todas", "Sem lista" e uma opção por lista, como links que trocam `?lista=`. A opção ativa tem `aria-current="page"`. Um `?lista=` inválido mostra "Lista não encontrada." e um link para "Todas".                                                                                    | unitário (componente) + e2e                                         |
| CA10 | Com uma lista no filtro, uma tarefa criada só com o título nasce naquela lista. Com "Todas" ou "Sem lista", nasce sem lista. O campo "Lista" (em "Mais detalhes" e na edição) mostra "Sem lista" e as listas do usuário, e a escolha é enviada em `listId`.                                                      | unitário (`TaskForm`) + e2e                                         |
| CA11 | Fluxo completo no navegador: criar uma lista, criar uma tarefa com ela no filtro, ver a tarefa só nessa lista, renomear a lista, excluí-la vendo "1 tarefa vai ficar sem lista." e ver a tarefa em "Sem lista" depois de recarregar.                                                                             | e2e (`e2e/lists.spec.ts`)                                           |
| CA12 | Em 360 px, `/tarefas` com o filtro, a gestão de listas aberta e uma lista com nome de 50 caracteres sem espaços não tem rolagem horizontal, e os botões ficam dentro da tela.                                                                                                                                    | e2e                                                                 |
| CA13 | Os testes de ponta a ponta da #22 continuam passando sem mudança na regra de ordem. `make lint`, `make test`, `make e2e` e o CI ficam verdes.                                                                                                                                                                    | manual (check do PR)                                                |

## Fora de escopo

- **Prioridade (F12):** vai para a issue nova do item 24.
- **Cores, ícones ou ordem manual das listas.** As listas aparecem em ordem alfabética.
- **Listas aninhadas ou uma tarefa em várias listas.**
- **Mover várias tarefas de uma vez** entre listas.
- **Caixa de entrada e captura rápida (F13):** aqui só se garante que tarefa sem lista continua válida.
- **API de leitura das listas (F20):** a tabela já nasce com `updated_at` e `deleted_at` para o "alterados desde".
- **Mudar a regra de ordem das tarefas.**
- **Desfazer a exclusão de uma lista.**

## Desenho técnico

**Arquivos e módulos:**

- `src/db/lists-schema.ts` (novo): tabela `task_list`. `src/db/schema.ts` passa a exportá-la.
- `src/db/tasks-schema.ts`: coluna `listId` e índice.
- `drizzle/0003_*.sql` e `drizzle/meta/*`: gerados com `make db-generate`.
- `src/lib/lists/schema.ts`, `types.ts` e `service.ts` (novos), com testes `schema.test.ts` e `service.db.test.ts`.
- `src/lib/tasks/schema.ts`, `service.ts` e `types.ts`: o `listId` na criação, na edição, na leitura e no filtro.
- `src/app/actions/lists.ts` (novo) e `src/app/actions/tasks.ts`, com testes.
- `src/app/tarefas/page.tsx`: lê `searchParams` dentro do `<Suspense>` e busca as listas junto com as tarefas.
- `src/app/tarefas/list-filter.tsx` (novo): os links do filtro.
- `src/app/tarefas/list-manager.tsx` (novo): `<details>` "Gerenciar listas", com o formulário de criação e um item por lista ("Renomear", "Excluir").
- `src/app/tarefas/task-list.tsx`, `task-form.tsx` e `task-item.tsx`: as listas e o filtro ativo chegam por props. Há um campo "Lista" no formulário, e o nome da lista aparece no item.
- `src/test/db.ts`: o `truncate` passa a incluir `task_list`. O mesmo vale para `e2e/db.setup.ts`.
- `e2e/lists.spec.ts` (novo) e `e2e/helpers.ts` (ajudante para criar lista).

**Dados:**

- **`task_list`:**
  - Colunas: `id text pk` (UUID), `user_id text not null` (FK `user.id`, `on delete cascade`), `name text not null`, `created_at`, `updated_at` e `deleted_at timestamptz`, como manda o ADR 0004.
  - Índices: `task_list_user_id_idx`, mais um índice único parcial `task_list_user_name_unique` em `(user_id, lower(name)) where deleted_at is null`.
- **`task.list_id`:**
  - Coluna `text`, que aceita `null`, com FK para `task_list.id` (`on delete set null`, só como proteção, porque a exclusão é lógica).
  - Índice: `task_list_id_idx`.
- **Migração:** só acrescenta. Nenhuma tarefa existente muda.

**Interfaces:**

- Serviço (`src/lib/lists/service.ts`), sempre com `userId` primeiro, devolvendo `null` quando a lista não é encontrada:
  - `listLists(userId): Promise<TaskList[]>`;
  - `createList(userId, { name })`;
  - `renameList(userId, id, { name })`;
  - `deleteList(userId, id)`;
  - `countListTasks(userId, id): Promise<number | null>`.

  O nome repetido chega como violação do índice único e vira o erro de campo de CA3.

- `TaskList = { id, name, createdAt, updatedAt }`.
- Tarefas:
  - `createTaskInput` e `updateTaskInput` ganham `listId: string | null` opcional.
  - `listTasksInput` ganha `listId?: string | null`.
  - Os serviços `createTask` e `updateTask` conferem a lista com uma consulta no mesmo usuário (`deleted_at is null`). Se ela não passar, devolvem o erro de campo, e as actions o repassam no formato do ADR 0004.
- Página:
  - `?lista=` ausente quer dizer todas, `sem-lista` quer dizer `listId: null`, e outro valor é tratado como id.
  - O `TaskList` recebe `lists`, `activeFilter` e `today`.

**Decisões:**

- **Filtro na URL** (`?lista=`), lido de `searchParams` dentro do `<Suspense>`: o filtro sobrevive ao recarregar e pode virar link. Alternativa descartada: estado no cliente, que se perde ao recarregar e obriga a mandar todas as tarefas ao navegador.
- **Exclusão de lista** por `deleted_at`, soltando as tarefas na mesma transação e renovando o `updated_at` delas, como manda o ADR 0004. Assim, a F20 vê as tarefas mudadas no "alterados desde". Alternativa descartada: `delete` físico com `on delete set null`, que não renova o `updated_at` das tarefas nem deixa rastro para a F20.
- **Nome único por usuário**, sem diferença de maiúsculas, garantido por índice parcial no banco: duas listas "Casa" confundiriam o filtro. Alternativa descartada: permitir nomes repetidos.
- **Limite de 50 caracteres no nome:** cabe no filtro do celular. Alternativa descartada: 200, como o título da tarefa.
- **Campo "Lista" como `<select>` nativo,** com as classes do `Input`: funciona bem no Android e não traz dependência nova. Alternativa descartada: o `Select` do shadcn, que traz um componente novo para um campo só.
- **Gestão de listas** num `<details>` "Gerenciar listas" dentro de `/tarefas`. Alternativa descartada: uma página `/listas` à parte, que pede mais navegação para uma ação rara.
- **Filtro nas abertas e nas concluídas:** o "Concluídas (N)" conta só as da lista filtrada. Alternativa descartada: filtrar só as abertas, o que deixaria a contagem confusa.

**Fontes da documentação:**

- next 16.4.3: `searchParams` como Promise numa página, em `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/page.md`. Leitura de `searchParams` como dado de execução dentro de `<Suspense>`, em `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md`.
- drizzle-orm 0.45.x: índice único parcial com `uniqueIndex().on(...).where(...)` e `db.transaction`. Fonte não verificada; confirmar na implementação.

**ADR:** nenhum. A tabela segue o padrão do ADR 0004 sem mudá-lo.

## Testes

- **`src/lib/lists/schema.test.ts`** cobre CA3:
  - o nome com espaços nas pontas é cortado;
  - o nome vazio e o nome com 51 caracteres são recusados;
  - 50 caracteres passam.
- **`src/lib/lists/service.db.test.ts`** cobre CA2 a CA5:
  - cada função só alcança as listas do dono;
  - a ordem alfabética;
  - o nome repetido com outra caixa é recusado, e o nome de uma lista excluída pode ser reusado;
  - a exclusão solta as tarefas abertas e as concluídas, renova o `updated_at` delas (comparado com `backdate`, como em `tasks/service.db.test.ts`) e não toca nas tarefas de outras listas;
  - `countListTasks` não conta as tarefas excluídas.
- **`src/lib/tasks/service.db.test.ts`** cobre CA6 e CA7:
  - criar e editar com `listId`;
  - recusar a lista de outro usuário e a lista excluída;
  - `updateTask` sem `listId` mantém a lista;
  - o filtro por id, por `null` e sem filtro;
  - a ordem dentro do filtro.
- **`src/db/migrations.db.test.ts`** cobre CA1: o teste passa a contar 4 migrações.
- **`src/app/actions/lists.test.ts` e `tasks.test.ts`** cobrem CA8 e CA6, com a sessão mockada:
  - sem sessão, nada chega ao serviço;
  - a validação devolve erro;
  - `refresh()` é chamado só em sucesso.
- **Componentes** (`list-filter`, `list-manager`, `task-form`, `task-item`) cobrem CA5, CA9 e CA10:
  - o link ativo tem `aria-current`;
  - a contagem aparece antes de confirmar a exclusão;
  - `listId` é enviado conforme o filtro e o campo;
  - o nome da lista aparece no item.
- **`e2e/lists.spec.ts`** cobre CA9 a CA12:
  - o fluxo de CA11, com nomes únicos por teste, como no padrão do ADR 0005;
  - o filtro inválido;
  - a tela de 360 px.
- **Comandos:** `make lint`, `make test`, `make e2e`. A suíte da #22 roda sem mudança e confere CA13.

## Riscos e dúvidas

- **Tarefas excluídas com `list_id` apontando para uma lista excluída:** é inofensivo, porque toda leitura filtra `deleted_at is null`.
- **Corrida entre excluir a lista e criar uma tarefa nela** em outra aba: a checagem da lista e a gravação da tarefa não são atômicas, e a tarefa pode ficar ligada a uma lista excluída. Para um usuário só, o risco é aceitável. Mesmo assim, a leitura do nome da lista no item deve ignorar listas excluídas e tratar a tarefa como sem lista.
- **Índice único com `lower(name)` no Drizzle:** se a API do `uniqueIndex` não aceitar a expressão, a migração pode ser ajustada à mão. Isso vai como desvio no PR.
- **Rate limit do login no e2e:** o `lists.spec.ts` usa o `storageState` do projeto `auth` e não faz login de novo.

## Histórico

- 2026-10-30: criação.
- 2026-10-30: aprovada.
