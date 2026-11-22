# SPEC-114: Refinar espaçamento geral, captura rápida, painel de detalhes e visão Semana/Mês

**Issue:** #114 · **PRD:** F4, F6, F8, F13 · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-21

## Contexto

O `docs/design.md` ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)) busca uma interface "precisa, densa sem ser apertada e sem ornamento", com espaçamento em múltiplos de 4 e 8 px. Na revisão visual das telas atuais, quatro detalhes de acabamento destoam dessa proporção:

- A captura rápida (`QuickCapture`, F13) tem `pt-4` somado ao `p-4` do `<main>` logo abaixo, criando vão duplo no topo, e o input `border-transparent` deixa o botão `Adicionar` visualmente solto em repouso.
- Todas as telas usam `p-4` (16 px) fixo tanto no celular quanto no computador, deixando o conteúdo colado às margens no desktop.
- O painel de detalhes (`Sheet`) não possui botão explícito de fechar (`×`) no cabeçalho, nem separação visual entre o título e o formulário, e mantém `p-4` fixo no desktop.
- Na visão Semana (F4), dias vazios ocupam altura excessiva com `"Nada."`; na visão Mês (F8), as células no desktop (`p-1 md:min-h-24`) ficam apertadas para 3 itens + `+N`.

## Objetivo

As telas principais ganham respiro proporcional no computador, a captura rápida fica visualmente ancorada e sem vão duplo no topo, o `Sheet` ganha cabeçalho com botão fechar e separador, e as visões Semana e Mês ficam com densidade mais equilibrada.

## Comportamento esperado

| Área                                                         | Comportamento                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Captura rápida (`QuickCapture`)                              | Usa `px-4 pt-4 pb-0 md:px-8 md:pt-6` (alinhado ao padding horizontal do `<main>`). O input em repouso usa `border-transparent border-b-border` (fio inferior discreto), mantendo o contorno completo no foco (`focus-visible:border-ring`) e no erro (`aria-invalid:border-destructive`).                             |
| Padding responsivo das páginas (`src/app/(app)/**/page.tsx`) | As telas `/mes`, `/tarefas`, `/eventos`, `/busca` e `/ajustes` usam `px-4 py-5 md:px-8 md:py-8` dentro de `max-w-[840px]`. As telas `/` e `/semana` (que recebem `QuickCaptureSlot` acima do `<main>`) usam `px-4 pt-3 pb-5 md:px-8 md:pt-4 md:pb-8`, eliminando o vão duplo no topo.                                 |
| Painel de detalhes (`Sheet`)                                 | O cabeçalho exibe `Drawer.Title` à esquerda e um botão fechar (`Drawer.Close` com ícone `X` e `aria-label="Fechar"`) à direita, separado do conteúdo por `border-b border-border pb-3`. O conteúdo interno usa `p-4 md:p-6`. Ao clicar no botão fechar, o painel fecha sem salvar e devolve o foco para `finalFocus`. |
| Visão Semana (`WeekView`)                                    | Dias sem itens exibem o cabeçalho do dia e o texto `"Nada."` de forma mais compacta (`text-xs text-muted-foreground` e `pt-3` em vez de `pt-4` + `space-y-2` largo), reduzindo a rolagem vertical da semana.                                                                                                          |
| Visão Mês (`MonthView`)                                      | As células da grade usam `p-1.5` e `md:min-h-28` no computador (mantendo `min-h-16` no celular e `gap-1` interno), melhorando a legibilidade dos até 3 itens + `+N`.                                                                                                                                                  |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                        | Verificação                                                                                                            |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| CA1 | Em `QuickCapture`, o campo de texto tem fio inferior em repouso (`border-transparent border-b-border`), mantém o comportamento de foco/erro e o container alinha-se ao padding horizontal (`px-4 md:px-8`).                                     | unitário (`src/components/quick-capture.test.tsx`)                                                                     |
| CA2 | Em `/`, `/semana`, `/mes`, `/tarefas`, `/eventos`, `/busca` e `/ajustes`, o `<main>` aplica padding horizontal responsivo (`px-4 md:px-8`, ou seja, 16 px em 360 px e 32 px em 1280 px) e não gera rolagem horizontal em 360 px nem em 1280 px. | e2e (`e2e/responsive.spec.ts`)                                                                                         |
| CA3 | Em `/` e `/semana`, a captura rápida continua acima do título sem sobreposição e sem vão duplo excessivo no topo.                                                                                                                               | e2e (`e2e/responsive.spec.ts`, `e2e/quick-capture.spec.ts`)                                                            |
| CA4 | No `Sheet`, existe um botão acessível `Fechar` (`getByRole("button", { name: "Fechar" })`) no cabeçalho com separador inferior (`border-b`); clicar nele fecha o painel sem salvar e devolve o foco ao botão que abriu o painel (`finalFocus`). | unitário (`src/components/ui/sheet.test.tsx` ou testes de item) e e2e (`e2e/tasks.spec.ts` / `e2e/responsive.spec.ts`) |
| CA5 | Em `WeekView`, dias sem itens renderizam `"Nada."` em formato compacto (`text-xs text-muted-foreground`), mantendo a seção clicável pelo link do dia e o destaque de hoje (`border-l-rule`).                                                    | unitário (`src/app/agenda/week-view.test.tsx`)                                                                         |
| CA6 | Em `MonthView`, cada célula usa `p-1.5` e altura mínima `md:min-h-28` em 1280 px (mantendo `min-h-16` em 360 px), sem quebrar o contorno de hoje nem os fios simples da grade.                                                                  | unitário (`src/app/agenda/month-view.test.tsx`) e e2e (`e2e/agenda.spec.ts`)                                           |
| CA7 | Nenhuma tela tocada (incluindo o `Sheet` aberto com o novo botão fechar) tem `border-radius` ou `box-shadow`, nos temas claro e escuro.                                                                                                         | e2e (`e2e/design.spec.ts`)                                                                                             |
| CA8 | `docs/design.md` registra o fio inferior da captura rápida em repouso e o cabeçalho com botão fechar do `Sheet`.                                                                                                                                | revisão do diff                                                                                                        |
| CA9 | `make test` e `make lint` verdes.                                                                                                                                                                                                               | CI                                                                                                                     |

## Fora de escopo

- Alterar navegação principal, `<h1>` da agenda ou seletor `Dia | Semana | Mês` (cobertos na #112).
- Alterar cartões de eventos/tarefas, coluna de `12ch` ou tela `/tarefas` (cobertos na #113).
- Alterar comportamento de interpretação de linguagem natural (F14) ou regras de salvamento dos formulários dentro do `Sheet`.

## Desenho técnico

**Arquivos e módulos:**

- `src/components/quick-capture.tsx`:
  - `<form>`: `mx-auto w-full max-w-[840px] space-y-1 px-4 pt-4 pb-0 md:px-8 md:pt-6`.
  - `<Input>`: `h-9 border-transparent border-b-border`.
- `src/app/(app)/page.tsx` e `src/app/(app)/semana/page.tsx`:
  - `<main>`: `mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 pt-3 pb-5 md:px-8 md:pt-4 md:pb-8`.
- `src/app/(app)/mes/page.tsx`, `src/app/(app)/tarefas/page.tsx`, `src/app/(app)/eventos/page.tsx`, `src/app/(app)/busca/page.tsx`:
  - `<main>`: `mx-auto w-full max-w-[840px] flex-1 space-y-6 px-4 py-5 md:px-8 md:py-8`.
- `src/app/(app)/ajustes/page.tsx`:
  - `<main>`: `mx-auto w-full max-w-[840px] flex-1 space-y-8 px-4 py-5 md:px-8 md:py-8`.
- `src/components/ui/sheet.tsx`:
  - `Drawer.Content`: `space-y-4 p-4 md:p-6`.
  - Cabeçalho: `<div className="flex items-center justify-between gap-2 border-b border-border pb-3">` contendo `Drawer.Title` e `<Drawer.Close render={<Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar" />}><X aria-hidden className="size-4" /></Drawer.Close>` (usando `X` de `lucide-react` e `Drawer.Close` do `@base-ui/react/drawer`).
- `src/app/agenda/week-view.tsx`:
  - Quando `day.items.length === 0`, usa layout compacto na seção do dia (`pt-3`, texto `"Nada."` em `text-xs text-muted-foreground`), preservando `border-l border-l-rule pl-3` quando o dia é hoje.
- `src/app/agenda/month-view.tsx`:
  - `DayCell`: troca `p-1` por `p-1.5` e `md:min-h-24` por `md:min-h-28`.
- `docs/design.md`: atualiza "Campos de texto · Captura rápida" e "Painel de detalhes".
- Testes: `src/components/quick-capture.test.tsx`, `src/components/ui/sheet.test.tsx` (ou existente), `src/app/agenda/week-view.test.tsx`, `src/app/agenda/month-view.test.tsx`, `e2e/responsive.spec.ts`, `e2e/design.spec.ts`, `e2e/quick-capture.spec.ts`.

**Dados:** nenhum.

**Interfaces:** nenhuma prop nova em `Sheet`, `QuickCapture`, `WeekView` ou `MonthView`.

**Decisões:**

- Usar `border-transparent border-b-border` no input da captura rápida em repouso — mantém a estética sem caixa da SPEC-94 enquanto ancora visualmente o campo ao botão `Adicionar`. Alternativa descartada: contorno completo nos 4 lados em repouso, que contraria `docs/design.md`. (recomendação da triagem)
- Alinhar o padding horizontal de `QuickCapture` e `<main>` em `px-4 md:px-8` e reduzir o `pt` do `<main>` em `/` e `/semana` — elimina o vão duplo no topo e dá respiro de folha impressa no computador. Alternativa descartada: manter `p-4` fixo em todas as telas. (recomendação da triagem)
- Adicionar `Drawer.Close` com ícone `X` e `aria-label="Fechar"` no cabeçalho do `Sheet` — oferece fechamento direto sem depender de `Esc` ou rolar até "Cancelar", preservando `finalFocus` do Base UI. Alternativa descartada: manter apenas `Esc`/véu/"Cancelar". (recomendação da triagem)

**Fontes da documentação:**

- `@base-ui/react` `^1.9.0` (instalado em `node_modules/@base-ui/react`) — `Drawer.Close` com prop `render`, padrão já adotado nos componentes Base UI do projeto (`src/components/ui/button.tsx` e `src/components/ui/sheet.tsx`).

**ADR:** nenhum (aplica a ADR 0018).

## Testes

- **Unitários (Vitest, `make test`):**
  - `quick-capture.test.tsx`: conferir classes `border-transparent border-b-border` no input e alinhamento `px-4 md:px-8`.
  - `sheet.test.tsx`: conferir botão `Fechar`, separador `border-b`, fechamento ao clicar e retorno de foco.
  - `week-view.test.tsx`: conferir estilo compacto em dias vazios (`text-xs`).
  - `month-view.test.tsx`: conferir `p-1.5` e `md:min-h-28` nas células.
- **Ponta a ponta (Playwright, `make e2e`):**
  - `e2e/responsive.spec.ts`: conferir padding horizontal responsivo e ausência de rolagem horizontal em 360 px e 1280 px.
  - `e2e/design.spec.ts`: conferir ausência de `border-radius` e `box-shadow` inclusive com o `Sheet` aberto (e botão `Fechar` visível).
  - `e2e/quick-capture.spec.ts`: sem regressão no fluxo de captura rápida.

## Passos de produção

nenhum

## Riscos e dúvidas

- Se `src/components/quick-capture.test.tsx` ou `e2e/design.spec.ts` conferir explicitamente que todas as 4 bordas do input de captura rápida são `transparent` em repouso (SPEC-94), esse teste precisará ser atualizado para conferir `border-bottom` visível e topo/laterais transparentes.
- Verificar em `src/components/ui/button.tsx` se o tamanho `icon-sm` existe; caso contrário, usar `size="sm"` com `px-2` ou `size="icon"` mantendo alvo acessível e sem `rounded`.

## Histórico

- 2026-11-21: criação.
- 2026-11-21: aprovada.
