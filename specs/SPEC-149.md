# SPEC-149: destaque para tarefas vencidas

**Issue:** #149 · **PRD:** F2, F4 · **Fonte do escopo:** — · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** rascunho · **Atualizada em:** 2026-12-10

## Contexto

A tela de tarefas (F2) e a visão do dia (F4) devem mostrar de relance o que ficou para trás. Hoje o `dueStatus` (`src/lib/tasks/format.ts`) compara só a data, então uma tarefa de hoje com a hora já passada ainda aparece como "Hoje", e a lista "Itens do dia" não destaca nada.

## Objetivo

Toda tarefa não concluída cujo vencimento já passou aparece destacada, com o texto "Vencida", na tela de tarefas e na visão do dia.

## Comportamento esperado

"Agora" é a data e a hora (com precisão de minuto) em America/Sao_Paulo no momento em que o servidor monta a tela.

| Tarefa                                                               | Situação                           |
| -------------------------------------------------------------------- | ---------------------------------- |
| não concluída, data anterior a hoje (com ou sem hora)                | vencida                            |
| não concluída, data de hoje, hora anterior ao minuto atual           | vencida                            |
| não concluída, data de hoje, hora igual ao minuto atual ou posterior | não vencida ("Hoje")               |
| não concluída, data de hoje, sem hora                                | não vencida ("Hoje"); vence amanhã |
| não concluída, data futura                                           | não vencida                        |
| sem data                                                             | não vencida, sem chip              |
| concluída, qualquer data e hora                                      | nunca vencida                      |

O destaque é o chip em âmbar (`--warning`, texto e contorno) com a palavra "Vencida" em texto visível.

## Telas

### tarefas-vencidas

**Rota:** /tarefas

**O que aparece:**

- Em cada tarefa vencida, o chip de vencimento em âmbar com "Vencida", a data e a hora (se houver). Substitui o texto "Atrasada" de hoje.
- Tarefa de hoje não vencida continua com o chip "Hoje"; futura continua com o chip neutro.

**Ações:**

- Concluir uma tarefa vencida → ela vai para "Concluídas" com o chip neutro, sem "Vencida".
- Reabrir uma tarefa com vencimento passado → volta a aparecer como "Vencida".

**Estados:**

| Estado | Como chegar                                                                                    | Captura |
| ------ | ---------------------------------------------------------------------------------------------- | ------- |
| padrao | uma tarefa aberta com data passada e hora, uma com data passada sem hora e uma com data futura | sim     |

**Referência:** nenhuma

### dia-vencidas

**Rota:** / (e /?dia=AAAA-MM-DD)

**O que aparece:**

- Em "Itens do dia", cada tarefa vencida ganha, abaixo do título, o chip âmbar só com "Vencida" (a data está no título da tela e a hora na coluna de horário). Vale para hoje e para um dia passado.
- Tarefa não vencida e evento não mudam.
- A seção "Atrasadas (N)", só em hoje, mantém o título; o chip de cada tarefa dela passa a dizer "Vencida" com a data (e a hora, se houver).

**Ações:**

- Concluir uma tarefa vencida → o chip "Vencida" some do item.

**Estados:**

| Estado | Como chegar                                                  | Captura |
| ------ | ------------------------------------------------------------ | ------- |
| padrao | /?dia= num dia passado com uma tarefa aberta e uma concluída | sim     |

**Referência:** nenhuma

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                     | Verificação                                         |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| CA1  | Tarefa aberta com data anterior a hoje, com ou sem hora, é vencida                                                                                                                           | unitário: `format.test.ts`                          |
| CA2  | Com agora = 14:00, tarefa aberta de hoje às 13:59 é vencida; às 14:00 e às 14:01 não é                                                                                                       | unitário: `format.test.ts`                          |
| CA3  | Tarefa aberta de hoje sem hora não é vencida às 23:59; com a data do dia seguinte como hoje, é vencida                                                                                       | unitário: `format.test.ts`                          |
| CA4  | Tarefa concluída com data ou hora passada nunca mostra "Vencida", em `/tarefas` e na visão do dia                                                                                            | unitário: `due-chip.test.tsx`, `day-view.test.tsx`  |
| CA5  | A data e a hora de agora são as de America/Sao_Paulo: `2026-12-11T02:30:00Z` resulta em `2026-12-10` e `23:30`; meia-noite resulta em `00:00`, nunca `24:00`                                 | unitário: `format.test.ts`                          |
| CA6  | Em `/tarefas`, a tarefa vencida (inclusive a de hoje com hora passada) mostra o chip âmbar com o texto "Vencida", a data e a hora; "Atrasada" não aparece em nenhum chip                     | unitário: `due-chip.test.tsx`, `task-item.test.tsx` |
| CA7  | Em "Itens do dia", a tarefa vencida mostra o chip "Vencida"; tarefa não vencida e evento não mostram                                                                                         | unitário: `day-view.test.tsx`                       |
| CA8  | Na seção "Atrasadas", o título não muda e o chip de cada tarefa diz "Vencida"                                                                                                                | unitário: `day-view.test.tsx`                       |
| CA9  | No app, uma tarefa criada com data passada mostra "Vencida" em `/tarefas` e em `/?dia=<data>`; depois de concluída, não mostra em nenhuma das duas; uma tarefa com data em 2099 nunca mostra | e2e: `e2e/overdue.spec.ts`                          |
| CA10 | Sem sessão, abrir `/tarefas` ou `/?dia=<data passada>` leva a `/login` sem mostrar tarefas                                                                                                   | e2e: `e2e/overdue.spec.ts`                          |
| CA11 | `/?dia=<script>alert(1)</script>` abre a visão de hoje, sem erro e sem executar o texto                                                                                                      | e2e: `e2e/overdue.spec.ts`                          |

**Casos adversariais não aplicáveis:** ID de outro usuário — o destaque não recebe ID na URL nem na API; duplo envio — a issue não cria nem altera dados; abuso de limite — não há limite de tamanho, quantidade ou frequência.

## Fora de escopo

- Visões da semana e do mês.
- Atualizar o destaque com a tela parada (sem relógio no navegador).
- Mover a tarefa de hoje com hora passada para a seção "Atrasadas" ou mudar `listOverdueTasks`.
- Notificações, contadores e a API.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/tasks/format.ts`: `dueStatus` passa a considerar a hora; nova `timeInSaoPaulo`.
- `src/app/(app)/tarefas/due-chip.tsx`: recebe `nowTime`; texto "Vencida".
- `src/app/(app)/tarefas/page.tsx`, `task-list.tsx`, `task-item.tsx`: repassam `nowTime` (inclusive ao item arrastável).
- `src/app/(app)/busca/page.tsx`, `search-results.tsx`: repassam `nowTime`, porque usam o `TaskItem`.
- `src/lib/agenda/types.ts`, `src/app/actions/agenda.ts`, `src/lib/agenda/service.ts`: `DayAgenda` ganha `nowTime`.
- `src/app/agenda/day-view.tsx`, `agenda-list.tsx`, `agenda-item.tsx`: chip nos itens do dia e `nowTime` nas atrasadas. `week-view.tsx` não passa o novo dado e fica como está.
- `docs/design.md`: "Atrasada" passa a "Vencida" no texto dos chips.
- Testes: os citados na seção "Testes", mais `e2e/telas/vencidas.spec.ts` para `make screenshots` (`tarefas-vencidas--padrao` e `dia-vencidas--padrao`).

**Dados:** nenhuma mudança.

**Interfaces:**

- `dueStatus(dueDate: string | null, dueTime: string | null, today: string, nowTime: string, completed: boolean): DueStatus | null`
- `timeInSaoPaulo(now?: Date): string` → "HH:MM", de 00:00 a 23:59.
- `DueChip` ganha a prop `nowTime: string`.
- `DayAgenda.nowTime: string`. `today` e `nowTime` saem do mesmo `new Date()`.

**Decisões:**

- O chip diz "Vencida" no lugar de "Atrasada"; o título da seção "Atrasadas" não muda (recomendação da triagem) — a issue pede o texto "vencida". Alternativa descartada: manter "Atrasada" no chip.
- A tarefa de hoje com hora passada é destacada onde está (recomendação da triagem) — a issue pede destaque, não reorganização. Alternativa descartada: movê-la para "Atrasadas".
- A visão de um dia passado também destaca (recomendação da triagem) — vencida depende da data e hora, não do dia exibido. Alternativa descartada: destacar só em hoje.
- O destaque é calculado na renderização no servidor (recomendação da triagem) — a issue não pede atualização ao vivo e o `today` já funciona assim. Alternativa descartada: relógio no navegador a cada minuto.
- Semana e mês ficam fora (recomendação da triagem) — a issue cita só duas telas. Alternativa descartada: destacar em todas.
- No minuto exato do vencimento a tarefa ainda não está vencida — a issue diz "já passou" e a hora tem precisão de minuto. Alternativa descartada: vencer no próprio minuto.
- A busca herda o novo texto e a regra da hora — usa o mesmo `TaskItem`, e dois textos para a mesma situação confundiriam. Alternativa descartada: manter a regra antiga só na busca.

**Fontes da documentação:**

- nenhuma biblioteca ou API nova.

**ADR:** nenhum

## Testes

- `format.test.ts`: CA1, CA2, CA3, CA5.
- `due-chip.test.tsx` e `task-item.test.tsx`: CA4, CA6. O teste da SPEC-92 que espera "Hoje" com a hora já passada passa a esperar "Vencida"; os que esperam "Atrasada" passam a esperar "Vencida".
- `day-view.test.tsx`: CA4, CA7, CA8.
- `e2e/overdue.spec.ts`: CA9 a CA11, com datas passadas fixas e datas em 2099, porque o relógio do servidor não é controlado pelo teste.
- Comandos: `make lint`, `make test`, `make e2e`.

## Passos de produção

nenhum

## Riscos e dúvidas

- `Intl.DateTimeFormat` pode devolver "24:00" à meia-noite sem `hourCycle: "h23"` (coberto pelo CA5).

## Histórico

- 2026-12-10: criação.
- 2026-12-10: mudança (alterar) — formatar a spec com o Prettier, para o `make lint` do CI passar. CAs: incluídos nenhum; removidos nenhum; alterados nenhum.
