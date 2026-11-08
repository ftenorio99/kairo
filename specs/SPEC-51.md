# SPEC-51: Tarefas recorrentes

**Issue:** #51 · **PRD:** F10 (item 16 do fatiamento, M5) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-07

## Contexto

A F10 do PRD pede: "Ao concluir uma tarefa recorrente, a próxima ocorrência é criada com a nova data". A #49 (SPEC-49, ADR 0012) criou a repetição dos eventos, com as colunas `repeat` e `repeat_until`, as quatro frequências e a `rrule` isolada em `src/lib/events/recurrence.ts`, e já previu que as tarefas recorrentes partiriam dela. As tarefas têm vencimento opcional (F2), listas (F11) e até 5 lembretes (F9, SPEC-27). Na triagem, o usuário escolheu que a próxima data pula as datas que já passaram.

## Objetivo

Uma tarefa com data pode repetir todo dia, toda semana, todo mês ou todo ano. Concluí-la cria a próxima tarefa da série com a nova data, e a concluída fica no histórico.

## Comportamento esperado

**Formulário de tarefa** (criar e editar, em `/tarefas`):

- Com uma data preenchida, aparecem **Repetir** ("Não repete", "Todo dia", "Toda semana", "Todo mês", "Todo ano") e, com uma repetição escolhida, **Até** (data, opcional). São os mesmos campos e opções do formulário de evento (SPEC-49).
- Sem data, os dois campos somem. Apagar a data limpa **Repetir** e **Até**, como já acontece com a lista de lembretes (SPEC-27). Voltar para "Não repete" limpa o **Até**.
- Ao editar, os campos vêm com a regra salva.

**Erros de validação** (embaixo do campo):

| Situação                                               | Campo         | Mensagem                                   |
| ------------------------------------------------------ | ------------- | ------------------------------------------ |
| **Até** antes da data da tarefa                        | `repeatUntil` | "A repetição termina antes do início."     |
| **Até** preenchido com "Não repete"                    | `repeatUntil` | "Escolha a repetição antes da data final." |
| Repetição numa tarefa sem data                         | `repeat`      | "Informe a data para repetir a tarefa."    |
| Edição parcial que manda a repetição sem mandar a data | `repeat`      | "Envie a data junto com a repetição."      |

**Concluir uma tarefa recorrente** (em `/tarefas` ou na visão do dia):

1. A tarefa recebe `completed_at`, sai da regra (`repeat` e `repeat_until` viram `null`) e vai para as concluídas, como hoje.
2. A próxima data é a primeira data da regra **depois do vencimento** e **não antes de hoje** (America/Sao_Paulo). A regra parte do vencimento da tarefa concluída e mantém o dia da semana, do mês ou do ano dela.

   | Tarefa                | Vencimento | Concluída em           | Próxima                     |
   | --------------------- | ---------- | ---------------------- | --------------------------- |
   | Todo dia              | 02/11      | 07/11                  | 07/11                       |
   | Todo dia              | 07/11      | 07/11                  | 08/11                       |
   | Toda semana (segunda) | 26/10      | sáb. 07/11             | seg. 09/11                  |
   | Toda semana (segunda) | seg. 09/11 | sáb. 07/11 (adiantada) | seg. 16/11                  |
   | Todo mês (dia 31)     | 31/10      | 07/11                  | 31/12 (novembro não tem 31) |

3. Se existir essa data e ela não passar do **Até**, nasce uma tarefa nova. Ela vem com o título, a descrição, a lista, a hora, a regra e os lembretes da concluída (as mesmas antecedências, calculadas sobre a nova data pelo agendador). Sem próxima data, nada é criado e a série termina.

**Reabrir** uma tarefa recorrente concluída a deixa como tarefa comum, sem regra. A tarefa já criada não muda, e concluir de novo a reaberta não cria outra.

**Excluir** uma tarefa recorrente exclui só ela e encerra a série, sem pergunta de alcance.

**Lista de `/tarefas`:** a linha de uma tarefa com regra mostra, abaixo do vencimento, o resumo "Repete toda semana", com ", até 20/12/2026" quando houver fim. É o mesmo texto de `/eventos`.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                      | Verificação                                                                                       |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| CA1 | `nextRepeatDate(rule, due, today)` devolve a próxima data da tabela do passo 2: atrasada, no dia, adiantada, mensal no dia 31, anual em 29/02 e `null` quando passa do **Até**. Com `TZ=UTC` e `TZ=America/Sao_Paulo`, o resultado é o mesmo. | unitário (`src/lib/events/recurrence.test.ts`)                                                    |
| CA2 | A validação recusa, com as mensagens da tabela de erros: **Até** antes da data, **Até** sem repetição, repetição sem data e, na edição parcial, repetição sem a data. Uma tarefa com data, "Toda semana" e **Até** válido é aceita.           | unitário (`src/lib/tasks/schema.test.ts`)                                                         |
| CA3 | Concluir uma tarefa semanal com lista, hora e dois lembretes grava `completed_at` e tira a regra da concluída. Cria uma tarefa aberta com a próxima data, o mesmo título, a descrição, a lista, a hora, a regra e os dois lembretes.          | unitário (`src/lib/tasks/service.db.test.ts`)                                                     |
| CA4 | Concluir, reabrir e concluir de novo deixa uma tarefa nova só. Duas conclusões simultâneas da mesma tarefa (`Promise.all`) também criam uma só.                                                                                               | unitário (`src/lib/tasks/service.db.test.ts`)                                                     |
| CA5 | Concluir a última ocorrência antes do **Até** não cria tarefa. Concluir uma tarefa sem regra continua como hoje.                                                                                                                              | unitário (`src/lib/tasks/service.db.test.ts`)                                                     |
| CA6 | Criar e editar gravam e devolvem `repeat` e `repeatUntil`. Editar tirando a data grava os dois como `null`. O banco recusa `repeat` sem `due_date`, `repeat_until` sem `repeat` e `repeat_until` antes de `due_date`.                         | unitário (`src/lib/tasks/service.db.test.ts`)                                                     |
| CA7 | O formulário mostra **Repetir** só com data e **Até** só com uma repetição. Apagar a data e voltar para "Não repete" limpam os campos, e editar vem com a regra salva. A linha da tarefa mostra o resumo "Repete toda semana, até …".         | unitário (`src/app/(app)/tarefas/task-form.test.tsx`, `src/app/(app)/tarefas/task-item.test.tsx`) |
| CA8 | Ponta a ponta: criar em `/tarefas` uma tarefa "Toda semana" com vencimento hoje e concluí-la. A lista de abertas mostra a mesma tarefa com vencimento daqui a 7 dias e o resumo "Repete toda semana", e a concluída aparece em concluídas.    | e2e (`e2e/tasks.spec.ts`)                                                                         |

## Fora de escopo

- **Mostrar as ocorrências futuras de uma tarefa** na agenda ou na visão mensal: só existe a tarefa em aberto da série (recomendação 3 da triagem).
- **Ocorrências expandidas de tarefas na API de leitura (F20):** é do M6. A regra continua legível na tarefa aberta (ADR 0014).
- **Intervalo ("a cada 2 semanas"), vários dias da semana e "depois de N ocorrências":** como na SPEC-49.
- **Repetir a partir da data de conclusão** (o "a cada 7 dias depois de feita"): a resposta à pergunta 1 da triagem foi manter o calendário da regra.
- **Tarefas sem data que repetem:** a regra parte da data (recomendação 2 da triagem).
- **Exceções "só este" e "este e os próximos":** são da F7, de eventos (#50).
- **Prioridade (F12):** ainda não existe no código, então a tarefa nova não tem prioridade para copiar.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/tasks-schema.ts`: colunas `repeat` e `repeat_until` e os checks da seção Dados.
- `drizzle/0009_task_recurrence.sql` e `drizzle/meta/`: migração gerada pelo `drizzle-kit generate`, com o nome mudado para esse. Se a #50 entrar antes, use o próximo número livre.
- `src/lib/events/recurrence.ts`: função nova `nextRepeatDate`. Continua sendo o único módulo que conhece a `rrule`.
- `src/lib/tasks/types.ts`: `Task` ganha `repeat: Repeat | null` e `repeatUntil: string | null`, com o `Repeat` de `src/lib/events/types.ts`.
- `src/lib/tasks/schema.ts`:
  - campos `repeat` e `repeatUntil` no `createTaskInput` e no `updateTaskInput`;
  - uma regra nova, `checkRepeat`, com as mensagens da tabela;
  - as mensagens de **Até** são as constantes de `src/lib/events/schema.ts`.
- `src/lib/tasks/service.ts`:
  - `toTask` lê as colunas; `createTask` e `updateTask` as gravam;
  - tirar a data tira a regra, como já acontece com a hora;
  - `completeTask` passa a rodar numa transação (seção Consultas).
- `src/lib/tasks/format.ts`: nada novo. A linha usa o `formatRepeat` de `src/lib/events/format.ts`, que recebe `{ repeat, repeatUntil }`.
- `src/app/(app)/tarefas/task-form.tsx`: campos **Repetir** (`<select>` com `SELECT_CLASS` e `REPEAT_OPTIONS`, como em `src/app/(app)/eventos/event-form.tsx`) e **Até** (`Input type="date"`), dentro do bloco que hoje só aparece com data.
- `src/app/(app)/tarefas/task-item.tsx`: linha com o `formatRepeat(task)`.
- `src/app/actions/tasks.ts`: sem mudança de assinatura. O `completeTask` passa o "hoje" ao serviço (`todayInSaoPaulo()`), como o `listEvents`.
- `docs/adr/0014-tarefas-recorrentes.md` (novo). O número 0013 está reservado ao ADR da #50, que está em revisão.
- Fixtures que montam `Task` à mão ganham os dois campos: `src/app/agenda/fixtures.ts` e os testes que importam o tipo (procurar por `Task` e por `reminders: []` em `src/`).
- Testes: `src/lib/events/recurrence.test.ts`, `src/lib/tasks/schema.test.ts`, `src/lib/tasks/service.db.test.ts`, `src/app/(app)/tarefas/task-form.test.tsx`, `src/app/(app)/tarefas/task-item.test.tsx` e `e2e/tasks.spec.ts`. Conferido na `main`: todos existem.

**Dados:** migração na tabela `task`, sem perda de dados (as colunas novas começam nulas):

- `repeat text`, com o check `task_repeat_valid`: `repeat in ('daily', 'weekly', 'monthly', 'yearly')`.
- `repeat_until date`.
- Check `task_repeat_requires_date`: `repeat is null or due_date is not null`.
- Check `task_repeat_until_valid`: `repeat_until is null or (repeat is not null and repeat_until >= due_date)`.
- Nenhum índice novo.

**Interfaces:**

- `nextRepeatDate(rule: { repeat: Repeat; repeatUntil: string | null }, due: string, today: string): string | null`: a primeira data de uma regra com `DTSTART` em `due` que seja maior que `due`, maior ou igual a `today` e menor ou igual ao `repeatUntil`. Usa `RRule.after` no horário flutuante do ADR 0012.
- `completeTask(userId, id, today): Promise<Task | null>` no serviço: devolve a tarefa concluída, como hoje.
- Server Actions de tarefa: `repeat?: Repeat | null` e `repeatUntil?: string | null`. Na criação, ausentes valem `null`. Na edição parcial, ausentes mantêm o que está gravado, como os outros campos (SPEC-10).

**Consultas:**

- `completeTask`, numa transação:
  1. `update task set completed_at = now(), updated_at = now() where <ativa do dono> and completed_at is null returning *`. O `returning` traz a linha ainda com a regra.
  2. Sem linha (já concluída, de outro usuário ou excluída): devolve a tarefa como está (`getTask`) ou `null`, sem criar nada. Isso mantém o "concluir de novo mantém a data da primeira conclusão" de hoje.
  3. Com linha e com regra: `update task set repeat = null, repeat_until = null` na mesma tarefa, calcula o `nextRepeatDate` e, havendo data, insere a tarefa nova e grava os lembretes com o `setItemReminders`.

  O `update` do passo 1 trava a linha até o fim da transação. Uma segunda conclusão simultânea espera, encontra `completed_at` preenchido e não cria nada (CA4).

**Decisões:**

- **As mesmas repetições da #49, com Até opcional e inclusivo, a partir da data de vencimento** (recomendação da triagem). A SPEC-49 e o ADR 0012 já fixaram a regra para os eventos e preveem o uso pela #51. Alternativa descartada: um conjunto próprio para tarefas, que divergiria dos eventos sem motivo.
- **Só tarefa com data repete; os campos somem sem data** (recomendação da triagem). A regra parte da data (SPEC-49), e a lista de lembretes já some sem data (SPEC-27). Alternativa descartada: tarefa sem data repetindo a partir da conclusão, que a F10 não pede.
- **Uma linha por ocorrência, criada na conclusão, com título, descrição, lista, hora, lembretes e regra** (recomendação da triagem). A F10 diz que "a próxima ocorrência é criada com a nova data". Alternativa descartada: reaproveitar a mesma linha mudando a data, o que apaga o histórico de conclusão.
- **A regra passa para a tarefa nova; reabrir deixa uma tarefa comum** (recomendação da triagem). Assim, concluir, reabrir e concluir não duplica. Alternativa descartada: apagar a próxima ao reabrir, o que perderia o que já tiver mudado nela.
- **Sem próxima data dentro do Até, concluir não cria nada** (recomendação da triagem). O **Até** é inclusivo (SPEC-49). Alternativa descartada: nenhuma.
- **Resumo "Repete toda semana" na lista de `/tarefas`** (recomendação da triagem). Reaproveita o `formatRepeat` da SPEC-49. Alternativa descartada: um ícone sem texto.
- **Excluir encerra a série, sem pergunta de alcance** (recomendação da triagem). Só existe uma tarefa aberta por série. Alternativa descartada: perguntar o alcance, que aqui não teria efeito diferente.
- **A próxima data é a primeira data da regra depois do vencimento e não antes de hoje** (resposta do usuário à pergunta 1 da triagem). Mantém o calendário da regra e não empilha tarefas atrasadas. Alternativas descartadas: a próxima data depois do vencimento mesmo já passada, ou a data da conclusão mais o intervalo.
- **A regra mora no serviço, no `completeTask`.** A visão do dia (SPEC-17) e `/tarefas` chamam a mesma action, então as duas criam a próxima tarefa. Alternativa descartada: criar a próxima pela tela, que deixaria a agenda de fora.
- **`nextRepeatDate` em `src/lib/events/recurrence.ts`, sem mover o módulo.** O ADR 0012 o fixa como único lugar da `rrule`, e a tarefa só precisa de uma função a mais. Alternativa descartada: mover o módulo para `src/lib/recurrence/`, que mexeria em todos os imports de eventos sem ganho nesta issue.
- **Duas escritas na mesma transação, com a regra lida no `returning` da primeira.** O `update ... where completed_at is null` já trava a linha e decide quem conclui, sem API nova de bloqueio. Alternativa descartada: `select ... for update`, que a doc do Drizzle consultada não cobre.

**Fontes da documentação:**

- rrule 2.8.1 (`package.json`) — Context7 `/jkbrzt/rrule`: "Important: Use UTC dates" e o padrão do ADR 0012. O `RRule.prototype.after(dt, inc)` já é usado pelo `nextOccurrence`. Versão não confirmada: a doc do Context7 não separa por versão.
- drizzle-orm ^0.45.4 — Context7 `/drizzle-team/drizzle-orm-docs`, "Running a PostgreSQL transaction with db.transaction": todas as instruções do callback rodam numa transação só, com o `tx`. Versão não confirmada.
- zod ^4.6.7 — sem decisão nova: segue o `superRefine` com `when` de `src/lib/tasks/schema.ts`.

**ADR:** `docs/adr/0014-tarefas-recorrentes.md` (proposto): a tarefa recorrente é uma linha por ocorrência, criada na conclusão, e a regra passa para a tarefa aberta. Ele vale também para a F20, que vai expandir as ocorrências futuras a partir da tarefa aberta.

## Testes

- `make test`:
  - `recurrence.test.ts`: o CA1, com os casos da tabela e os dois fusos;
  - `schema.test.ts` (tarefas): o CA2;
  - `service.db.test.ts` (tarefas): CA3 a CA6, com o `today` fixo passado ao serviço;
  - `task-form.test.tsx` e `task-item.test.tsx`: o CA7.
- `make e2e`: o CA8 em `e2e/tasks.spec.ts`, com as datas calculadas a partir de hoje e os localizadores com `exact: true` nos nomes curtos ("Repetir", "Até").
- `make lint`.

## Riscos e dúvidas

- **Migração em paralelo com a #50:** a #50 também cria a `0009`. A que entrar depois renumera a sua e gera de novo o `drizzle/meta/`. A mesma coisa vale para o número do ADR.
- **Concluir pela agenda:** a visão do dia chama o `completeTask` e faz `refresh()`. A tarefa nova aparece no dia da próxima data, e não no dia aberto. Se o vencimento for hoje (atrasada "todo dia"), ela aparece na hora no mesmo dia, o que é o esperado.
- **Fixtures:** o `Task` ganha campos obrigatórios. Os testes e fixtures que o montam à mão quebram no `tsc` até serem atualizados.

## Histórico

- 2026-11-07: criação.
- 2026-11-07: aprovada.
