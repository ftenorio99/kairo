# SPEC-72: Busca

**Issue:** #72 · **PRD:** F15 (item 21 do fatiamento, M7) · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A F15 do PRD pede "buscar tarefas e eventos por texto no título e na descrição". Hoje, as tarefas ficam em `/tarefas` (SPEC-11, filtro por lista da SPEC-22) e os eventos em `/eventos`, divididos em próximos e passados (SPEC-16, SPEC-49). Não há como achar um item pelo texto. Na triagem, o usuário escolheu que a busca ignora acentos e que as tarefas concluídas e os eventos passados também entram, numa seção à parte.

## Objetivo

Na tela `/busca`, o usuário digita um texto e vê as tarefas e os eventos cujo título ou descrição o contém, sem diferença de maiúsculas nem de acentos, e age sobre eles ali mesmo.

## Comportamento esperado

**Entrada:** o item "Buscar" da navegação principal, entre "Eventos" e "Ajustes", abre `/busca`.

**Tela `/busca`:**

- O título da página é "Buscar". Abaixo dele fica um formulário de busca (`role="search"`), com o campo "Buscar tarefas e eventos" e o botão "Buscar".
- Enviar o formulário leva a `/busca?q=<texto>`. O texto fica no campo depois de carregar, e recarregar a página repete a busca.
- O texto é cortado nas pontas. Até 200 caracteres são usados, e o que passa disso é ignorado.

| Situação                                | Resultado                                                             |
| --------------------------------------- | --------------------------------------------------------------------- |
| Sem `q`, ou `q` vazio ou só com espaços | Não consulta. Mostra "Digite um texto para buscar tarefas e eventos." |
| Nenhum item casa                        | Mostra "Nada encontrado para “<texto>”."                              |
| Há resultados                           | Mostra as seções da tabela abaixo. Uma seção sem item não aparece.    |

**Seções de resultado,** nesta ordem:

| Seção                   | O que entra                                                                                | Ordem                                                                           |
| ----------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| "Tarefas"               | tarefas abertas                                                                            | a de `/tarefas`: data, hora (sem hora antes) e criação                          |
| "Eventos"               | eventos de hoje em diante, a mesma regra dos próximos de `/eventos`                        | a de `/eventos`, pela próxima ocorrência                                        |
| "Concluídas e passados" | as tarefas concluídas e depois os eventos passados, com a regra dos passados de `/eventos` | tarefas pela conclusão mais recente; eventos do mais recente para o mais antigo |

**Casamento:**

- Um item casa quando o texto buscado aparece como trecho do título **ou** da descrição. O local do evento não conta.
- Maiúsculas e minúsculas não fazem diferença.
- Acentos e cedilha também não fazem diferença, nos dois lados: "reuniao" acha "Reunião", "REUNIÃO" acha "reuniao", e "acao" acha "Ação".
- `%`, `_` e `\` no texto buscado valem como os próprios caracteres, não como curingas.
- Itens excluídos e de outro usuário nunca aparecem.
- Um evento recorrente aparece uma vez só, pela série, com o texto da série. Uma ocorrência editada com outro título ("só este") não é achada pelo título próprio.

**Ações:** cada resultado é a mesma linha de `/tarefas` ou de `/eventos`, com editar, concluir ou reabrir e excluir. Depois de uma ação, a tela recarrega os resultados com o mesmo `q`. Uma tarefa concluída ali passa para "Concluídas e passados".

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                     | Verificação                                                                   |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| CA1 | `normalizeSearch` corta as pontas, passa para minúsculas, tira os acentos e a cedilha (" Reunião " → "reuniao", "AÇÃO" → "acao") e limita a 200 caracteres. Texto vazio ou só com espaços devolve `null`.                                                                    | unitário (`src/lib/search/normalize.test.ts`)                                 |
| CA2 | `searchTasks` acha pelo título e pela descrição, sem diferença de maiúsculas nem de acentos, nos dois sentidos ("reuniao" acha "Reunião", "REUNIÃO" acha "reuniao"). Devolve abertas e concluídas separadas, na ordem da tabela, sem as excluídas e sem as de outro usuário. | unitário (`src/lib/tasks/service.db.test.ts`)                                 |
| CA3 | `searchEvents` acha pelo título e pela descrição com a mesma regra, e não pelo local. Divide em próximos e passados com a regra de `/eventos`, devolve uma entrada por série recorrente e deixa de fora os excluídos e os de outro usuário.                                  | unitário (`src/lib/events/service.db.test.ts`)                                |
| CA4 | Um texto com `%` ou `_` acha só os itens com esse caractere: "50%" não acha "500 reais", e "a_b" não acha "axb".                                                                                                                                                             | unitário (`src/lib/tasks/service.db.test.ts`)                                 |
| CA5 | Sem `q` ou com `q` só de espaços, a tela mostra o texto de orientação e não chama as buscas. Sem resultado, mostra "Nada encontrado para “<texto>”." Com resultado, mostra só as seções que têm itens, na ordem da tabela.                                                   | unitário (`src/app/(app)/busca/search-results.test.tsx`)                      |
| CA6 | A navegação tem o item "Buscar", entre "Eventos" e "Ajustes", que leva a `/busca` e fica marcado nela. No celular (360 px), os 7 itens da barra têm pelo menos 44 × 44 px.                                                                                                   | unitário (`src/components/app-nav.test.tsx`) e e2e (`e2e/responsive.spec.ts`) |
| CA7 | Ponta a ponta: criar a tarefa "Reunião …" e o evento "Reunião …". Buscar "reuniao" mostra os dois, com o texto no campo e o `?q=` no endereço. Concluir a tarefa ali a leva para "Concluídas e passados", e a busca continua com o mesmo `q`.                                | e2e (`e2e/search.spec.ts`)                                                    |
| CA8 | A tela `/busca` não tem rolagem horizontal em 360 px nem em 1280 px, com resultados.                                                                                                                                                                                         | e2e (`e2e/responsive.spec.ts`)                                                |

## Fora de escopo

- **Buscar no local do evento, no nome da lista ou nos lembretes:** o PRD fala de título e descrição.
- **Busca enquanto digita** (sem enviar) e sugestões.
- **Destacar o trecho achado** no resultado.
- **Achar uma ocorrência editada pelo título próprio:** a busca olha a série (recomendação 2 da triagem).
- **Índice de texto completo** (`tsvector`, `pg_trgm`) e a extensão `unaccent`: sem migração (riscos da triagem).
- **Filtros na busca** (por lista, por período, só tarefas).
- **Paginação:** um usuário, com um ano de dados, cabe numa tela.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/search/normalize.ts` (novo): `normalizeSearch(text: string): string | null`, com o NFD sem as marcas de acento, e `searchPattern(normalized: string): string`, o padrão de `LIKE` com `%`, `_` e `\` escapados e `%` nas pontas. Também `unaccentSql(column)`, que devolve o `translate(lower(<coluna>), 'áàâãäåéèêëíìîïóòôõöúùûüçñý', 'aaaaaaeeeeiiiiooooouuuucny')` em SQL do Drizzle.
- `src/lib/search/normalize.test.ts` (novo).
- `src/lib/tasks/service.ts`: `searchTasks(userId, query)` devolve `{ open: Task[], completed: Task[] }`, com as ordens de `listTasks`.
- `src/lib/events/service.ts`: `searchEvents(userId, { query, today })` devolve `{ upcoming: CalendarEvent[], past: CalendarEvent[] }`. O filtro de período, a próxima e a última ocorrência e a ordem saem do `listEvents`, numa função interna dividida entre os dois.
- `src/app/actions/search.ts` (novo): a server action `search(input)` exige a sessão, valida o `q` com zod (string de até 200 caracteres depois do corte, o resto ignorado) e chama as duas buscas, com o `today` de `todayInSaoPaulo()`.
- `src/app/(app)/busca/page.tsx` (novo): página com o título, o formulário (`<form action="/busca">` com `name="q"`, sem JavaScript) e os resultados num `Suspense`, como `/tarefas`.
- `src/app/(app)/busca/search-results.tsx` (novo): as seções, com o `TaskItem` (`src/app/(app)/tarefas/task-item.tsx`) e o `EventItem` (`src/app/(app)/eventos/event-item.tsx`).
- `src/app/(app)/busca/search-results.test.tsx` (novo).
- `src/components/app-nav-items.ts`: o item `{ label: "Buscar", href: "/busca", icon: Search }` e o `"/busca"` no `NavHref`.
- `src/components/app-nav.tsx`: a barra do celular passa de `grid-cols-6` para `grid-cols-7`.
- `e2e/search.spec.ts` (novo) e `e2e/responsive.spec.ts` (7 itens e a tela `/busca`).

**Dados:** nenhuma tabela, coluna, índice ou migração.

**Interfaces:**

- `GET /busca?q=<texto>`: a tela de busca.
- `search({ q }): Promise<ActionResult<{ query: string; tasks: { open, completed }; events: { upcoming, past } } | null>>`, com `null` quando o texto normalizado é vazio.
- `searchTasks(userId: string, query: string)` e `searchEvents(userId: string, { query: string; today: string })`, com o `query` já normalizado.

**Decisões:**

- A busca fica numa tela `/busca?q=`, com um item "Buscar" na navegação principal, porque cada tela do app já é um item da navegação (SPEC-24) e o `?q=` segue o padrão do `?lista=` e do `?dia=`. (recomendação da triagem) Alternativa descartada: um campo dentro de `/tarefas` e de `/eventos`, que não junta os dois tipos.
- Um evento recorrente vira um resultado por série, porque o banco guarda uma linha por série (ADR 0012). (recomendação da triagem) Alternativa descartada: expandir as ocorrências, que não têm fim nas séries sem **Até**.
- Os resultados reaproveitam o `TaskItem` e o `EventItem`, com as ações de hoje, para o usuário agir sem trocar de tela. (recomendação da triagem) Alternativa descartada: um link para a tela do item, que hoje não tem endereço próprio.
- O casamento é por trecho, sem diferença de maiúsculas, no título e na descrição, e o local fica de fora, porque o PRD diz "título e descrição" (F15). (recomendação da triagem) Alternativa descartada: palavras inteiras.
- A busca ignora acentos e cedilha, pela resposta do usuário à pergunta 1 da triagem. Alternativa descartada: exigir o acento.
- As concluídas e os passados entram, numa seção "Concluídas e passados" abaixo, pela resposta do usuário à pergunta 2 da triagem. Alternativa descartada: só abertas e próximos.
- O acento é tirado com `translate()` sobre as letras acentuadas do português, nos dois lados da comparação, e não com a extensão `unaccent`. Assim não há migração, e a issue fica fora dos arquivos sensíveis. Alternativa descartada: `unaccent`, que pede `create extension` numa migração.
- Os próximos e os passados seguem a regra de `listEvents` (SPEC-49 e SPEC-50), por uma função interna dividida entre os dois. Assim, um evento aparece na mesma seção que em `/eventos`. Alternativa descartada: dividir pela data de início, que poria uma série em andamento nos passados.
- O formulário é um `<form>` GET comum, sem estado no cliente, porque o resultado depende só do `q` do endereço. Alternativa descartada: um componente cliente com `useRouter`, que não acrescenta nada.

**Fontes da documentação:**

- next 16.4.3: doc local em `node_modules/next/dist/docs/` (`searchParams` de páginas e o componente `Form`), a ser consultada na implementação. O desenho usa o `<form>` HTML comum.
- drizzle-orm: não verificada (template `sql` para o `translate()` e `like`, já usado no projeto com `sql`).

**ADR:** nenhum. A busca não muda o modelo de dados nem um padrão do projeto.

## Testes

- **Unitários** (`make test`):
  - `src/lib/search/normalize.test.ts`: CA1, com os exemplos do critério e o escape do `searchPattern`.
  - `src/lib/tasks/service.db.test.ts`: CA2 e CA4, com tarefas abertas, concluídas, excluídas e de outro usuário, títulos e descrições com e sem acento e com `%` e `_`.
  - `src/lib/events/service.db.test.ts`: CA3, com evento comum futuro e passado, série semanal em andamento e encerrada, evento casando só pelo local, excluído e de outro usuário.
  - `src/app/(app)/busca/search-results.test.tsx`: CA5, renderizando os resultados com dados de exemplo.
  - `src/components/app-nav.test.tsx`: a parte unitária do CA6.
- **Ponta a ponta** (`make e2e`):
  - `e2e/search.spec.ts`: CA7.
  - `e2e/responsive.spec.ts`: a parte e2e do CA6 (7 itens com 44 px) e o CA8.

## Riscos e dúvidas

- **Navegação mais apertada no celular:** com 7 itens, cada um fica com uns 50 px de largura em 360 px. O CA6 confere os 44 px, mas os rótulos ficam mais justos.
- **Lista de acentos fixa:** o `translate()` cobre as letras acentuadas do português. Letras de outras línguas (como "ø") continuam exigindo o caractere exato.
- **Desempenho:** a busca percorre as tarefas e os eventos do usuário sem índice de texto. Para um usuário com um ano de dados, isso basta. Se ficar lento, um índice fica para outra issue.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
