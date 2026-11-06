# SPEC-27: Vários lembretes por item

**Issue:** #27 · **PRD:** F9 (item 13 do fatiamento, M4) · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

A F9 do PRD pede "mais de um lembrete por evento ou tarefa (ex.: 1 dia antes e 15 minutos antes)". A #26 entrega o lembrete único, o agendador e o log de envio ([SPEC-26](https://github.com/ftenorio99/kairo/blob/feat/26-agendador-de-lembretes/specs/SPEC-26.md), ADR 0011), com um modelo já 1 para N e o limite na constante `MAX_REMINDERS_PER_ITEM = 1`. Esta issue sobe o limite e muda a tela para vários lembretes, sem mexer no banco nem no agendador. Ela depende da SPEC-26 como está publicada; se a SPEC-26 mudar no portão de aprovação, esta spec é ajustada.

## Objetivo

Cada evento e cada tarefa com hora pode ter até 5 lembretes, cada um enviado no próprio horário e registrado no log de envio da #26.

## Comportamento esperado

O campo **Lembrete** dos formulários de evento e de tarefa da SPEC-26 vira a lista **Lembretes**:

| Item                                                                       | O que a lista permite                                                                                                                                                            |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evento com hora, tarefa com data e hora                                    | De 0 a 5 lembretes, cada um com o seletor de antecedência da SPEC-26 (de "Na hora" a "1 semana antes") e o botão **Remover**. O botão **Adicionar lembrete** some ao chegar a 5. |
| Evento de dia inteiro, tarefa só com data, horário dos Ajustes configurado | No máximo 1 lembrete, "No dia anterior, às HH:MM", como na SPEC-26.                                                                                                              |
| Evento de dia inteiro, tarefa só com data, sem horário nos Ajustes         | Como na SPEC-26: sem lembrete, com o texto e o link para os Ajustes.                                                                                                             |
| Tarefa sem data                                                            | A lista não aparece.                                                                                                                                                             |

- Item novo vem sem lembretes; **Adicionar lembrete** cria uma linha com a primeira antecedência ainda não usada, na ordem da lista de opções.
- Os lembretes aparecem na ordem em que disparam: a maior antecedência primeiro (ex.: "1 dia antes" acima de "15 minutos antes"). Ao reabrir o item, a ordem é a mesma.
- Em cada seletor, as antecedências já usadas em outra linha do mesmo item ficam desabilitadas.
- Mudar o item de "com hora" para "sem hora" (ou o contrário) esvazia a lista, como na SPEC-26.
- Cada lembrete dispara e é registrado sozinho: um item com "1 dia antes" e "15 minutos antes" gera duas notificações e duas linhas em `reminder_delivery`.
- Remover um lembrete não afeta os outros do mesmo item: os que ficaram mantêm a mesma linha de `reminder` e o histórico de envio.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                   | Verificação                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| CA1 | `MAX_REMINDERS_PER_ITEM` passa a 5; a validação aceita de 0 a 5 antecedências distintas num item com hora e recusa, com erro no campo `reminders`: 6 ou mais; antecedência repetida; mais de 1 lembrete num item sem hora.                                                 | unitário (`src/lib/reminders/schema.test.ts`)          |
| CA2 | Criar e editar evento e tarefa grava até 5 lembretes na mesma transação do item; editar trocando um deles mantém o `id` dos que ficaram, faz a exclusão lógica do removido e insere o novo. O item devolvido traz `reminders` na ordem da maior antecedência para a menor. | unitário (serviços `*.db.test.ts`)                     |
| CA3 | Com dois lembretes vencidos no mesmo item, `runReminderTick` chama o `send` duas vezes e grava duas linhas em `reminder_delivery`, uma por lembrete, sem reenviar numa segunda chamada.                                                                                    | unitário (`src/lib/reminders/scheduler.db.test.ts`)    |
| CA4 | O formulário de evento e o de tarefa mostram a lista: adicionar até 5, remover, antecedências já usadas desabilitadas nos outros seletores, botão de adicionar escondido com 5, no máximo 1 lembrete em item sem hora e lista vazia ao trocar o tipo de horário.           | unitário (`event-form.test.tsx`, `task-form.test.tsx`) |
| CA5 | Criar um evento com "1 dia antes" e "15 minutos antes", salvar e reabrir mostra os dois, nessa ordem; remover um e salvar deixa só o outro.                                                                                                                                | e2e (`e2e/reminders.spec.ts`)                          |

## Fora de escopo

- **Mudanças no banco, no agendador e no log de envio:** são os da SPEC-26, sem alteração.
- **Mais de um horário para itens sem hora** (ex.: dois dias antes, ou no próprio dia): a resposta à pergunta 1 da triagem da #26 pediu um só horário nos Ajustes.
- **Antecedência livre** (digitar "45 minutos"): fica a lista de opções da SPEC-26.
- **Lembretes padrão por tipo de item:** a resposta 3 da triagem da #26 foi sem lembrete por padrão.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/reminders/options.ts`: `MAX_REMINDERS_PER_ITEM = 5`.
- `src/lib/reminders/schema.ts`: `remindersInput` recusa repetidos (`refine` com `new Set(values).size === values.length`) e limita a 1 quando o item não tem hora, na regra de compatibilidade que a SPEC-26 cria.
- `src/lib/reminders/service.ts`: `listItemReminders` ordena por `offset_minutes desc`. O `setItemReminders` da SPEC-26, por diferença, já trata vários valores; os testes passam a cobrir isso.
- `src/app/(app)/eventos/event-form.tsx` e `src/app/(app)/tarefas/task-form.tsx`: o seletor único vira uma lista. A lista fica num componente compartilhado, `src/components/reminders-field.tsx` (novo), usado pelos dois formulários.
- Testes: `src/lib/reminders/schema.test.ts`, `src/lib/reminders/scheduler.db.test.ts`, `src/lib/events/service.db.test.ts`, `src/lib/tasks/service.db.test.ts`, `src/components/reminders-field.test.tsx` (novo), `event-form.test.tsx`, `task-form.test.tsx` e `e2e/reminders.spec.ts`.

**Dados:** nenhuma mudança. As tabelas `reminder` e `reminder_delivery` da SPEC-26 já são 1 para N e travam por (lembrete, horário previsto).

**Interfaces:**

- `reminders?: ReminderValue[]` nas Server Actions de evento e tarefa, como na SPEC-26, agora com até 5 valores distintos.
- `RemindersField({ value, onChange, timed, allDayTime, error })`: `value: ReminderValue[]`; `timed` diz se o item tem hora; `allDayTime` é o horário dos Ajustes (`string | null`).

**Decisões:**

- **Reaproveitar o modelo, o agendador e o log da #26 sem mudança** (recomendação da triagem) — a SPEC-26 já define a tabela 1 para N e a trava por (lembrete, horário previsto). Alternativa descartada: um agendador ou log próprio para os lembretes extras.
- **Até 5 lembretes por item com hora; no máximo 1 em item sem hora** (recomendação da triagem) — 5 foi a resposta à pergunta 1; o item sem hora só tem o tipo "no dia anterior" da SPEC-26, e repetidos são recusados. Alternativa descartada: horários diferentes para itens sem hora, que a resposta da #26 não pediu.
- **Repetidos recusados na validação** (recomendação da triagem) — gerariam duas notificações iguais no mesmo instante. Alternativa descartada: aceitar e deduplicar no envio.
- **Lista com seletor e botão de remover por lembrete, mais "Adicionar lembrete", na ordem em que disparam** (recomendação da triagem) — reaproveita o seletor da SPEC-26. Alternativa descartada: campo de texto livre.
- **Componente `RemindersField` compartilhado pelos dois formulários** — a lista é a mesma no evento e na tarefa, e um componente só evita duas cópias da regra de antecedências desabilitadas. Alternativa descartada: a lista escrita dentro de cada formulário.
- **Antecedências já usadas desabilitadas nos outros seletores, em vez de só recusar ao salvar** — o erro de repetido não chega a acontecer na tela, e a validação do servidor continua valendo para quem chamar a action direto. Alternativa descartada: só a mensagem de erro ao salvar.

**Fontes da documentação:** nenhuma biblioteca nova; as decisões de biblioteca são as da SPEC-26.

**ADR:** nenhum novo; vale o ADR 0011 da #26.

## Testes

- `src/lib/reminders/schema.test.ts`: 0, 1 e 5 lembretes válidos; 6 recusado; repetido recusado; 2 em item sem hora recusado. (CA1)
- `src/lib/events/service.db.test.ts` e `src/lib/tasks/service.db.test.ts`: gravar 2 e depois trocar 1 mantém o `id` do que ficou; ordem de `reminders`. (CA2)
- `src/lib/reminders/scheduler.db.test.ts`: item com dois lembretes vencidos gera dois envios e duas linhas, sem reenvio. (CA3)
- `src/components/reminders-field.test.tsx`, `event-form.test.tsx` e `task-form.test.tsx`: adicionar, remover, desabilitados, limite, item sem hora, troca do tipo de horário. (CA4)
- `e2e/reminders.spec.ts`: o fluxo do CA5.
- Comandos: `make test`, `make lint` e `make e2e`.

## Riscos e dúvidas

- **Dependência da SPEC-26:** esta spec assume os nomes e o modelo da SPEC-26 publicada (`reminder`, `MAX_REMINDERS_PER_ITEM`, `ReminderValue`, `setItemReminders`). Se a SPEC-26 mudar no portão, ajuste esta spec antes de aprová-la.
- **Ordem de implementação:** a #27 só começa depois do merge da #26; a branch desta issue deve ser atualizada com a `main` antes de implementar.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
