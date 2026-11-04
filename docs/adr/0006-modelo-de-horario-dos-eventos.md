# ADR 0006: Modelo de horário dos eventos (data e hora locais de início e fim, dia inteiro sem hora)

**Status:** proposto · **Data:** 2026-11-04 · **Origem:** issue #16

## Contexto

Os eventos da F3 têm início, fim, local e descrição. Na triagem da #16, o usuário decidiu que um evento pode ser de dia inteiro (sem hora) e que o fim pode cair em outro dia. O jeito de guardar o horário vai ser lido pela visão do dia e da semana (#17), pela recorrência no padrão RRULE (itens 14 e 15), pelos lembretes (#26) e pela API de leitura (F20). Uma escolha errada agora custaria uma migração com dados depois. O PRD fixa um fuso só (America/Sao_Paulo), e o ADR 0004 manda guardar datas e horas "de calendário" em colunas `date` e `time` locais, sem fuso.

## Decisão

O evento guarda o início e o fim em quatro colunas locais, sem fuso: `start_date` e `end_date` (`date`, obrigatórias), e `start_time` e `end_time` (`time`, opcionais).

- **Dia inteiro:** é o evento sem hora, com `start_time` e `end_time` nulos. Não existe uma coluna própria para isso. Um check obriga as duas horas a serem nulas juntas ou preenchidas juntas.
- **Data de fim do dia inteiro:** é inclusiva. Um evento de sexta a domingo tem `start_date` na sexta e `end_date` no domingo.
- **Ordem:** o fim vem depois do início. No evento com hora, o fim é estritamente posterior (sem duração zero). No de dia inteiro, `end_date` é igual a `start_date` ou posterior. Um check no banco garante as duas regras.
- **Instantes:** quem precisar de um instante absoluto, como o horário de disparo de um lembrete, converte a data e a hora locais no fuso America/Sao_Paulo no servidor.

## Alternativas consideradas

| Alternativa                                                   | Por que não                                                                                                                                                     |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `start_at` e `end_at` em `timestamptz`, com `all_day boolean` | Contraria o ADR 0004. O dia inteiro precisaria de uma hora inventada (meia-noite), e o RRULE com horário "flutuante" exigiria converter o fuso em toda leitura. |
| Uma coluna `tstzrange` com o intervalo                        | Mesma questão de fuso, e o Drizzle não tem um tipo pronto para ela.                                                                                             |
| Coluna `all_day` explícita, além das horas                    | Cria uma terceira regra para manter em sincronia (`all_day` contra as horas nulas) sem informação nova.                                                         |
| Data de fim exclusiva no dia inteiro (como o iCalendar)       | O usuário digita e lê o último dia do evento. A data exclusiva só importa para o .ics, e a importação de convites (F19, fora do MVP) pode converter na hora.    |

## Consequências

- **Eventos que ocupam um dia:** são os que têm `start_date <= dia` e `end_date >= dia`. A #17 e a visão mensal (F8) usam essa mesma regra de sobreposição.
- **Ordem dentro de um dia:** os eventos sem hora vêm antes dos com hora, como as tarefas sem hora (F4).
- **Lembretes (#26):** calculam o instante de disparo a partir da data e da hora locais, no fuso America/Sao_Paulo. Os de dia inteiro precisam de uma regra própria, que fica para a spec deles.
- **Recorrência (item 14):** a regra se aplica sobre data e hora locais. A duração de cada ocorrência vem da diferença entre início e fim.
- **Mudança de fuso:** se um dia o app tiver mais de um fuso, uma decisão nova vai substituir esta (fora do escopo do PRD).
