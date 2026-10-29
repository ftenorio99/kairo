# SPEC-10: Modelo e API de tarefas

**Issue:** #10 · **PRD:** F2 (base para F10, F11, F12, F13, F15 e F20) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-10-29

## Contexto

A F2 do PRD pede "criar, editar, concluir e excluir tarefas, com data e hora de vencimento opcionais". Esta issue cria o modelo de dados e as operações do servidor. As telas vêm na #11. O formato definido aqui vira o padrão das próximas funcionalidades com dados, a começar pelos eventos (#16). Ele precisa deixar espaço para listas e prioridade (#12), recorrência (item 16), caixa de entrada (item 20), busca (F15) e a API de leitura com "alterados desde" (F20).

## Objetivo

O servidor sabe guardar, listar, editar, concluir, reabrir e excluir tarefas do usuário logado, com validação e proteção por sessão. As telas da #11 passam a ter tudo o que precisam para chamar.

## Comportamento esperado

Quem chama é o código das telas, pelas Server Actions de `src/app/actions/tasks.ts`.

| Situação                                                           | Resultado                                                                                                                                           |
| ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createTask` com título válido                                     | Grava a tarefa do usuário logado como aberta e devolve `{ ok: true, task }`.                                                                        |
| Título vazio, só espaços ou com mais de 200 caracteres             | `{ ok: false, errors: { title: [...] } }`. Nada é gravado.                                                                                          |
| Descrição com mais de 5.000 caracteres                             | `{ ok: false, errors: { description: [...] } }`.                                                                                                    |
| `dueTime` sem `dueDate`, ou data/hora fora de `AAAA-MM-DD`/`HH:MM` | `{ ok: false, errors: {...} }` no campo correspondente.                                                                                             |
| `updateTask` com campos válidos                                    | Atualiza só os campos enviados e renova `updatedAt`. Mandar `dueDate: null` tira o vencimento e a hora.                                             |
| `completeTask`                                                     | Preenche `completedAt`. Repetir não muda nada nem dá erro.                                                                                          |
| `reopenTask`                                                       | Limpa `completedAt`, e a tarefa volta a aparecer nas abertas.                                                                                       |
| `deleteTask`                                                       | Marca `deletedAt`. A tarefa some de todas as listagens e não pode mais ser editada, concluída nem reaberta.                                         |
| Operação sobre uma tarefa inexistente ou excluída                  | `{ ok: false, errors: { id: ["Tarefa não encontrada."] } }`.                                                                                        |
| `listTasks({ status: "open" })` (padrão)                           | Abertas e não excluídas, por vencimento (as sem data no fim). No mesmo dia, as sem hora vêm antes das com hora, e o empate se resolve pela criação. |
| `listTasks({ status: "completed" })`                               | Concluídas e não excluídas, da conclusão mais recente para a mais antiga.                                                                           |
| Qualquer action sem sessão                                         | Lança `Error("Não autenticado")` (`requireSession()`, ADR 0003), sem tocar no banco.                                                                |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                               | Verificação                                    |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- |
| CA1  | Uma migração nova em `drizzle/` cria a tabela `task`, com estas colunas e regras: `id`, `user_id` (FK para `user`, `on delete cascade`), `title`, `description`, `due_date` (`date`), `due_time` (`time`), `completed_at`, `created_at`, `updated_at` e `deleted_at` (`timestamptz`). Há um check que impede `due_time` sem `due_date` e um índice por `user_id`. `make db-migrate` aplica a migração. | teste de banco + manual                        |
| CA2  | `createTask` grava e devolve a tarefa com título (sem espaços nas pontas), descrição, `dueDate` e `dueTime` (`"HH:MM"`). A tarefa pertence ao usuário da sessão.                                                                                                                                                                                                                                       | teste de banco                                 |
| CA3  | A validação recusa título vazio ou acima de 200 caracteres, descrição acima de 5.000, data fora de `AAAA-MM-DD`, hora fora de `HH:MM` e hora sem data. Ela devolve os erros por campo e não grava nada.                                                                                                                                                                                                | unitário (schema) + teste de banco             |
| CA4  | `updateTask` muda só os campos enviados e renova `updatedAt`. Com `dueDate: null`, limpa a data e a hora.                                                                                                                                                                                                                                                                                              | teste de banco                                 |
| CA5  | `completeTask` preenche `completedAt`, e repetir não dá erro nem muda o valor. `reopenTask` limpa `completedAt`. Os dois renovam `updatedAt`.                                                                                                                                                                                                                                                          | teste de banco                                 |
| CA6  | `deleteTask` preenche `deletedAt` e `updatedAt`. Depois disso, a tarefa não aparece em `listTasks`, e `updateTask`, `completeTask` e `reopenTask` respondem "Tarefa não encontrada.".                                                                                                                                                                                                                  | teste de banco                                 |
| CA7  | `listTasks` devolve as abertas na ordem: `due_date` crescente com as sem data no fim, depois `due_time` crescente com as sem hora primeiro, depois `created_at`. Com `status: "completed"`, devolve as concluídas por `completed_at` decrescente. Excluídas nunca aparecem.                                                                                                                            | teste de banco                                 |
| CA8  | Toda action de `src/app/actions/tasks.ts` chama `requireSession()` antes de qualquer acesso ao banco. Sem sessão, lança "Não autenticado" e o serviço não é chamado.                                                                                                                                                                                                                                   | unitário (sessão e serviço mockados)           |
| CA9  | As operações só enxergam tarefas do `userId` informado. A tarefa de outro usuário responde "Tarefa não encontrada." e não aparece na listagem.                                                                                                                                                                                                                                                         | teste de banco (dois usuários direto no banco) |
| CA10 | Depois de uma mutação bem-sucedida, a action chama `refresh()` de `next/cache`. Com erro de validação, não chama.                                                                                                                                                                                                                                                                                      | unitário                                       |
| CA11 | `make lint`, `make test` e o check do CI ficam verdes.                                                                                                                                                                                                                                                                                                                                                 | manual (check do PR)                           |

## Fora de escopo

- **Telas de tarefas:** ficam com a #11.
- **Listas e prioridade:** ficam com a #12.
- **Recorrência:** fica com o item 16.
- **Caixa de entrada:** fica com o item 20.
- **Busca:** é a F15.
- **API de leitura com token:** é a F20. Aqui só se garante que `updated_at` e `deleted_at` existem para ela.
- **Visão do dia com tarefas e eventos:** fica com a #17. A ordenação desta issue é a das listas de tarefas.
- **Rotas REST internas.** As telas usam Server Actions (ADR 0004).
- **Restaurar uma tarefa excluída e apagar fisicamente as excluídas.**

## Desenho técnico

**Arquivos e módulos:**

- `src/db/tasks-schema.ts`: tabela `task` com Drizzle (`pgTable`). Os tipos de coluna são:
  - `text` para `id` (UUID gerado no servidor, como as tabelas do Better Auth);
  - `date` com `mode: "string"` para `due_date`;
  - `time` para `due_time`;
  - `timestamp` com `withTimezone: true` para os instantes.

  O check `due_time is null or due_date is not null` e o índice `task_user_id_idx` também ficam aqui.

- `src/db/schema.ts`: passa a reexportar `./tasks-schema`.
- `drizzle/0002_tasks.sql` e os metadados, gerados com `pnpm db:generate --name tasks`.
- `src/lib/tasks/schema.ts`: schemas do zod 4.
  - `createTaskInput`:
    - `title`: `trim`, 1 a 200 caracteres;
    - `description`: opcional, até 5.000 caracteres; a string vazia vira `null`;
    - `dueDate`: `z.iso.date()` ou `null`;
    - `dueTime`: `HH:MM`, por regex, ou `null`;
    - regra: hora exige data.
  - `updateTaskInput`: os mesmos campos, todos opcionais, mais o `id`.

  Os erros saem com `z.flattenError(...).fieldErrors`, e as mensagens ficam em português.

- `src/lib/tasks/service.ts`: funções puras de acesso ao banco, que recebem `userId` e não sabem de sessão. Todas as consultas filtram `user_id = userId` e `deleted_at is null`, e todas as escritas renovam `updated_at`.
  - `createTask(userId, input)`;
  - `listTasks(userId, { status })`;
  - `getTask(userId, id)`;
  - `updateTask(userId, id, input)`;
  - `completeTask(userId, id)`;
  - `reopenTask(userId, id)`;
  - `deleteTask(userId, id)`.

  Cada uma devolve a `Task` ou `null` quando não encontra.

- `src/lib/tasks/types.ts`: o tipo `Task`, com `dueTime` normalizado para `"HH:MM"`, e `ActionResult<T> = { ok: true; data: T } | { ok: false; errors: Record<string, string[]> }`.
- `src/app/actions/tasks.ts`: arquivo com `"use server"` no topo. Cada action:
  1. chama `requireSession()`;
  2. valida a entrada com o zod;
  3. chama o serviço com `session.user.id`;
  4. em sucesso, chama `refresh()` de `next/cache`;
  5. devolve `ActionResult`.

  As actions são `createTask`, `updateTask`, `completeTask`, `reopenTask`, `deleteTask` e `listTasks`. A leitura também é action, para os Client Components da #11. Os Server Components podem chamar o serviço depois de `requireSession()`.

- `src/test/db.ts`: `resetAuthTables()` passa a limpar também `task`, ou ganha um `resetTables()` que cobre todas as tabelas.

**Dados:** tabela `task`.

| Coluna         | Tipo                   | Regra                                     |
| -------------- | ---------------------- | ----------------------------------------- |
| `id`           | `text` PK              | UUID gerado no servidor                   |
| `user_id`      | `text` not null        | FK `user.id`, `on delete cascade`, índice |
| `title`        | `text` not null        | 1 a 200 caracteres (validado no zod)      |
| `description`  | `text`                 | até 5.000 caracteres                      |
| `due_date`     | `date`                 | data local (America/Sao_Paulo)            |
| `due_time`     | `time`                 | hora local; check: só com `due_date`      |
| `completed_at` | `timestamptz`          | `null` = aberta                           |
| `created_at`   | `timestamptz` not null | `default now()`                           |
| `updated_at`   | `timestamptz` not null | `default now()`, renovado em toda escrita |
| `deleted_at`   | `timestamptz`          | `null` = ativa                            |

**Interfaces** (`src/app/actions/tasks.ts`):

- `createTask(input)` → `ActionResult<Task>`
- `updateTask(input: { id, ...campos })` → `ActionResult<Task>`
- `completeTask(id)`, `reopenTask(id)` e `deleteTask(id)` → `ActionResult<Task>`
- `listTasks({ status?: "open" | "completed" })` → `ActionResult<Task[]>`
- `Task`: `{ id, title, description, dueDate: string | null, dueTime: string | null, completedAt: Date | null, createdAt: Date, updatedAt: Date }`

**Decisões:**

- **Server Actions para as telas, com a lógica numa camada de serviço:** é o caminho do Next 16 para mutações (`refresh()` atualiza a tela sem rota extra), e o serviço sem sessão fica testável direto no banco e reaproveitável pela F20. Alternativa descartada: route handlers REST internos, que duplicariam a autenticação e o parsing sem ganho para um app de um usuário (a F20 terá a sua API própria, com token).
- **Vencimento como `date` e `time` locais separados, sem fuso:** o PRD fixa um fuso só (America/Sao_Paulo), "só a data" vira `due_time` nulo, e a #17 consegue pôr as tarefas sem hora no topo do dia. Alternativa descartada: um `timestamptz` com indicador de "dia inteiro", que exigiria conversões e um valor de hora falso para tarefas sem hora.
- **Exclusão lógica (`deleted_at`) e `updated_at` em toda escrita:** a F20 vai precisar responder "alterados desde", inclusive com o que foi excluído. Fazer isso agora evita uma migração com dados depois. Alternativa descartada: `delete` físico, que obrigaria uma tabela de rastros na F20.
- **Concluir e reabrir por `completed_at`, não por booleano:** guarda quando a tarefa foi concluída, ordena as concluídas e serve ao "concluir gera a próxima" da F10. Alternativa descartada: `done boolean`, que perde a data.
- **`user_id` na tarefa, mesmo com um usuário só:** o usuário vem da sessão e o filtro protege contra misturar dados. Custa uma coluna. Alternativa descartada: tabela sem dono, que deixaria a F20 e qualquer segundo usuário de teste sem fronteira.
- **Validação com zod 4:** já está no lockfile como dependência do Better Auth e passa a ser declarada. Tem formatos ISO de data e hora e `flattenError` para erros por campo. Alternativa descartada: validação à mão, mais código e mais fácil de errar.
- **Limites de 200 caracteres no título e 5.000 na descrição:** cabem no uso pessoal e evitam abuso de armazenamento. Alternativa descartada: sem limite.

**Fontes da documentação:**

- next 16.4.3, doc local:
  - `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`: Server Functions, "verify authentication inside every Server Function" e `refresh()` de `next/cache`;
  - `node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md`.
- zod 4.6.7 (versão no lockfile): Context7 `/colinhacks/zod`, sem versão no ID, então "versão não confirmada". Consultados `z.iso.date()`, `z.iso.time()` e `z.flattenError()`.
- drizzle-orm 0.45.4 e drizzle-kit 0.31.11: versões instaladas, no fluxo do ADR 0002. Os tipos `date` (`mode: "string"`), `time`, `timestamp` (`withTimezone`) e `check()` de `drizzle-orm/pg-core` não foram verificados nesta etapa. A implementação confere nos tipos instalados.

**ADR:** `docs/adr/0004-padrao-de-dados-e-mutacoes.md`: Server Actions sobre uma camada de serviço, exclusão lógica com `updated_at` e datas locais sem fuso. Vale para eventos (#16) e para as próximas funcionalidades.

## Testes

- **`src/lib/tasks/schema.test.ts`** (unit, node): cobre os casos válidos e inválidos do CA3:
  - título vazio, só espaços e com 201 caracteres;
  - descrição com 5.001 caracteres;
  - `2026-13-01`, `25:00` e hora sem data.
- **`src/lib/tasks/service.db.test.ts`** (db):
  - criação (CA2);
  - atualização parcial e limpeza da data (CA4);
  - concluir duas vezes e reabrir (CA5);
  - excluir e tentar editar, concluir e reabrir depois (CA6);
  - ordem da listagem com tarefas sem data, com data, com e sem hora, e as concluídas (CA7);
  - isolamento entre dois usuários criados direto em `user` (CA9);
  - `updated_at` maior depois de cada escrita.
- **`src/app/actions/tasks.test.ts`** (unit, node), com `@/lib/auth/session`, `@/lib/tasks/service` e `next/cache` mockados:
  - sem sessão, lança e o serviço não é chamado (CA8);
  - com sessão, passa `session.user.id` ao serviço;
  - erro de validação devolve `ok: false` sem chamar o serviço nem `refresh` (CA3, CA10);
  - sucesso chama `refresh` (CA10).
- **`src/db/migrations.db.test.ts`:** passa a esperar 3 migrações (CA1).
- **Manual:**
  - `make db-migrate` aplica a `0002` (CA1);
  - `\d task` no `psql` mostra o check e o índice;
  - check do PR (CA11).
- **Comandos:** `make lint` e `make test`.

## Riscos e dúvidas

- **Tipos do Drizzle:** se `time` voltar como `"HH:MM:SS"`, o serviço normaliza para `"HH:MM"` (CA2). Se `check()` não estiver disponível na 0.45 com o drizzle-kit 0.31, escreva o check na migração gerada e registre no PR.
- **`refresh()` em teste:** é preciso mockar `next/cache`. Se `refresh` não existir no 16.4.3 com esse nome, use `revalidatePath("/")`, conforme a doc local, e registre no PR.
- **Datas "hoje" e o fuso:** esta issue não calcula "hoje". Quem precisar, como a #17, calcula no fuso America/Sao_Paulo.
- **Limpeza entre testes:** `task` tem FK para `user` com `cascade`. O `truncate ... cascade` já existente cobre, mas a função de limpeza deve incluir `task` explicitamente.

## Histórico

- 2026-10-29: criação.
- 2026-10-29: aprovada.
