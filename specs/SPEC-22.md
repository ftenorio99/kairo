# SPEC-22: Testes de ponta a ponta das telas de tarefas

**Issue:** #22 · **PRD:** F2 · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-10-30

## Contexto

A SPEC-11 (#11) entregou as telas de tarefas em `/tarefas` e deixou os testes de ponta a ponta para depois da #19, que configurou o Playwright (`make e2e`, banco `kairo_e2e`, ADR 0005). Hoje as telas têm testes unitários e duas verificações manuais na SPEC-11: o fluxo completo no navegador (CA12) e a tela em 360 px de largura (CA11). Esta issue transforma o fluxo principal, a ordem da lista e a largura de 360 px em testes automáticos, que rodam no `make e2e` e no CI. O escopo foi fechado na triagem com a resposta "A e C".

## Objetivo

O `make e2e` passa a provar, no navegador, que o usuário logado cria, edita, conclui, reabre e exclui tarefas em `/tarefas`, que a lista de abertas segue a ordem por data e hora, e que a tela cabe em 360 px de largura.

## Comportamento esperado

Os testes partem de uma sessão já aberta, criada uma vez por execução, e cada teste cria as próprias tarefas, com títulos únicos.

| Teste             | O que faz                                                                                                                                             | O que confere                                                                                                                                                                      |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fluxo principal   | Em `/tarefas`, cria uma tarefa só com o título.                                                                                                       | A tarefa aparece na região "Tarefas abertas".                                                                                                                                      |
|                   | Clica em "Editar" no item, troca o título e preenche data `2099-03-10` e hora `09:30`, e clica em "Salvar".                                           | O item volta ao modo de leitura com o título novo e o vencimento no formato de `formatDue("2099-03-10", "09:30", today)`. O título antigo some.                                    |
|                   | Marca a caixa "Concluir <título>".                                                                                                                    | O item sai de "Tarefas abertas". O resumo "Concluídas (N)" aparece e, ao abrir, mostra o item.                                                                                     |
|                   | Desmarca a caixa "Reabrir <título>".                                                                                                                  | O item volta para "Tarefas abertas" e sai de "Concluídas".                                                                                                                         |
|                   | Clica em "Excluir".                                                                                                                                   | O item continua na lista, agora com "Confirmar exclusão" e "Cancelar".                                                                                                             |
|                   | Clica em "Confirmar exclusão".                                                                                                                        | O item some de "Tarefas abertas" e de "Concluídas".                                                                                                                                |
| Ordem da lista    | Cria quatro tarefas, nesta ordem: **A** sem data; **B** em `2099-01-02` sem hora; **C** em `2099-01-02` às `09:00`; **D** em `2099-01-01` às `18:00`. | Na região "Tarefas abertas", as quatro aparecem na ordem relativa D, B, C, A: data crescente, sem hora antes das com hora no mesmo dia, sem data no fim (regra do CA7 da SPEC-10). |
| 360 px            | Com viewport de 360 × 800, cria uma tarefa com título de 200 caracteres sem espaços.                                                                  | `document.documentElement.scrollWidth` não passa de `clientWidth`, e os botões "Editar" e "Excluir" do item ficam inteiros dentro dos 360 px.                                      |
|                   | Abre "Editar" nesse item.                                                                                                                             | Continua sem rolagem horizontal, e "Salvar" e "Cancelar" ficam dentro dos 360 px.                                                                                                  |
| Login (já existe) | `e2e/login.spec.ts`, sem sessão.                                                                                                                      | Continua passando: ele começa deslogado, mesmo com a sessão salva para os outros testes.                                                                                           |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                        | Verificação                                                          |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| CA1  | Um projeto `auth` do Playwright, que depende do `setup`, faz login uma vez pela tela com o usuário de `e2e/test-user.ts` e salva o estado em `playwright/.auth/user.json`. O projeto `chromium` usa esse estado. O arquivo fica fora do git. Uma execução completa faz exatamente 2 logins: o do `auth` e o do `login.spec.ts`. | e2e + leitura da config + manual (`git status` depois do `make e2e`) |
| CA2  | `e2e/login.spec.ts` começa sem sessão (`storageState` vazio) e continua passando sem outra mudança no fluxo.                                                                                                                                                                                                                    | e2e                                                                  |
| CA3  | Criar: preencher "Título" e clicar em "Adicionar" faz a tarefa aparecer na região "Tarefas abertas".                                                                                                                                                                                                                            | e2e                                                                  |
| CA4  | Editar: "Editar" → título novo, data `2099-03-10`, hora `09:30` → "Salvar" mostra o item com o título novo e o vencimento igual a `formatDue("2099-03-10", "09:30", todayInSaoPaulo())`, e o título antigo não aparece mais.                                                                                                    | e2e                                                                  |
| CA5  | Concluir e reabrir: marcar "Concluir <título>" tira o item das abertas e o mostra dentro de "Concluídas (N)", depois de abrir o resumo. Desmarcar "Reabrir <título>" devolve o item às abertas.                                                                                                                                 | e2e                                                                  |
| CA6  | Excluir: o primeiro clique em "Excluir" não remove o item e mostra "Confirmar exclusão". "Confirmar exclusão" remove o item das duas listas.                                                                                                                                                                                    | e2e                                                                  |
| CA7  | Ordem: com as tarefas A, B, C e D da tabela, a ordem relativa na região "Tarefas abertas" é D, B, C, A, independente de outras tarefas na lista.                                                                                                                                                                                | e2e                                                                  |
| CA8  | 360 px: com viewport de 360 × 800 e um título de 200 caracteres sem espaços, a página não tem rolagem horizontal (`scrollWidth <= clientWidth`), em modo de leitura e com o formulário de edição aberto. "Editar" e "Excluir" (leitura) e "Salvar" e "Cancelar" (edição) ficam com a caixa inteira entre 0 e 360 px.            | e2e                                                                  |
| CA9  | Independência: cada teste cria as próprias tarefas com título único e não depende de outro teste. `pnpm exec playwright test --repeat-each=3` passa, e dois `make e2e` seguidos passam.                                                                                                                                         | manual                                                               |
| CA10 | O README, na seção "Testes de ponta a ponta", explica que os testes já começam logados (estado salvo pelo projeto `auth`), como começar sem sessão (exemplo do `login.spec.ts`), a regra de títulos únicos e como usar viewport de celular num arquivo de teste.                                                                | manual                                                               |
| CA11 | `make lint`, `make test`, `make e2e` e os checks `check` e `e2e` do PR ficam verdes.                                                                                                                                                                                                                                            | manual (check do PR)                                                 |

## Fora de escopo

- Erro de validação na tela (item "b" da triagem): coberto pelos testes unitários do `TaskForm`.
- Qualquer mudança nas telas de tarefas (#11). Se um teste revelar um defeito nelas, ele é registrado numa issue `fix` à parte, e o teste correspondente fica marcado com `test.fixme` e o número da issue até a correção.
- Acesso pelo teclado (Tab e foco visível), que segue como verificação manual do CA11 da SPEC-11.
- Listas e prioridade (#12), visão do dia e da semana (#17).
- Firefox, WebKit e um projeto inteiro em viewport de celular (ver Decisões).

## Desenho técnico

**Arquivos e módulos:**

- `playwright.config.ts`:
  - o projeto `setup` passa a casar só `db.setup.ts` (`testMatch: /db\.setup\.ts/`);
  - novo projeto `auth` (`testMatch: /auth\.setup\.ts/`, `dependencies: ["setup"]`);
  - o projeto `chromium` passa a depender de `auth` e usa `storageState: "playwright/.auth/user.json"`.
- `e2e/auth.setup.ts`: abre `/login`, preenche "E-mail" e "Senha" com `E2E_USER`, clica em "Entrar", espera a URL `/` e salva `page.context().storageState({ path: "playwright/.auth/user.json" })`. O caminho fica numa constante exportada (`AUTH_FILE`), reaproveitada pela config.
- `e2e/login.spec.ts`: ganha `test.use({ storageState: { cookies: [], origins: [] } })` no topo. O teste em si não muda.
- `e2e/tasks.spec.ts`: os três testes da tabela (fluxo principal, ordem e o `describe` de 360 px com `test.use({ viewport: { width: 360, height: 800 } })`). Usa seletores acessíveis:
  - `getByRole("region", { name: "Tarefas abertas" })`;
  - o resumo `Concluídas (N)` por texto (`/^Concluídas \(\d+\)$/`);
  - o item da tarefa como `getByRole("listitem").filter({ hasText: title })`;
  - os botões pelo nome dentro do item;
  - as caixas por `getByRole("checkbox", { name: "Concluir <título>" })`.

  O vencimento esperado vem de `formatDue` e `todayInSaoPaulo`, importados de `@/lib/tasks/format`, para o teste não fixar o dia da semana nem o formato à mão.

- `e2e/helpers.ts`: `uniqueTitle(prefix: string)`, que devolve o prefixo com um sufixo aleatório curto (`randomUUID().slice(0, 8)`), e `createTask(page, { title, dueDate?, dueTime? })`, que cria pela tela (abrindo "Mais detalhes" quando há data). Usados pelos três testes.
- `.gitignore`: acrescenta `playwright/.auth/`.
- `README.md`: seção "Testes de ponta a ponta" atualizada (CA10).
- `docs/adr/0005-testes-de-ponta-a-ponta.md`: seção "Atualizações" com a data, registrando a sessão salva pelo projeto `auth` e o uso de viewport de celular por arquivo de teste.

**Dados:** nenhuma mudança. As tarefas são criadas pela tela no `kairo_e2e`, que o `setup` limpa no início de cada execução.

**Interfaces:**

- Projetos do Playwright: `setup` → `auth` → `chromium`.
- `e2e/helpers.ts`: `uniqueTitle(prefix)` e `createTask(page, input)`.
- `e2e/auth.setup.ts`: `AUTH_FILE`.

**Decisões:**

- **Sessão salva por um projeto `auth`:** um login por execução respeita o limite de 5 logins por minuto do Better Auth (SPEC-8) e deixa os testes mais rápidos. É o padrão da doc do Playwright. Alternativa descartada: login pela tela no início de cada teste, que bate no limite quando a suíte crescer e repete o mesmo fluxo que o `login.spec.ts` já cobre.
- **Login pela tela no `auth.setup.ts`:** usa o mesmo caminho que o usuário, sem depender de detalhes do Better Auth. Alternativa descartada: `POST /api/auth/sign-in/email` pela API do Playwright, mais rápido, mas acoplado ao formato do endpoint.
- **Viewport de 360 px por `test.use` num `describe`:** só o teste de largura roda nessa viewport. Alternativa descartada: um projeto `mobile` na config, que rodaria a suíte inteira duas vezes sem ganho para os outros testes.
- **Ordem conferida pelas posições relativas:** o banco é dividido entre os testes, então o teste compara só as quatro tarefas que criou, com datas em 2099 para não depender do dia da execução. Alternativa descartada: limpar o banco antes do teste, que quebraria a independência entre testes e o ADR 0005.
- **Vencimento esperado calculado com `formatDue`:** o teste confere que a tela mostra o que a função formata, sem fixar à mão o dia da semana. A função já tem testes unitários (CA10 da SPEC-11). Alternativa descartada: texto fixo no teste, que duplica a regra de formatação.

**Fontes da documentação:**

- @playwright/test 1.64.1 (instalado): Context7 `/microsoft/playwright`, versão não confirmada (o índice tem até 1.63.0). Consultados: o projeto de setup com `storageState` (`docs/src/auth.md`), o reset de `storageState` por arquivo e o `test.use({ viewport })` (`docs/src/emulation.md`, `class-testoptions.md`).

**ADR:** atualização do `docs/adr/0005-testes-de-ponta-a-ponta.md` (seção "Atualizações"). Não há ADR novo.

## Testes

- `e2e/auth.setup.ts` (CA1): login e estado salvo.
- `e2e/login.spec.ts` (CA2): o teste existente, agora sem sessão explícita.
- `e2e/tasks.spec.ts` (CA3 a CA8): fluxo principal, ordem e 360 px.
- Verificações manuais, registradas no PR:
  - CA1: `git status` limpo depois do `make e2e` e contagem de logins na saída (2 testes de login: `auth` e `login.spec.ts`);
  - CA9: `pnpm exec playwright test --repeat-each=3` e dois `make e2e` seguidos;
  - CA10: leitura do README;
  - CA11: `make lint`, `make test` e os checks do PR.
- Comandos: `make lint`, `make test`, `make e2e`.

## Riscos e dúvidas

- **Defeito nas telas da #11:** se o teste de 360 px ou o de ordem falhar por defeito da tela, a correção fica fora desta issue (ver "Fora de escopo"), e o PR explica o `test.fixme`.
- **`--repeat-each` e o rate limit:** com `--repeat-each=3`, o `login.spec.ts` faz 3 logins, mais o do `auth`: 4 em menos de um minuto, dentro do limite de 5. Mais repetições que isso batem no limite e não servem como verificação.
- **Caixa do shadcn (`@base-ui/react`):** o `getByRole("checkbox")` depende de o componente expor o papel `checkbox` com o rótulo do `aria-label`. Os testes unitários da #11 já usam esse papel; se o navegador real diferir, ajustar o seletor e registrar no PR.
- **Elemento `<details>`:** as concluídas ficam dentro de um `<details>` fechado. O teste precisa abrir o resumo antes de conferir o item, e o número do resumo muda conforme outras tarefas concluídas existam.

## Histórico

- 2026-10-30: criação.
- 2026-10-30: aprovada.
