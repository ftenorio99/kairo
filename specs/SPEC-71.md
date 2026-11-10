# SPEC-71: Captura rápida e caixa de entrada

**Issue:** #71 · **PRD:** F13 (item 20 do fatiamento, M7) · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-09

## Contexto

A F13 do PRD pede um "campo sempre visível para anotar uma tarefa só com o título". A tarefa vai para uma caixa de entrada, para ser organizada depois. O PRD também cita a captura rápida sempre visível como mitigação do risco de abandono por fricção no uso diário. Hoje, criar uma tarefa exige ir até `/tarefas` e abrir o formulário completo (SPEC-11). A F14 (#74) vai interpretar linguagem natural nesse mesmo campo e depende desta issue.

## Objetivo

Em qualquer tela logada, o usuário digita um título, aperta Enter e a tarefa é criada sem trocar de tela. As tarefas capturadas assim ficam na caixa de entrada de `/tarefas` até ganharem lista ou data.

## Comportamento esperado

**Campo de captura** (todas as telas do grupo `(app)`: Hoje, Semana, Mês, Tarefas, Eventos, Ajustes):

- Fica no topo do conteúdo, acima do título da página, com o rótulo acessível "Captura rápida", o texto de exemplo "Anotar uma tarefa…" e um botão "Adicionar".
- Enter ou o botão salvam. A tarefa nasce só com o título: sem descrição, lista, data, hora, repetição nem lembretes.
- O título passa pela mesma validação do formulário de tarefas: espaços nas pontas são cortados, e o limite é de 200 caracteres.

| Situação                      | Resultado                                                                                                                                                                         |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Título válido                 | A tarefa é criada. O campo limpa e mantém o foco, e uma mensagem "Tarefa adicionada à caixa de entrada." aparece embaixo, com `role="status"`. A tela atual não muda de endereço. |
| Campo vazio ou só com espaços | Nada é salvo. A mensagem "Informe o título." aparece embaixo do campo, com `role="alert"`, e o texto digitado fica.                                                               |
| Mais de 200 caracteres        | Nada é salvo. A mensagem "O título tem no máximo 200 caracteres." aparece, e o texto fica.                                                                                        |
| Falha do servidor             | Nada é salvo. A mensagem "Não foi possível adicionar a tarefa." aparece, e o texto fica para tentar de novo.                                                                      |
| Envio em andamento            | O botão fica desabilitado, e um segundo Enter não cria uma tarefa duplicada.                                                                                                      |

- A mensagem de sucesso some quando o usuário volta a digitar.
- Depois de salvar, a tela atual é atualizada. Em `/tarefas`, a tarefa nova já aparece na lista sem recarregar.

**Caixa de entrada** (em `/tarefas`):

- O filtro por lista ganha a opção "Caixa de entrada", entre "Todas" e "Sem lista", com o endereço `/tarefas?lista=entrada`.
- A caixa de entrada mostra as tarefas **sem lista e sem data**. A regra é a mesma nas abertas e nas concluídas, como nos outros filtros.
- A tarefa sai da caixa quando ganha uma lista ou uma data, pelo formulário de edição que já existe. Ela volta para a caixa se perder as duas.
- Uma tarefa criada pelo formulário completo, sem lista e sem data, também aparece na caixa de entrada: a regra olha os dados, não a origem.
- Com a caixa vazia, a lista de abertas mostra o texto vazio que já existe.
- O "Sem lista" continua como hoje: tarefas sem lista, com ou sem data.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                             | Verificação                                                                                                      |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| CA1 | O campo de captura aparece nas seis telas logadas (Hoje, Semana, Mês, Tarefas, Eventos e Ajustes) e não aparece em `/login`.                                                                                                                         | e2e (`e2e/quick-capture.spec.ts`)                                                                                |
| CA2 | Digitar um título e apertar Enter cria uma tarefa só com o título: sem descrição, lista, data, hora, repetição e lembretes. O campo limpa, mantém o foco e mostra "Tarefa adicionada à caixa de entrada.", sem mudar o endereço da tela.             | unitário (`src/components/quick-capture.test.tsx`) e e2e (`e2e/quick-capture.spec.ts`, a partir da visão do dia) |
| CA3 | Campo vazio, só com espaços ou com 201 caracteres não cria tarefa, mostra a mensagem de erro da tabela e mantém o texto. Um título com 200 caracteres é aceito. Um título com espaços nas pontas é gravado sem eles.                                 | unitário (`src/components/quick-capture.test.tsx`)                                                               |
| CA4 | Com a ação de criar devolvendo erro, o campo mostra "Não foi possível adicionar a tarefa." e mantém o texto. Durante o envio, o botão fica desabilitado, e dois Enter seguidos chamam a ação uma vez só.                                             | unitário (`src/components/quick-capture.test.tsx`)                                                               |
| CA5 | `listTasks` com o filtro de caixa de entrada devolve só as tarefas sem lista e sem data do usuário, abertas ou concluídas conforme o status. As tarefas sem lista com data, as com lista sem data, as excluídas e as de outro usuário ficam de fora. | unitário (`src/lib/tasks/service.db.test.ts`)                                                                    |
| CA6 | O filtro de `/tarefas` mostra "Caixa de entrada" entre "Todas" e "Sem lista", com `?lista=entrada` e `aria-current` quando ativo. O "Sem lista" continua trazendo as tarefas sem lista com data.                                                     | unitário (`src/app/(app)/tarefas/list-filter.test.tsx`) e e2e (`e2e/quick-capture.spec.ts`)                      |
| CA7 | Ponta a ponta: capturar uma tarefa na visão do dia, abrir `/tarefas?lista=entrada` e ver a tarefa. Editá-la dando uma data faz a tarefa sair da caixa de entrada e continuar em "Todas".                                                             | e2e (`e2e/quick-capture.spec.ts`)                                                                                |
| CA8 | No celular (360 × 740) e no computador (1280 × 800), o campo cabe sem rolagem horizontal e não cobre a barra de navegação nem o primeiro item da tela.                                                                                               | e2e (`e2e/responsive.spec.ts`)                                                                                   |

## Fora de escopo

- **Linguagem natural** ("dentista amanhã 15h"): é a F14, na #74. Aqui o texto inteiro vira o título.
- **Capturar eventos:** a F13 fala só de tarefas.
- **Atalho de teclado global** para focar o campo.
- **Organizar em lote** na caixa de entrada (mover várias de uma vez): a tarefa é organizada uma a uma, pelo formulário de edição de hoje.
- **Contador** de tarefas na caixa de entrada, no filtro ou na navegação.
- **Item próprio na navegação principal** para a caixa de entrada (recomendação 2 da triagem).
- **Captura sem internet:** o PRD deixa o uso offline fora do MVP. Sem conexão, vale a mensagem de falha do servidor.

## Desenho técnico

**Arquivos e módulos:**

- `src/components/quick-capture.tsx` (novo): componente cliente com o `<form>`, o campo, o botão e as mensagens. Ele chama a server action `createTask` com `{ title }`.
- `src/components/quick-capture.test.tsx` (novo): testes do componente, com a ação simulada.
- `src/app/(app)/layout.tsx`: renderiza o `QuickCapture` no topo do conteúdo, dentro da mesma coluna de `max-w-[840px]` das páginas, depois do `OfflineNotice`.
- `src/lib/tasks/schema.ts`: o `listTasksInput` ganha o filtro `inbox` (`boolean`, opcional).
- `src/lib/tasks/service.ts`: com `inbox: true`, o `listTasks` filtra `list_id is null and due_date is null`, ignorando o `listId`.
- `src/app/(app)/tarefas/list-filter.tsx`: a constante `INBOX_PARAM = "entrada"` e a opção "Caixa de entrada". O `activeListId` passa a aceitar também o valor de caixa de entrada.
- `src/app/(app)/tarefas/page.tsx`: o `parseListParam` reconhece `entrada` e passa `inbox: true` às duas consultas.
- `e2e/quick-capture.spec.ts` (novo) e `e2e/responsive.spec.ts`.

**Dados:** nenhuma tabela, coluna ou migração. A caixa de entrada é calculada pela consulta.

**Interfaces:**

- `QuickCapture()`: sem props. Usa `useActionState` (ou `useTransition`) para o estado de envio e chama `createTask({ title })` de `src/app/actions/tasks.ts`, que já valida a sessão e o título e chama o `refresh()`.
- `listTasks({ status, listId?, inbox? })`, na action e no serviço. Com `inbox: true`, o `listId` é ignorado.
- `/tarefas?lista=entrada`: a caixa de entrada. Os valores `sem-lista` e o id de uma lista continuam iguais.

**Decisões:**

- A caixa de entrada é formada pelas tarefas sem lista e sem data, calculadas na consulta, sem coluna nova. A captura cria exatamente uma tarefa assim, e o modelo já guarda os dois campos como opcionais (`src/db/tasks-schema.ts`). (recomendação da triagem) Alternativa descartada: uma marca explícita de "não organizada" no banco, que pede migração e um gesto para tirar a tarefa da caixa.
- A caixa de entrada é uma opção do filtro de `/tarefas`, no padrão do `?lista=` e do "Sem lista" (`list-filter.tsx`). (recomendação da triagem) Alternativa descartada: um item novo na navegação principal, que no celular já ocupa 6 colunas (SPEC-24).
- O campo fica no topo do conteúdo do layout das telas logadas, em todas as telas, porque o PRD pede um campo "sempre visível" (F13). (recomendação da triagem) Alternativa descartada: só na visão do dia.
- Depois de salvar, o campo limpa e mantém o foco, e uma mensagem curta confirma, sem trocar de tela. O título usa a validação do formulário de tarefas (`src/lib/tasks/schema.ts`). (recomendação da triagem) Alternativa descartada: levar o usuário para a caixa de entrada a cada captura.
- O filtro de caixa de entrada vale também para as concluídas, como os outros filtros de `/tarefas`, para a tela não misturar regras entre as duas seções. Alternativa descartada: mostrar só as abertas na caixa de entrada, que deixaria a seção de concluídas com outro critério.
- A captura reaproveita a server action `createTask`, sem ação nova, porque ela já valida a sessão e o título, e já atualiza a tela. Alternativa descartada: uma ação `captureTask` própria, que só repetiria a validação.
- O campo fica no `layout.tsx`, e não em cada página. Assim, o componente não perde o estado ao navegar e aparece também nas telas novas do grupo. Alternativa descartada: incluir o componente página a página.

**Fontes da documentação:**

- next 16.4.3: doc local em `node_modules/next/dist/docs/` (guias de layouts, de server actions e de formulários), a ser consultada na implementação para o uso de `useActionState` com server actions.
- react 19.3.0: não verificada (`useActionState` e `useTransition`, já usados no projeto).

**ADR:** nenhum. A decisão de caixa de entrada calculada vale só para esta funcionalidade.

## Testes

- **Unitários** (`make test`):
  - `src/components/quick-capture.test.tsx`: CA2 a CA4, com a `createTask` simulada. Confere a chamada com `{ title }`, o campo limpo e com foco, as mensagens e a chamada única com dois Enter.
  - `src/lib/tasks/service.db.test.ts`: CA5, com tarefas nas quatro combinações de lista e data, uma excluída e uma de outro usuário.
  - `src/app/(app)/tarefas/list-filter.test.tsx`: CA6.
- **Ponta a ponta** (`make e2e`):
  - `e2e/quick-capture.spec.ts`: CA1 (passa pelas seis telas e por `/login`), o CA2 a partir de `/`, o CA6 pelo clique no filtro e o CA7.
  - `e2e/responsive.spec.ts`: CA8, nos dois tamanhos de tela já usados no arquivo.

## Riscos e dúvidas

- **Altura no celular:** o campo ocupa espaço no topo de todas as telas. O CA8 confere que ele cabe, mas a sensação de uso só aparece no aparelho.
- **Caixa de entrada pelos dados:** uma tarefa criada de propósito sem lista e sem data também cai na caixa de entrada. Isso é o esperado pela regra, mas pode surpreender.
- **Atualização da tela:** o `refresh()` da action recarrega os dados da tela atual. Se alguma tela não refletir a tarefa nova, vale conferir o cache (`cacheComponents`) dela.

## Histórico

- 2026-11-09: criação.
- 2026-11-09: aprovada.
