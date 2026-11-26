# SPEC-128: Aplica a ordem manual das tarefas nas outras telas

**Issue:** #128 · **PRD:** F24 · **Fonte do escopo:** — · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-24

## Contexto

A #125 (SPEC-125, PR #127) criou a posição manual das tarefas (`task.position`) e o arrasto em `/tarefas`, mas deixou a agenda, as atrasadas e a busca na ordem por data, hora e criação (CA14 da SPEC-125). Agora a pessoa arrasta uma tarefa em `/tarefas` e a vê em outra posição em hoje, na semana e no mês. O usuário respondeu na issue que a ordem manual vale só dentro do mesmo dia, que a busca continua ordenada por data e respeita a ordem manual dentro do dia, e que a API continua como está.

## Objetivo

Dentro de um mesmo dia, as tarefas abertas aparecem na mesma ordem relativa de `/tarefas` em hoje, semana, mês, atrasadas e busca.

## Comportamento esperado

**Regra comum (ordem manual):** as tarefas abertas saem por vencimento e, dentro do mesmo vencimento, pela posição manual e depois pela criação. É a mesma ordem de `/tarefas` na SPEC-125. A hora deixa de ordenar tarefas em toda a aplicação: ela continua aparecendo no rótulo, mas não muda a posição (a única exceção é o botão "Ordenar por data/hora" da #131 / SPEC-131, que regrava a posição manual sob demanda). Exemplo: se uma tarefa das 15:00 foi arrastada para cima de uma das 08:00 no mesmo dia, ela aparece antes da das 08:00 em todas as telas abaixo.

**Por tela:**

| Tela                                                              | Ordem das tarefas                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hoje e qualquer dia (`/?dia=`), semana (`/semana`) e mês (`/mes`) | Em cada dia, os itens saem em três blocos: (1) os eventos que hoje já vêm primeiro (dia inteiro e os dias do meio de um evento com hora de vários dias), na ordem atual entre si; (2) as tarefas do dia: primeiro as abertas pela ordem manual, depois as concluídas pela conclusão mais recente; (3) os eventos com hora, por horário, como hoje. |
| Atrasadas (em hoje)                                               | Por vencimento, o dia mais antigo primeiro, e dentro do mesmo dia pela ordem manual.                                                                                                                                                                                                                                                               |
| Busca (`/busca?q=`), tarefas abertas                              | Por vencimento (sem data no fim) e dentro do mesmo dia pela ordem manual. As sem data seguem a ordem manual do grupo sem data.                                                                                                                                                                                                                     |
| Busca, tarefas concluídas                                         | Sem mudança: pela conclusão mais recente.                                                                                                                                                                                                                                                                                                          |
| `/tarefas`                                                        | Sem mudança (SPEC-125).                                                                                                                                                                                                                                                                                                                            |
| API de leitura (`/api/...`)                                       | Sem mudança: ordem por `updatedAt` e `id`, sem expor `position`.                                                                                                                                                                                                                                                                                   |

**Casos de borda:**

- **Tarefas concluídas na agenda:** a posição guardada de uma tarefa concluída não vale (ela saiu do grupo, SPEC-125). Na agenda ela fica abaixo das abertas do mesmo dia. Entre várias concluídas do mesmo dia, a concluída mais recentemente vem primeiro. Ao reabrir, ela vai para o fim das abertas do dia, porque a SPEC-125 já a põe no fim do grupo.
- **Dia sem tarefa aberta, ou sem tarefa:** o bloco de tarefas fica vazio, e os eventos seguem a ordem atual.
- **Mês:** a célula mostra os 3 primeiros itens e "+N" (regra existente). A ordem que conta é a dos blocos acima, então uma tarefa pode ficar escondida no "+N" depois de mudar de posição.
- **Tarefa movida de dia na edição:** ela entra no fim das abertas do novo dia em todas as telas, porque a SPEC-125 já a põe no fim do grupo.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                                                                                                                                              | Verificação                                            |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| CA1 | `listTasksInRange` devolve, dentro de cada vencimento, as tarefas abertas pela posição manual e depois pela criação, e depois as concluídas pela conclusão mais recente. Depois de arrastar a tarefa das 15:00 para antes da tarefa das 08:00, a das 15:00 vem primeiro.                                                                                                                                              | unitário (teste de banco do serviço)                   |
| CA2 | `listOverdueTasks` devolve as atrasadas pelo vencimento, do mais antigo para o mais recente, e dentro do mesmo vencimento pela posição manual. Uma reordenação num dia atrasado muda a ordem só daquele dia.                                                                                                                                                                                                          | unitário (teste de banco do serviço)                   |
| CA3 | Em `searchTasks`, as abertas saem pelo vencimento (sem data no fim) e, dentro do mesmo vencimento ou entre as sem data, pela posição manual. As concluídas continuam pela conclusão mais recente.                                                                                                                                                                                                                     | unitário (teste de banco do serviço)                   |
| CA4 | `buildDays` monta cada dia em três blocos: os eventos sem hora (dia inteiro ou dia do meio de um evento de vários dias), depois as tarefas do dia na ordem em que chegaram do serviço, depois os eventos com hora por horário. A hora da tarefa não muda a posição dela: uma tarefa das 22:00 recebida antes de uma das 07:00 fica antes dela, e as duas ficam entre os eventos de dia inteiro e um evento das 06:00. | unitário (`build.test.ts`)                             |
| CA5 | Num dia com duas tarefas concluídas e uma aberta, a aberta vem primeiro e, entre as concluídas, a concluída mais recentemente vem antes. Reabrir uma concluída a põe no fim das abertas daquele dia.                                                                                                                                                                                                                  | unitário (teste de banco do serviço + `build.test.ts`) |
| CA6 | A API de leitura (`listTasksForApi`) mantém a ordem por `updatedAt` e `id` depois de uma reordenação, e o JSON não traz `position`.                                                                                                                                                                                                                                                                                   | unitário (teste de banco do serviço)                   |
| CA7 | Em `/tarefas`, a pessoa cria três tarefas com a mesma data e arrasta a última para o topo pelo teclado. Depois disso, as três aparecem nessa ordem nova na visão do dia (`/?dia=<data>`), na semana que contém a data e na busca por um texto comum aos três títulos.                                                                                                                                                 | e2e                                                    |
| CA8 | Sem sessão, abrir `/?dia=<data>`, `/semana?dia=<data>` ou `/busca?q=<texto>` leva à tela de login, sem mostrar nenhuma tarefa.                                                                                                                                                                                                                                                                                        | e2e                                                    |

**Casos adversariais não aplicáveis:** ID de outro usuário na URL ou na API — o fluxo do CA7 não recebe ID de tarefa na URL. As telas leem pela sessão, e a action de reordenar já recusa tarefas de outro usuário (CA15 da SPEC-125, sem mudança); entrada vazia ou inválida — esta issue não cria campo nem parâmetro novo, e os parâmetros `?dia=` e `?q=` já existentes continuam com a validação atual; duplo envio — esta issue não cria nem altera dados: só muda a ordem de leitura, e o envio da reordenação continua sendo o da SPEC-125; abuso de limite — não há regra com limite nesta issue.

## Fora de escopo

- Arrastar tarefas na agenda, nas atrasadas ou na busca: o arrasto continua só em `/tarefas`.
- Ordem manual entre dias diferentes ou entre tarefas e eventos.
- API de leitura respeitar a ordem manual ou expor `position`.
- Mudar a ordem das tarefas concluídas em `/tarefas` ou na busca.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/tasks/service.ts`:
  - `selectTasks` perde o parâmetro `order`. A ordem das abertas passa a ser sempre `due_date asc nulls last, position asc, created_at asc`, e a ordem `"due"` é removida.
  - `searchTasks` usa essa ordem.
  - `listTasksInRange` passa a ordenar por `due_date asc`, depois `completed_at is not null` (abertas primeiro), depois `position asc` para as abertas, depois `completed_at desc` para as concluídas, depois `created_at asc`. Ele continua numa consulta só, com as expressões SQL em `orderBy`, por exemplo `sql\`${task.completedAt} is not null\``, `sql\`case when ${task.completedAt} is null then ${task.position} end asc\``e`desc(task.completedAt)`.
  - `listOverdueTasks` ordena por `due_date asc, position asc, created_at asc`.
  - Os comentários de cada função citam a SPEC-128.
- `src/lib/agenda/build.ts`:
  - `compare` e `taskEntry` mudam. As tarefas ganham um grupo próprio, `TASK`, entre `UNTIMED_EVENT` e `TIMED`, e o desempate é o índice da tarefa na lista recebida do serviço, não a hora nem a criação.
  - O grupo `TIMED` passa a ter só eventos.
  - O comentário do topo passa a citar a SPEC-128.
- `src/lib/tasks/service.db.test.ts`: o teste do CA14 da SPEC-125 é substituído pelos testes do CA1 ao CA3, CA5 e CA6 desta spec, e o teste de `listOverdueTasks` ("sem hora antes") é ajustado à ordem manual.
- `src/lib/agenda/build.test.ts`: o teste "ordena: eventos sem hora, tarefas sem hora, depois por horário" é reescrito para o CA4, e o de desempate pela criação passa a conferir que a ordem recebida é mantida.
- `e2e/agenda.spec.ts`: o teste "mostra os itens do dia em ordem…" é ajustado à ordem em blocos (dia inteiro, tarefas, evento das 09:00), e entra o teste do CA7 (ou em `e2e/tasks.spec.ts`, junto do arrasto, reaproveitando o helper da alça) e o do CA8.
- `specs/SPEC-125.md`: o CA14 e a linha "Onde a ordem manual não vale" ganham a nota "substituído pela SPEC-128", e o histórico registra a mudança. A spec aprovada não muda em mais nada.

**Dados:** nenhuma mudança de tabela, coluna ou índice. A coluna `task.position` (migração `0014_task_position.sql`) já existe. As consultas da agenda filtram por `user_id` e `due_date`, cobertos por `task_user_due_date_idx`.

**Interfaces:**

- `listTasksInRange(userId, from, to): Promise<Task[]>`, `listOverdueTasks(userId, today): Promise<Task[]>` e `searchTasks(userId, query): Promise<{ open; completed }>`: as assinaturas não mudam, só a ordem do resultado.
- `buildDays(from, to, events, tasks): AgendaDay[]`: a assinatura não muda. A ordem de `tasks` passa a ser um dado de entrada que a função mantém dentro de cada dia.
- Telas (`day-view.tsx`, `week-view.tsx`, `month-view.tsx`, página de busca): sem mudança de código. Elas já mostram os itens na ordem recebida.

**Decisões:**

- **Ordem manual na agenda e nas atrasadas (recomendação da triagem):** a posição manual vale só dentro do mesmo dia, e a data ordena primeiro em hoje, semana, mês e atrasadas. O usuário respondeu "ordenação só no mesmo dia", e a regra é a mesma de `/tarefas` na SPEC-125. Alternativa descartada: ordem totalmente manual entre dias.
- **Busca (recomendação da triagem):** continua ordenada por data e, dentro do mesmo dia, respeita a ordem manual. O usuário respondeu "a busca, continuar por relevância de data, respeita a ordem manual". Alternativa descartada: a busca continuar na ordem por hora.
- **API de leitura (recomendação da triagem):** continua na ordem atual, sem expor `position`, porque a issue lista só as telas e a SPEC-125 mantém a API fora de escopo. Alternativa descartada: a API respeitar a ordem manual.
- **Tarefas e eventos no dia da agenda:** as tarefas formam um bloco único entre os eventos sem hora e os eventos com hora. Com a ordem manual, a hora da tarefa já não diz a posição dela. Intercalar tarefas e eventos pelo horário quebraria a ordem manual, ou poria uma tarefa das 08:00 depois de um evento das 14:00. O bloco fica onde hoje estão as tarefas sem hora. Alternativas descartadas: (a) manter a intercalação por horário e usar a ordem manual só para desempatar tarefas no mesmo horário, o que quase nunca acontece e não atende o pedido; (b) pôr todos os eventos primeiro e as tarefas no fim, o que afasta as tarefas do topo do dia.
- **Tarefas concluídas na agenda:** ficam abaixo das abertas do dia, pela conclusão mais recente, como a lista de concluídas de `/tarefas`. A posição guardada delas é antiga e não vale mais (SPEC-125: concluir tira a tarefa do grupo). Alternativa descartada: deixá-las na posição antiga, que pode colidir com as abertas e muda de sentido quando outras tarefas são arrastadas.
- **Ordem calculada no banco, e `buildDays` só a mantém:** a regra de ordem das tarefas fica num lugar só (`service.ts`), e a agenda não precisa conhecer `position`. Alternativa descartada: ordenar por `position` dentro de `buildDays`, o que duplicaria a regra das concluídas.

**Fontes da documentação:**

- drizzle-orm ^0.45.4: não verificada. O `orderBy` com `sql` e `asc`/`desc` é o mesmo já usado em `selectTasks` e `listTasksInRange`.
- gh 2.105.0: nenhum comando do `gh` no desenho técnico.

**ADR:** nenhum. A mudança só afeta a ordem de leitura das tarefas.

## Testes

- `src/lib/tasks/service.db.test.ts` (banco de teste):
  - CA1: duas tarefas no mesmo dia, das 08:00 e das 15:00. Arrastar a das 15:00 para antes da das 08:00 e conferir `listTasksInRange`. Também uma concluída no mesmo dia, que deve vir no fim.
  - CA2: atrasadas em dois dias, reordenando um deles.
  - CA3: abertas com data e sem data, e concluídas.
  - CA5: duas concluídas em momentos diferentes, e depois a reabertura de uma.
  - CA6: o mesmo conteúdo do teste atual do CA14 da SPEC-125, para a API.
- `src/lib/agenda/build.test.ts`: CA4, com um evento de dia inteiro, um evento das 06:00, uma tarefa das 22:00 recebida antes de uma das 07:00, e um evento com hora de 3 dias no dia do meio. Também a parte de montagem do CA5: as concluídas recebidas depois das abertas continuam depois.
- e2e:
  - CA7: três tarefas com a mesma data distante (ex.: 2099), arrastadas pelo teclado na alça `Reordenar <título>`, depois `/?dia=`, `/semana?dia=` e `/busca?q=`, conferindo a posição relativa pelos textos dos itens.
  - CA8: com `storageState` vazio, como em `e2e/login.spec.ts`.
- Comandos: `make test`, `make lint`, `make e2e`.

## Passos de produção

nenhum

## Riscos e dúvidas

- A hora deixa de ordenar as tarefas também na agenda. Uma tarefa nova das 08:00 entra no fim das tarefas do dia, abaixo de uma das 15:00, até a pessoa arrastá-la em `/tarefas`. Essa consequência já vem da SPEC-125 e agora aparece em todas as telas.
- O e2e da agenda que confere a ordem dos itens muda, e outros testes de componente (`day-view.test.tsx`, `src/app/(app)/page.test.tsx`) podem depender da ordem antiga. A implementação ajusta esses testes à regra desta spec.

## Histórico

- 2026-11-24: criação.
- 2026-11-24: aprovada.
- 2026-11-26: nota da #131 (SPEC-131), que cria o botão "Ordenar por data/hora" como única exceção.
