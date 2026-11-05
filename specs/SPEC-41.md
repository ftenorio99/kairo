# SPEC-41: Corrigir o teste e2e da página inicial que leva para os eventos

**Issue:** #41 · **PRD:** F3 · **Classe:** implementacao-simples · **Tamanho:** P
**Status:** aprovada · **Atualizada em:** 2026-11-05

## Contexto

O teste "a página inicial leva para os eventos" (`e2e/events.spec.ts:132`) veio da #16 (SPEC-16, PR #35). A última linha dele procura o título da página com `page.getByRole("heading", { name: "Eventos" })`. Sem `exact`, o Playwright casa qualquer título que contenha "eventos", sem diferenciar maiúsculas. Em `/eventos`, isso pega dois elementos:

- o `h1` "Eventos" (`src/app/eventos/page.tsx`), que faz parte do shell estático;
- o `h2` "Próximos eventos" (`src/app/eventos/event-list.tsx`), que chega depois, dentro do `Suspense` que lê os eventos da sessão.

O resultado depende da ordem em que os dois aparecem:

- Se o `toBeVisible()` confere antes de a lista chegar, só o `h1` existe e o teste passa.
- Se a lista já chegou, o locator resolve para 2 elementos e o Playwright falha em strict mode.

A issue diz que no CI o teste passa, mas ele também falha lá e só passa no retry. No CI do merge do PR #47 (run 41953610226), o log mostra a primeira tentativa falhando com "resolved to 2 elements", a segunda passando e o relatório fechando com "1 flaky". Localmente, com `retries: 0` (`playwright.config.ts`), a primeira falha já derruba o `make e2e`.

## Objetivo

O teste confere o título `h1` "Eventos" de forma determinística: ele passa com a lista de eventos carregada ou ainda carregando, sem depender do retry do CI.

## Comportamento esperado

- O teste continua com os mesmos passos: abre `/`, clica no link "Eventos", confere a URL `/eventos` e confere que o título da página está visível.
- O locator do título casa só o `h1` "Eventos", mesmo com o `h2` "Próximos eventos" na tela.
- A página não muda.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                   | Verificação                |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------- |
| CA1 | Em `e2e/events.spec.ts`, o locator do título no teste "a página inicial leva para os eventos" resolve para exatamente 1 elemento, o `h1` "Eventos", também depois que a região "Próximos eventos" aparece. | manual (ver Testes)        |
| CA2 | `make e2e` passa localmente, com `retries: 0`, em 3 execuções seguidas.                                                                                                                                    | manual                     |
| CA3 | No CI do PR, o job `e2e` passa, e o log não marca este teste como `flaky` nem mostra uma tentativa dele com `✘`.                                                                                           | manual (log do CI)         |
| CA4 | O diff contra a `main` só altera `e2e/events.spec.ts` (fora a spec). Nenhum arquivo de `src/` muda.                                                                                                        | manual (`git diff --stat`) |
| CA5 | `make lint` e `make test` passam.                                                                                                                                                                          | CI                         |

## Fora de escopo

- O teste instável de `list-manager.test.tsx`, que é a #42.
- Mudar a página `/eventos`, os títulos ou o `Suspense`.
- Mudar `retries` ou outra configuração do Playwright.
- Revisar os outros seletores de título dos testes e2e. A busca por `getByRole("heading"` sem `exact` mostrou só `e2e/login.spec.ts:18` ("kairo"), que hoje casa um único título, e ninguém relatou problema nele.

## Desenho técnico

**Arquivos e módulos:** `e2e/events.spec.ts`, só na linha do título do teste "a página inicial leva para os eventos".

**Dados:** nenhum.

**Interfaces:** nenhuma.

**Decisões:**

- O locator passa a ser `page.getByRole("heading", { name: "Eventos", exact: true })`. É a sugestão do próprio Playwright no erro ("aka getByRole('heading', { name: 'Eventos', exact: true })"), e continua conferindo o texto inteiro do título. Alternativa descartada: `{ level: 1, name: "Eventos" }`, que também resolve, mas aceitaria um `h1` com outro texto que contenha "eventos".

**Fontes da documentação:**

- `@playwright/test` 1.64.1 (`node_modules/@playwright/test/package.json`): `getByRole` com `exact`. A mensagem de erro do próprio Playwright no log do CI sugere esse locator. A documentação não foi conferida.

**ADR:** nenhum.

## Testes

- **CA1:** com o locator novo, acrescente temporariamente, antes do `toBeVisible()`, a espera `await expect(page.getByRole("region", { name: "Próximos eventos" })).toBeVisible();`. Isso força o cenário em que os dois títulos estão na tela. Rode `pnpm exec playwright test e2e/events.spec.ts -g "página inicial"` e veja o teste passar. Com o locator antigo e a mesma espera, o teste tem que falhar com "resolved to 2 elements". Depois, retire a espera e reverta o locator antigo.
- **CA2:** `make e2e` três vezes seguidas, todas verdes.
- **CA3:** no log do job `e2e` do PR, procure a linha do teste: deve haver só `✓`, sem `retry #1` nem `flaky`.
- **CA4:** `git diff origin/main...HEAD --stat`.
- **CA5:** `make lint` e `make test`.

## Riscos e dúvidas

- Nenhum relevante: a mudança é de uma linha, só no teste.

## Histórico

- 2026-11-05: criação.
- 2026-11-05: aprovada.
