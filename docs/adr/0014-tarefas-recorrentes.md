# ADR 0014: Tarefa recorrente como uma linha por ocorrência, criada na conclusão

**Status:** proposto · **Data:** 2026-11-07 · **Origem:** issue #51

## Contexto

A F10 pede que, "ao concluir uma tarefa recorrente, a próxima ocorrência é criada com a nova data". O ADR 0012 guarda a repetição dos eventos em duas colunas (`repeat` e `repeat_until`) e expande as ocorrências sem gravá-las, porque um evento não é concluído. A tarefa é diferente: cada ocorrência tem a própria conclusão, e o histórico de concluídas precisa delas. A API de leitura (F20) vai entregar as tarefas recorrentes "como ocorrências expandidas dentro de um intervalo de datas".

## Decisão

- **Modelo:** a tabela `task` ganha as mesmas colunas do `event`, `repeat` e `repeat_until`, com a regra partindo do `due_date`. Só tarefa com data repete.
- **Uma linha por ocorrência:** concluir grava a conclusão e cria uma tarefa nova com a próxima data. A nova data é calculada pelo `nextRepeatDate` de `src/lib/events/recurrence.ts`.
- **A regra mora na tarefa aberta:** ao concluir, a regra sai da concluída e vai para a nova. Uma série tem no máximo uma tarefa aberta, e reabrir uma concluída a deixa como tarefa comum.
- **Próxima data:** a primeira data da regra depois do vencimento e não antes de hoje. O calendário da regra (dia da semana, do mês ou do ano) é mantido.

## Alternativas consideradas

| Alternativa                                                                       | Por que não                                                                               |
| --------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| Uma linha só, com a data andando a cada conclusão                                 | Apaga o histórico de conclusões, que a lista de concluídas mostra.                        |
| Expandir as ocorrências como nos eventos, com a conclusão numa tabela de exceções | A F10 descreve criar a próxima; tarefas atrasadas virariam ocorrências infinitas abertas. |
| A regra fica em todas as tarefas da série                                         | Concluir, reabrir e concluir de novo criaria tarefas em dobro.                            |

## Consequências

- A agenda e a visão mensal mostram só a tarefa aberta da série, sem ocorrências futuras.
- A F20 expande as ocorrências futuras a partir da tarefa aberta, com a mesma regra, e entrega as concluídas como linhas próprias.
- A série não tem um id próprio. Ligar as tarefas de uma mesma série, se a F20 precisar, pede uma coluna nova.
