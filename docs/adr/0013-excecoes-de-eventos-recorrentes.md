# ADR 0013: Exceções de eventos recorrentes numa tabela própria, com a série dividida em "este e os próximos"

**Status:** proposto · **Data:** 2026-11-07 · **Origem:** issue #50

## Contexto

A F7 pede editar ou excluir "só este" e "este e os próximos" numa série. O ADR 0012 guarda a regra em duas colunas do `event` (`repeat` e `repeat_until`), não grava as ocorrências e identifica cada uma pelo par (`id`, `occurrenceDate`). A agenda, o agendador de lembretes e a API de leitura (F20) leem as ocorrências pelo `expandOccurrences`, e o PRD trata as exceções como risco de bugs.

## Decisão

- **"Só este":** uma linha em `event_exception` por série e data original (`occurrence_date`), cancelada ou com os campos da ocorrência copiados (título, descrição, local, datas e horas). Há uma exceção ativa por par, garantida por um índice único parcial.
- **Expansão:** o `src/lib/events/recurrence.ts` monta um `RRuleSet` com um `exdate` por exceção. As ocorrências editadas entram a partir das próprias linhas, com o `occurrenceDate` original.
- **"Este e os próximos":** a série original passa a terminar na véspera da ocorrência (`repeat_until`), e uma série nova começa nela. Na primeira ocorrência, é a própria série que muda.
- **Sobrevivência:** ao mudar a série, ou ao dividi-la, uma exceção fica (ou passa para a série nova) quando a data dela continua sendo uma ocorrência da regra. Se não for, ela é descartada.
- **Lembretes:** continuam na série. A ocorrência editada dispara os da série no próprio horário, e a cancelada não dispara.

## Alternativas consideradas

| Alternativa                                              | Por que não                                                                                                     |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Coluna `jsonb` de diferenças no `event`                  | O banco não valida as horas nem as datas, e achar uma ocorrência movida exigiria ler o JSON de todas as séries. |
| Ocorrência editada vira um evento avulso                 | Perde o vínculo com a série: editar "Todos" ou excluir a série não a alcançaria.                                |
| "Este e os próximos" como um corte dentro da mesma série | Mudaria o formato da regra do ADR 0012, e toda consulta teria de interpretar o corte.                           |
| Filtrar as exceções depois da expansão, sem `RRuleSet`   | O `nextOccurrence` e o `lastOccurrence` poderiam devolver uma data cancelada.                                   |

## Consequências

- Quem expande ocorrências (agenda, lista, agendador e, no M6, a API) passa as exceções da série ao `expandOccurrences`.
- Uma ocorrência movida para longe da data original é achada pelas datas da exceção, com um índice próprio.
- Dividir uma série cria um `id` novo. A API de leitura (F20) vai ver duas séries onde antes havia uma.
- Toda escrita numa exceção renova o `updated_at` da série, o que serve ao filtro "alterados desde" da F20.
