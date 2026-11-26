# SPEC-112: Unificar cabeçalhos da agenda, barra de navegação mobile e seletor Dia/Semana/Mês

**Issue:** #112 · **PRD:** F4, F6, F8 · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-26

## Contexto

O `docs/design.md` ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)) define a identidade de folha de dados técnica com títulos de página (`<h1>`) em peso 800 (`text-3xl font-extrabold tracking-[-0.025em]`) e alvos de toque confortáveis no celular (F6). Hoje, porém, existem três assimetrias de layout e navegação:

- Em Hoje (`/`), Semana (`/semana`) e Mês (`/mes`), o `<h1>` é o texto `kairo` (`text-2xl font-semibold`) via `AppHeader`, deixando o título da data/período em `<h2>`, diferente de Tarefas, Eventos, Buscar e Ajustes.
- No celular, a barra inferior usa `grid-cols-7` com 6 links e o botão "Sair", apertando cada item em telas de 360 px.
- Nas visões da agenda (F4, F8), os botões de navegação temporal (`Dia anterior`, `Hoje`, `Próximo dia`) ficam misturados na mesma fileira com os links de troca de visão (`Ver semana`, `Ver mês`), e `/mes` não é alcançável diretamente a partir de `/` nem destaca a visão ativa.

## Objetivo

As telas da agenda passam a ter `<h1>` unificado no padrão do `docs/design.md`, a marca `kairo` fica no topo da sidebar no computador, a barra inferior do celular passa a ter 7 colunas, com "Mês" logo abaixo de "Semana" (revisado pela #131), e "Sair" em Ajustes no celular, e o cabeçalho da agenda separa navegação temporal do seletor `Dia | Semana | Mês`.

## Comportamento esperado

| Área                                                    | Comportamento                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Barra inferior no celular (`< 768 px`)                  | Exibe os 7 links principais (`Hoje`, `Semana`, `Mês`, `Tarefas`, `Eventos`, `Buscar`, `Ajustes`) em `grid-cols-7`, sem o botão "Sair". Cada link mantém alvo mínimo de 44 × 44 px e `safe-area-inset-bottom`.                                                                                                                                                                                                                                                                                                               |
| Barra lateral no computador (`>= 768 px`)               | Exibe a marca `kairo` no topo da sidebar (em peso 800 com ponto/detalhe em `--brand`, sem ser `<h1>`), os 7 links principais e o botão "Sair" fixado na base (`md:mt-auto`), mantendo 260 px de largura e fio `border-rule` à direita.                                                                                                                                                                                                                                                                                      |
| "Sair" em `/ajustes`                                    | Uma seção `Conta` no fim de `/ajustes` (com `border-t pt-8`) oferece o botão "Sair" (`SignOutButton`), garantindo acesso fácil no celular e disponível também no computador.                                                                                                                                                                                                                                                                                                                                                |
| Cabeçalho das visões da agenda (`/`, `/semana`, `/mes`) | Remove `AppHeader` do `<main>`. O título da visão (`formatDayTitle`, `formatWeekTitle`, `formatMonthTitle`) passa a ser o `<h1>` da página em `text-3xl font-extrabold tracking-[-0.025em]`.                                                                                                                                                                                                                                                                                                                                |
| Barra de controles da agenda                            | Dois grupos distintos na mesma linha (`flex flex-wrap items-center justify-between gap-2`): à esquerda, navegação temporal (`Anterior`, `Hoje`/`Esta semana`/`Este mês`, `Próximo` com `aria-label` claro ou rótulos curtos e acessíveis); à direita, seletor de visão `Dia \| Semana \| Mês` em formato de links retangulares contíguos (`nav` com `aria-label="Visão da agenda"`), marcando a visão ativa com `aria-current="page"` em `--nav-active` / `--nav-active-foreground` e preservando a data de foco (`?dia=`). |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                 | Verificação                                                                                                                        |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| CA1 | Em 360 px, o `<nav aria-label="Principal">` exibe exatamente 7 links (`Hoje`, `Semana`, `Mês`, `Tarefas`, `Eventos`, `Buscar`, `Ajustes`) em 7 colunas, sem o botão "Sair" visível na barra inferior, com cada alvo `>= 44 × 44 px` e sem rolagem horizontal.                            | unitário (`src/components/app-nav.test.tsx`) e e2e (`e2e/responsive.spec.ts`)                                                      |
| CA2 | Em 1280 px, a barra lateral mantém 260 px, exibe a marca `kairo` no topo (sem usar `<h1>`), os 7 links principais e o botão "Sair" visível na base.                                                                                                                                      | unitário (`src/components/app-nav.test.tsx`) e e2e (`e2e/responsive.spec.ts`, `e2e/login.spec.ts`)                                 |
| CA3 | Em `/ajustes`, existe a seção "Conta" com o botão "Sair" funcional, permitindo encerrar a sessão no celular (360 px) e redirecionando para `/login`.                                                                                                                                     | unitário (`src/app/(app)/ajustes/page.test.tsx`) e e2e (`e2e/login.spec.ts` ou `e2e/responsive.spec.ts`)                           |
| CA4 | Em `/`, `/semana` e `/mes`, existe exatamente um `<h1>` na página, correspondendo ao título da data/semana/mês, com peso 800 (`font-extrabold`) e tracking `-0.025em` (`text-3xl`).                                                                                                      | unitário (`day-view.test.tsx`, `week-view.test.tsx`, `month-view.test.tsx`) e e2e (`e2e/design.spec.ts`, `e2e/responsive.spec.ts`) |
| CA5 | Em `/`, `/semana` e `/mes`, o seletor de visão (`nav` com `aria-label="Visão da agenda"`) oferece os links `Dia`, `Semana` e `Mês`, marca a visão atual com `aria-current="page"` (fundo `--nav-active`, texto `--nav-active-foreground`) e navega preservando a data em foco (`?dia=`). | unitário (`agenda-view-switcher.test.tsx` ou nos testes de `day-view`, `week-view`, `month-view`) e e2e (`e2e/agenda.spec.ts`)     |
| CA6 | A navegação temporal (`Dia anterior`/`Hoje`/`Próximo dia`, `Semana anterior`/`Esta semana`/`Próxima semana`, `Mês anterior`/`Este mês`/`Próximo mês`) continua funcionando em todas as visões e permanece separada do seletor de visão na barra de controles.                            | unitário (`day-view.test.tsx`, `week-view.test.tsx`, `month-view.test.tsx`) e e2e (`e2e/agenda.spec.ts`)                           |
| CA7 | Nenhuma tela tocada (`/`, `/semana`, `/mes`, `/ajustes`) tem `border-radius`, `box-shadow` ou rolagem horizontal em 360 px e 1280 px, nos temas claro e escuro.                                                                                                                          | e2e (`e2e/design.spec.ts`, `e2e/responsive.spec.ts`)                                                                               |
| CA8 | `docs/design.md` reflete a barra inferior de 7 itens, a marca `kairo` na sidebar, "Sair" em Ajustes no celular e o seletor de visão da agenda.                                                                                                                                           | revisão do diff                                                                                                                    |
| CA9 | `make test` e `make lint` verdes.                                                                                                                                                                                                                                                        | CI                                                                                                                                 |

## Fora de escopo

- Recolher a barra lateral desktop para 68 px (issue futura prevista no `docs/design.md`).
- Alterar cartões de eventos/tarefas, coluna de `12ch` da agenda ou tela `/tarefas` (cobertos na #113).
- Alterar espaçamento geral (`p-4` → `md:p-8`), `QuickCapture`, `Sheet` ou densidade interna de Semana/Mês (cobertos na #114).
- Alterar fluxos de autenticação do Better Auth.

## Desenho técnico

**Arquivos e módulos:**

- `src/components/app-nav.tsx`:
  - Mantém `grid-cols-7` no `<ul>`, agora com os 7 links (inclui `Mês`).
  - Adiciona cabeçalho de marca no topo da sidebar (`hidden md:flex items-center px-3 pb-3 mb-1 border-b border-border`) com `<span>` `kairo` em `text-xl font-extrabold tracking-[-0.025em]` e um quadrado/ponto em `bg-brand` (sem `rounded`).
  - O `<li>` do `SignOutButton` ganha `hidden md:block md:mt-auto` (visível na sidebar desktop, oculto na barra inferior mobile).
- `src/app/(app)/ajustes/page.tsx`:
  - Adiciona seção final `<section aria-labelledby="conta" className="space-y-3 border-t pt-8">` com `<h2 id="conta" className="text-lg font-bold">Conta</h2>` e `<SignOutButton variant="outline">Sair</SignOutButton>`.
- `src/app/agenda/agenda-view-switcher.tsx` (novo):
  - Componente apresentacional que recebe `active: "day" | "week" | "month"` e `focusDate: string` e renderiza `<nav aria-label="Visão da agenda">` com os 3 links `Dia` (`dayHref(focusDate)`), `Semana` (`weekHref(focusDate)`), `Mês` (`monthHref(focusDate)`) em estilo retangular de chips/abas (`border`, ativo com `aria-current="page"` usando `bg-nav-active text-nav-active-foreground border-nav-active`).
- `src/app/agenda/day-view.tsx`, `src/app/agenda/week-view.tsx`, `src/app/agenda/month-view.tsx`:
  - Promove o título da visão de `<h2>` (`text-xl font-semibold`) para `<h1>` (`text-3xl font-extrabold tracking-[-0.025em]`).
  - Agrupa a barra de controles em `flex flex-wrap items-center justify-between gap-2` com o `<nav>` de navegação temporal à esquerda e `<AgendaViewSwitcher>` à direita; remove os links avulsos `Ver semana`, `Ver dia`, `Ver mês` que ficam substituídos pelo seletor.
- `src/app/(app)/page.tsx`, `src/app/(app)/semana/page.tsx`, `src/app/(app)/mes/page.tsx`:
  - Removem `<AppHeader />`. `src/app/agenda/app-header.tsx` pode ser removido se não tiver outro uso.
- `docs/design.md`: atualiza a seção "Navegação" e o histórico.
- Testes: `src/components/app-nav.test.tsx`, `src/app/agenda/day-view.test.tsx`, `src/app/agenda/week-view.test.tsx`, `src/app/agenda/month-view.test.tsx`, `src/app/(app)/ajustes/page.test.tsx`, `e2e/responsive.spec.ts`, `e2e/login.spec.ts`, `e2e/agenda.spec.ts`, `e2e/design.spec.ts`.

**Dados:** nenhum.

**Interfaces:**

- Novo componente `AgendaViewSwitcher({ active, focusDate }: { active: "day" | "week" | "month"; focusDate: string })`.
- Nenhuma rota ou Server Action nova.

**Decisões:**

- Manter "Sair" na base da sidebar desktop (`hidden md:block`) e adicioná-lo na seção "Conta" em `/ajustes` — deixa a barra inferior mobile só com os links, sem "Sair" (~51 px por alvo em 360 px com 7 colunas) sem quebrar o acesso imediato no desktop nem `e2e/login.spec.ts`. Alternativa descartada: colocar "Sair" em barra fixa no topo mobile, que consumiria espaço vertical em todas as telas. (recomendação da triagem)
- Incluir `Mês` na navegação principal, logo abaixo de `Semana`, com 7 colunas também no celular (rótulo "Mês", para caber). Revisado pela #131: a decisão original desta SPEC era manter 6 links e deixar `Mês` só no seletor da agenda, mas a pessoa pediu o link na barra principal. O seletor `Dia | Semana | Mês` da agenda continua existindo. (decisão da pessoa, #131)
- Exibir a marca `kairo` na sidebar desktop com `<span>` em peso 800 (não `<h1>`) — garante um único `<h1>` por página no `<main>`, alinhado ao `docs/design.md` ("Tipografia") e às telas `/tarefas`, `/eventos`, `/busca` e `/ajustes`. Alternativa descartada: manter `<h1>kairo</h1>` em `AppHeader`, que duplicava hierarquia com o título da data. (recomendação da triagem)

**Fontes da documentação:** nenhuma decisão de biblioteca. Usa apenas componentes e tokens já presentes no projeto (`next/link`, Tailwind CSS v4, tokens de `src/app/globals.css`).

**ADR:** nenhum (aplica a ADR 0018).

## Testes

- **Unitários (Vitest, `make test`):**
  - `app-nav.test.tsx`: 7 links na lista principal, classe `grid-cols-7`, marca `kairo` presente sem `<h1>`, botão `Sair` com `hidden md:block`.
  - `day-view.test.tsx`, `week-view.test.tsx`, `month-view.test.tsx`: título em `<h1>` com `text-3xl font-extrabold tracking-[-0.025em]`, seletor `Visão da agenda` com `aria-current="page"` na visão ativa e preservação de `?dia=`, navegação temporal mantida.
  - `ajustes/page.test.tsx` (novo ou existente): seção `Conta` com botão `Sair`.
- **Ponta a ponta (Playwright, `make e2e`):**
  - `e2e/responsive.spec.ts`: atualizar `SCREENS` para os novos `<h1>` das telas de agenda, conferir 7 links visíveis no `<nav>` mobile (`>= 44 × 44 px`), marca `kairo` e `Sair` na sidebar desktop, sem rolagem horizontal.
  - `e2e/login.spec.ts`: conferir login → `/` (título da agenda visível) → logout pelo botão `Sair` no desktop e também em `/ajustes` no mobile.
  - `e2e/agenda.spec.ts`: conferir troca entre `Dia`, `Semana` e `Mês` pelo seletor preservando a data.
  - `e2e/design.spec.ts`: conferir `font-weight: 800` nos `<h1>` de `/`, `/semana`, `/mes` e ausência de `border-radius`/`box-shadow`.

## Passos de produção

nenhum

## Riscos e dúvidas

- `e2e/login.spec.ts` hoje verifica `page.getByRole("heading", { name: "kairo" })` após o login; com a remoção de `AppHeader`, esse teste deve passar a verificar o `<h1>` da visão do dia (ou a URL `/` + `<nav aria-label="Principal">`).
- `e2e/agenda.spec.ts` pode clicar nos links antigos `Ver semana`, `Ver dia` e `Ver mês`; os testes devem ser atualizados para usar os links `Dia`, `Semana` e `Mês` do seletor `Visão da agenda`.

## Histórico

- 2026-11-21: criação.
- 2026-11-21: aprovada.
- 2026-11-26: revisada pela #131: "Mês" entra na barra inferior do celular, com 7 colunas (CA1, CA2, CA8 e decisões). A decisão anterior de 6 links fica registrada acima como substituída.
