# SPEC-11: Telas de tarefas: criar, editar, concluir e excluir

**Issue:** #11 · **PRD:** F2 (prepara F4, F6, F11 e F12) · **Classe:** implementacao-simples · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-10-30

## Contexto

A F2 do PRD pede "criar, editar, concluir e excluir tarefas, com data e hora de vencimento opcionais". A #10 entregou o modelo e as Server Actions (`src/app/actions/tasks.ts`, ADR 0004). Esta issue cria as telas que o usuário usa de verdade, no computador e no Android. A visão do dia, que vai ser a tela inicial, é a #17. As listas e a prioridade são a #12. Os testes de ponta a ponta ficam para depois da #19, que configura o Playwright (decisão da triagem).

## Objetivo

O usuário logado abre `/tarefas` e consegue ver, criar, editar, concluir, reabrir e excluir as suas tarefas, com os erros de validação mostrados no campo certo e telas que funcionam a partir de 360 px de largura.

## Comportamento esperado

| Situação                                                                                     | Resultado                                                                                                                                                                                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Usuário logado abre `/`                                                                      | Vê um link "Tarefas", que leva para `/tarefas`. O resto da página continua igual.                                                                                                                                                 |
| Usuário logado abre `/tarefas`                                                               | Vê o cabeçalho, com "Tarefas", um link para `/` e o botão "Sair". Embaixo, o formulário de nova tarefa, a lista de abertas na ordem da #10 e a seção recolhida "Concluídas (N)". Enquanto carrega, aparece "Carregando tarefas…". |
| Sem tarefas abertas                                                                          | A lista mostra "Nenhuma tarefa aberta.".                                                                                                                                                                                          |
| Sem tarefas concluídas                                                                       | A seção "Concluídas" não aparece.                                                                                                                                                                                                 |
| Preenche o título e clica em "Adicionar"                                                     | A tarefa é criada e aparece na lista de abertas na posição certa. O formulário é limpo e o foco volta para o título.                                                                                                              |
| "Mais detalhes" no formulário de nova tarefa                                                 | Mostra os campos descrição, data e hora. Fechado por padrão, para a criação rápida ser só o título.                                                                                                                               |
| Título vazio, com mais de 200 caracteres, ou outro erro de campo devolvido pela action       | A mensagem da action aparece embaixo do campo, que fica marcado com `aria-invalid`. O que foi digitado continua no formulário.                                                                                                    |
| Campo de hora sem data preenchida                                                            | A hora fica desabilitada. Ao apagar a data, a hora também é apagada.                                                                                                                                                              |
| Descrição só com espaços                                                                     | É enviada como vazia e gravada como `null`. A tela tira os espaços das pontas antes de enviar.                                                                                                                                    |
| Marca a caixa de uma tarefa aberta                                                           | A tarefa é concluída e passa para a seção "Concluídas".                                                                                                                                                                           |
| Desmarca a caixa de uma tarefa concluída                                                     | A tarefa é reaberta e volta para as abertas.                                                                                                                                                                                      |
| "Editar" numa tarefa                                                                         | O item vira um formulário preenchido com título, descrição, data e hora, e os botões "Salvar" e "Cancelar". "Salvar" grava e volta ao modo de leitura. "Cancelar" descarta as mudanças.                                           |
| "Excluir" numa tarefa                                                                        | O botão é trocado por "Confirmar exclusão" e "Cancelar". Confirmar exclui, e a tarefa some das listas.                                                                                                                            |
| A action responde "Tarefa não encontrada." (por exemplo, a tarefa foi excluída em outra aba) | A mensagem aparece no item como alerta. A lista é recarregada na próxima mutação ou visita.                                                                                                                                       |
| A action lança uma exceção (sessão expirada, banco fora do ar)                               | O item ou formulário mostra "Não foi possível salvar. Tente de novo.", e o que foi digitado continua lá.                                                                                                                          |
| Enquanto uma action roda                                                                     | Os botões e a caixa daquele formulário ou item ficam desabilitados.                                                                                                                                                               |
| Exibição do vencimento                                                                       | `dueDate` e `dueTime` aparecem como "sex., 10 de nov." ou "sex., 10 de nov., 09:30", com o ano no fim ("…de nov. de 2027") quando não é o ano corrente em America/Sao_Paulo. Sem data, nada aparece.                              |
| Tela de 360 px de largura                                                                    | Nada passa da largura da tela (sem rolagem horizontal), e os botões de cada item continuam alcançáveis.                                                                                                                           |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                   | Verificação                                     |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| CA1  | `/tarefas` lista as abertas na ordem devolvida por `listTasks({ status: "open" })`, mostra "Nenhuma tarefa aberta." quando não há nenhuma e mostra "Concluídas (N)" num `<details>` fechado só quando há concluídas. A leitura usa as actions da #10, dentro de um `<Suspense>` com "Carregando tarefas…". | unitário (`TaskList`) + manual                  |
| CA2  | `/` ganha um link "Tarefas" para `/tarefas`. `/tarefas` tem um link para `/` e o botão "Sair". Sem sessão, `/tarefas` redireciona para `/login` (proxy da #8).                                                                                                                                             | unitário (página inicial) + manual (`curl -i`)  |
| CA3  | O formulário de nova tarefa envia `createTask` com o título, e com descrição, data e hora quando "Mais detalhes" está aberto. A descrição vai com os espaços das pontas cortados, e vazia vira `null`. Em sucesso, os campos são limpos e o foco volta para o título.                                      | unitário (`TaskForm`, action mockada)           |
| CA4  | Com `{ ok: false, errors }`, cada mensagem aparece embaixo do campo correspondente (`title`, `description`, `dueDate`, `dueTime`), ligada a ele por `aria-describedby` e com `aria-invalid="true"`. Os valores digitados ficam. Erros em `id` aparecem como alerta geral do formulário ou do item.         | unitário (`TaskForm`, `TaskItem`)               |
| CA5  | A hora fica desabilitada sem data. Apagar a data apaga a hora. O formulário de edição sempre envia `dueDate` e `dueTime` juntos, como a #10 exige.                                                                                                                                                         | unitário (`TaskForm`)                           |
| CA6  | Marcar a caixa de uma tarefa aberta chama `completeTask(id)`. Desmarcar a de uma concluída chama `reopenTask(id)`. A caixa tem como rótulo acessível "Concluir <título>" ou "Reabrir <título>".                                                                                                            | unitário (`TaskItem`)                           |
| CA7  | "Editar" abre o formulário preenchido. "Salvar" chama `updateTask` com `id`, `title`, `description`, `dueDate` e `dueTime` e volta ao modo de leitura em sucesso. "Cancelar" volta sem chamar a action.                                                                                                    | unitário (`TaskItem`)                           |
| CA8  | "Excluir" não chama `deleteTask` no primeiro clique: ele mostra "Confirmar exclusão" e "Cancelar". Só "Confirmar exclusão" chama `deleteTask(id)`.                                                                                                                                                         | unitário (`TaskItem`)                           |
| CA9  | Se a action lança, aparece "Não foi possível salvar. Tente de novo." e os valores ficam. Enquanto a action roda, os controles daquele formulário ou item ficam desabilitados.                                                                                                                              | unitário (`TaskForm`, `TaskItem`)               |
| CA10 | `formatDue(dueDate, dueTime, today)` devolve "sex., 10 de nov." ou "sex., 10 de nov., 09:30", com o ano quando ele difere do ano de `today`, e `null` sem data. A data é tratada como data local, sem deslocamento de fuso.                                                                                | unitário (`format.ts`)                          |
| CA11 | Em 360 px de largura, `/tarefas` não tem rolagem horizontal, com um título de 200 caracteres sem espaços e com o formulário de edição aberto. Todos os controles são alcançáveis pelo teclado (Tab), com foco visível.                                                                                     | manual (DevTools do navegador, modo responsivo) |
| CA12 | O fluxo completo funciona no navegador com `make dev`: criar, editar, concluir, reabrir e excluir uma tarefa, e ver a ordem mudar com data e hora.                                                                                                                                                         | manual                                          |
| CA13 | `make lint`, `make test` e o check do CI ficam verdes.                                                                                                                                                                                                                                                     | manual (check do PR)                            |

## Fora de escopo

- **Visão do dia e da semana**, e a tela inicial virar a agenda: ficam com a #17.
- **Listas, prioridade e filtros:** ficam com a #12.
- **Destaque de "atrasada", "hoje" e "amanhã":** a #17 é a dona do cálculo de "hoje". Aqui só se usa o ano corrente para decidir se o ano aparece.
- **Testes de ponta a ponta com Playwright:** a #19 configura o Playwright, e os testes destas telas entram depois dela.
- **Captura rápida sempre visível em todas as telas e caixa de entrada:** F13, item 20.
- **Busca:** F15.
- **Modo escuro:** F16. As telas usam as variáveis de cor do tema, sem tratamento especial.
- **PWA, instalação e push:** M4. Aqui só se garante que a tela cabe no celular.
- **Atualização otimista** (`useOptimistic`): a lista é atualizada pelo `refresh()` das actions.
- **Desfazer a exclusão e restaurar tarefas excluídas.**

## Desenho técnico

**Arquivos e módulos:**

- `src/components/ui/input.tsx`, `textarea.tsx`, `label.tsx` e `checkbox.tsx`: gerados com `pnpm exec shadcn add input textarea label checkbox`, no estilo `base-nova` do `components.json`, sobre o `@base-ui/react` já instalado. Não vem dependência nova: o dry run lista só o `cn`, que já está no `package.json`.
- `src/lib/tasks/format.ts`: `formatDue(dueDate: string | null, dueTime: string | null, today: string): string | null`, com `Intl.DateTimeFormat("pt-BR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })` sobre `new Date(dueDate + "T00:00:00Z")`. Com `timeZone: "UTC"` nos dois lados, a data não muda de dia. `todayInSaoPaulo()` devolve `"AAAA-MM-DD"` em America/Sao_Paulo e é usado só para o ano.
- `src/app/tarefas/page.tsx` (Server Component): `metadata` com o título "Tarefas · kairo". Tem o cabeçalho estático (título, link para `/` com `next/link`, `SignOutButton`) e um `<Suspense fallback="Carregando tarefas…">` com o componente assíncrono `Tasks`.
  - `Tasks` chama as actions `listTasks({ status: "open" })` e `listTasks({ status: "completed" })` da #10, que já chamam `requireSession()`, e passa as duas listas e `todayInSaoPaulo()` ao `TaskList`.
  - Se uma das leituras devolver `ok: false`, mostra "Não foi possível carregar as tarefas.".
- `src/app/tarefas/task-list.tsx` (Client Component): `TaskList({ open, completed, today })`. Mostra o `TaskForm` de criação, a lista de abertas (`<ul>` com um `TaskItem` por tarefa, `key={task.id}`), o estado vazio e o `<details>` das concluídas.
- `src/app/tarefas/task-form.tsx` (Client Component): `TaskForm`, reaproveitado na criação e na edição.
  - Props: `mode: "create" | "edit"`, `task?: Task`, `onDone?: () => void` e `onCancel?: () => void`.
  - Campos controlados: título, descrição, data (`type="date"`) e hora (`type="time"`).
  - No envio, monta o objeto da action, chama `createTask` ou `updateTask` dentro de `useTransition`, guarda os `errors` em estado e trata exceções com a mensagem do CA9.
  - Na criação, "Mais detalhes" é um botão que mostra os campos opcionais.
- `src/app/tarefas/task-item.tsx` (Client Component): `TaskItem({ task, today })`, com três modos (leitura, edição e confirmação de exclusão) num `useState`. Mostra o título, um trecho da descrição (até 2 linhas, `line-clamp-2`) e o vencimento formatado. Chama `completeTask`, `reopenTask` e `deleteTask` dentro de `useTransition`, com a mensagem de erro no item.
- `src/app/page.tsx`: ganha o link "Tarefas" no cabeçalho, ao lado de "Sair".

**Dados:** nenhuma mudança. Usa a tabela `task` e as actions da #10.

**Interfaces:**

- Rota: `GET /tarefas`, protegida pelo proxy (#8).
- Componentes:
  - `TaskList({ open: Task[], completed: Task[], today: string })`;
  - `TaskForm({ mode, task?, onDone?, onCancel? })`;
  - `TaskItem({ task: Task, today: string })`.
- Funções:
  - `formatDue(dueDate, dueTime, today)` → `string | null`;
  - `todayInSaoPaulo()` → `"AAAA-MM-DD"`.
- Actions consumidas (sem mudança): `createTask`, `updateTask`, `completeTask`, `reopenTask`, `deleteTask` e `listTasks`, todas devolvendo `ActionResult`.

**Decisões:**

- **Rota `/tarefas`, com um link na página inicial:** a #17 vai fazer da `/` a visão do dia, e um endereço próprio para a lista não precisa mudar depois. Alternativa descartada: a lista na própria `/`, que a #17 teria de tirar de lá.
- **Client Components chamando as actions direto, com `useTransition`, em vez de `<form action>` com `useActionState`:** as actions da #10 recebem objetos tipados, não `(prevState, formData)`, e assim o mesmo formulário serve à criação e à edição sem uma camada de adaptação. Alternativa descartada: um wrapper `(prevState, formData)` para cada action, que só serve para o `useActionState`.
- **Leitura pelas actions `listTasks`, no Server Component, dentro de `<Suspense>`:** com `cacheComponents: true`, ler a sessão fora de um `Suspense` quebra o build (doc do Next 16). Chamar a action reaproveita o `requireSession()` já testado na #10. Alternativa descartada: chamar o serviço direto depois de `requireSession()`, que repete a checagem de erro na página.
- **Edição inline no item, sem modal:** funciona igual no celular e no computador e não precisa de um componente de diálogo. Alternativa descartada: `Dialog` do shadcn, um componente a mais e um foco mais difícil de testar.
- **Exclusão com confirmação em dois cliques, no próprio item:** a exclusão não tem desfazer (#10). Alternativas descartadas:
  - `window.confirm`, que não segue o tema e é ruim no celular;
  - excluir sem confirmação.
- **Concluídas num `<details>` recolhido, com contagem:** mantém o foco nas abertas sem esconder as concluídas, é acessível sem JavaScript e não precisa de estado. Alternativa descartada: abas "Abertas" e "Concluídas", que escondem uma das listas.
- **Componentes `input`, `textarea`, `label` e `checkbox` do shadcn:** é o kit de UI já adotado (`components.json`, `button`), e a #12 e a #16 vão usar os mesmos componentes. Alternativa descartada: inputs HTML com classes à mão, como no login, que ficariam repetidos em cada tela nova.
- **Inputs nativos `type="date"` e `type="time"`:** no Android abrem o seletor do sistema, e o valor já sai em `AAAA-MM-DD` e `HH:MM`, o formato da #10. Alternativa descartada: uma biblioteca de seletor de data, uma dependência sem ganho no MVP.
- **Cortar os espaços da descrição na tela:** resolve a sugestão deixada na revisão da #10 sem mudar o contrato da action. Alternativa descartada: mudar o schema zod da #10, fora do escopo desta issue.

**Fontes da documentação:**

- next 16.4.3, doc local:
  - `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md`: ler a sessão fora de `<Suspense>` é erro de build com `cacheComponents`;
  - `node_modules/next/dist/docs/01-app/02-guides/forms.md`: `useActionState`, estados de envio e `useOptimistic`;
  - `node_modules/next/dist/docs/01-app/01-getting-started/07-mutating-data.md`: `refresh()` depois da mutação.
- shadcn 4.23.0: CLI instalada, `pnpm exec shadcn add input textarea label checkbox --dry-run`. Cria os 4 arquivos e só lista o `cn` como dependência. O conteúdo dos componentes não foi conferido nesta etapa.
- react 19.3.0: `useTransition` com função assíncrona e `useState`. Não verificada, pelo conhecimento do modelo.
- `Intl.DateTimeFormat` (Node 24 e navegadores atuais): não verificada. O texto exato ("sex., 10 de nov.") depende dos dados de locale do ICU, e o teste do CA10 fixa o formato. Se ele vier diferente, o teste se ajusta ao formato real e o desvio vai para o PR.

**ADR:** nenhum. As decisões de dados e mutações já estão no ADR 0004. As de UI desta spec valem para as telas de tarefas e podem ser repetidas em eventos (#16), sem virar regra.

## Testes

- **`src/lib/tasks/format.test.ts`** (unit, node), para o CA10:
  - data sem hora;
  - data com hora;
  - outro ano;
  - sem data → `null`;
  - `2026-01-01`, que não pode virar 31/12.
- **`src/app/tarefas/task-form.test.tsx`** (unit, jsdom), com `@/app/actions/tasks` mockado:
  - envio da criação só com o título, e com os detalhes abertos (descrição com os espaços cortados e vazia virando `null`), seguido da limpeza dos campos e do foco no título (CA3);
  - erros por campo com `aria-invalid` e `aria-describedby`, mantendo os valores (CA4);
  - hora desabilitada sem data e limpa ao apagar a data (CA5);
  - edição enviando `dueDate` e `dueTime` juntos (CA5);
  - exceção mostrando a mensagem e os botões desabilitados durante o envio (CA9).
- **`src/app/tarefas/task-item.test.tsx`** (unit, jsdom), com as actions mockadas:
  - caixa chamando `completeTask` ou `reopenTask`, com o rótulo acessível (CA6);
  - "Editar", "Salvar" e "Cancelar" (CA7);
  - exclusão em dois cliques (CA8);
  - "Tarefa não encontrada." como alerta (CA4);
  - exceção (CA9).
- **`src/app/tarefas/task-list.test.tsx`** (unit, jsdom): ordem igual à recebida, estado vazio, `<details>` com "Concluídas (N)" só quando há concluídas (CA1).
- **`src/app/page.test.tsx`:** passa a conferir o link "Tarefas" para `/tarefas` (CA2).
- **Manual, registrado no PR:**
  - `curl -i localhost:3000/tarefas` sem cookie → `307 /login` (CA2);
  - o fluxo completo no navegador (CA12);
  - DevTools em 360 px e navegação por Tab (CA11);
  - check do PR (CA13).
- **Comandos:** `make lint` e `make test`. O `make e2e` continua como placeholder até a #19.

## Riscos e dúvidas

- **Suspense e `cacheComponents`:**
  - se o build reclamar da leitura da sessão mesmo dentro do `Suspense`, siga a mensagem do Next e registre no PR;
  - se a validação de navegação instantânea exigir `export const instant = false`, use isso só em `/tarefas` e registre no PR.
- **`refresh()` e o estado dos itens:** depois de uma mutação, a página é renderizada de novo e os `TaskItem` mantêm o estado pela `key`. Se um item concluído ou excluído deixar um estado preso (por exemplo, o modo de edição), resolva no componente e registre no PR.
- **Componentes gerados pelo shadcn:** eles chegam como código no repositório. Se o `checkbox` do `base-nova` não expuser um `onCheckedChange` simples ou não aceitar rótulo acessível, use um `<input type="checkbox">` nativo estilizado e registre no PR.
- **`Intl` no Node e no navegador:** o servidor e o cliente precisam formatar igual para não dar erro de hidratação. `formatDue` roda nos Client Components com `today` vindo do servidor, e `timeZone: "UTC"` fixo evita a diferença de fuso. Se mesmo assim houver aviso de hidratação, formate no servidor e registre no PR.
- **Tamanho:** está no limite do G. Se a edição inline ou a confirmação de exclusão crescerem além do previsto, pare e proponha separar a edição numa issue própria, em vez de aumentar o escopo.

## Histórico

- 2026-10-29: criação, com o Playwright fora desta issue (2ª rodada de triagem, #19).
- 2026-10-30: spec aprovada.
