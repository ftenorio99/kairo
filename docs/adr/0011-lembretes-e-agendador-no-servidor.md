# ADR 0011: Lembretes em tabela própria, agendador no processo do servidor e log de envio no banco

**Status:** proposto · **Data:** 2026-11-06 · **Origem:** issue #26

## Contexto

A F5 do PRD pede notificação push no horário do lembrete de um evento ou tarefa, e a F9 pede vários lembretes por item. Os requisitos não funcionais pedem atraso de no máximo 1 minuto e um log de cada envio (horário previsto, enviado, resultado), que mede a meta de ≥ 99% do PRD. Pesam:

- o deploy é um único contêiner do app no Hetzner (ADR 0007), sem fila nem cron à parte;
- datas e horas dos itens são locais, sem fuso (ADR 0004, ADR 0006);
- o envio já existe e é único: `sendPushToUser` (ADR 0010);
- a #27 (vários lembretes por item) e a recorrência (F7, F10) vão ler o mesmo modelo.

## Decisão

- **Modelo:** os lembretes ficam na tabela `reminder`, ligada a um evento ou a uma tarefa (1 para N), com a antecedência em minutos (`offset_minutes`) ou `null` para "no dia anterior", no horário que o usuário escolhe nos Ajustes (tabela `user_preference`). O instante do disparo nunca é guardado: é calculado a cada verificação a partir do item e das preferências atuais, em America/Sao_Paulo.
- **Agendador:** um laço no próprio processo do servidor Node, iniciado pelo `register` do `src/instrumentation.ts`, que verifica a cada 30 s os lembretes vencidos. Atraso de até 1 hora ainda envia; mais que isso é registrado como `missed`.
- **Log e trava:** cada disparo (lembrete + horário previsto) é uma linha de `reminder_delivery`, com `unique (reminder_id, scheduled_for)`. Quem consegue inserir a linha envia; as outras instâncias não. Falhas, falta de aparelho e `missed` também vão para o log de erros do ADR 0008.
- **Exceção ao ADR 0004:** `user_preference` não tem `deleted_at`: é uma linha por usuário, atualizada por upsert. `reminder` segue o ADR 0004.

## Alternativas consideradas

| Alternativa                                        | Por que não                                                                                                                     |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Coluna de lembrete no evento e na tarefa           | A #27 teria de migrar para tabela.                                                                                              |
| Guardar o instante do disparo calculado na criação | Fica errado quando o item muda de horário ou o horário dos Ajustes muda; exige recalcular em toda escrita.                      |
| Contêiner ou cron à parte (ou `pg_cron`)           | Mais uma peça para implantar e monitorar num projeto de um contêiner só; o cron de minuto em minuto encosta no limite de 1 min. |
| Fila com jobs agendados (ex.: pg-boss, BullMQ)     | Dependência e infraestrutura a mais para um usuário e poucos lembretes por dia.                                                 |
| Log só em stdout                                   | Não dá para medir a meta de ≥ 99% nem servir de trava contra envio em dobro.                                                    |

## Consequências

- O agendador para durante deploys e reinícios; o que vencer nesse intervalo sai na volta (até 1 hora) ou fica `missed` no log.
- Toda instância do servidor roda o laço; a trava do log impede envio em dobro, então mais de uma instância é segura.
- Ambientes que não devem mandar push, como o e2e, desligam o laço com `REMINDER_SCHEDULER=off`.
- A #27 só sobe o limite de lembretes por item e a tela; a recorrência vai decidir como o lembrete vale para cada ocorrência, a partir do mesmo cálculo de instante.
