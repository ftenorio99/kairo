# ADR 0012: Recorrência em duas colunas, expandida em TypeScript com a rrule em horário flutuante

**Status:** proposto · **Data:** 2026-11-06 · **Origem:** issue #49

## Contexto

A F7 do PRD pede eventos que repetem todo dia, toda semana, todo mês ou todo ano, com fim opcional, e depois exceções ("só este", "este e os próximos", #50). O PRD manda usar uma biblioteca do padrão RRULE para conter os bugs de exceção. As ocorrências vão ser lidas pelas visões do dia, da semana e do mês (#17, #52), pela lista de eventos, pelo agendador de lembretes (ADR 0011) e pela API de leitura (F20), que entrega "ocorrências expandidas dentro de um intervalo de datas". O evento guarda data e hora locais, sem fuso (ADR 0006), e o servidor pode rodar em UTC.

## Decisão

- **Modelo:** a regra fica em duas colunas da tabela `event`: `repeat` (`daily`, `weekly`, `monthly`, `yearly` ou nulo) e `repeat_until` (`date` inclusiva, ou nulo para sem fim). As ocorrências nunca são gravadas.
- **Expansão:** um único módulo, `src/lib/events/recurrence.ts`, expande a regra num intervalo de datas com a biblioteca `rrule`, só em datas e em horário flutuante (`DTSTART` e `UNTIL` em `Date.UTC`, leitura com `getUTC*`). As horas e a duração vêm do evento original.
- **Ocorrência:** é um `CalendarEvent` com as datas deslocadas e o campo `occurrenceDate`, a data de início da ocorrência. O `id` continua sendo o da série.

## Alternativas consideradas

| Alternativa                              | Por que não                                                                                                                                    |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Coluna `rrule text` com a regra RFC 5545 | O SQL não filtra séries pelo fim sem interpretar o texto, e a validação teria de cobrir a string inteira. A F7 só precisa de frequência e fim. |
| Gravar cada ocorrência como uma linha    | Uma série sem fim não tem última linha, e editar a série reescreveria todas.                                                                   |
| Expandir no Postgres (`generate_series`) | Duplica a regra entre SQL e TypeScript. O agendador e a API precisariam da mesma conta nos dois lados.                                         |
| Expansão feita à mão, sem biblioteca     | Resolve as quatro frequências, mas a #50 teria de trocá-la para as exceções, contra a mitigação do PRD.                                        |

## Consequências

- Quem precisa de ocorrências (agenda, visão mensal, agendador, API) chama o `expandOccurrences` com um intervalo; ninguém expande a série inteira.
- Uma ocorrência se identifica por (`id`, `occurrenceDate`). As exceções da #50 e as tarefas recorrentes da #51 partem desse par.
- A biblioteca nunca recebe um `Date` com hora local: a troca do fuso do processo não muda o dia das ocorrências.
- As séries não têm índice próprio. Se o número de séries crescer muito, um índice parcial em `repeat is not null` resolve.
