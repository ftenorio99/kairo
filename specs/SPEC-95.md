# SPEC-95: Redesenho do login, dos ajustes e da navegação

**Issue:** #95 · **PRD:** F1, F5, F6, F16, F20 · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A #91 trocou a identidade visual do kairo pela linguagem de folha de dados técnica ([ADR 0018](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)), com o `docs/design.md` como fonte da verdade. As #92 e #93 adaptaram as telas de tarefas e da agenda. Esta issue adapta as telas que sobraram:

- a tela de login (F1);
- os Ajustes, com o tema (F16), as notificações (F5), os lembretes (F5) e os tokens de API (F20);
- a navegação principal (F6), que é a barra lateral no computador e a barra inferior no celular.

A classe é `implementacao-complexa` porque o `login-form.tsx` chama o `authClient.signIn`, e a revisão humana do login é obrigatória. A mudança é só visual: fluxos, funcionalidades e regras de negócio não mudam.

## Objetivo

O login, os Ajustes e a navegação seguem a tipografia, os campos e a profundidade do `docs/design.md`, sem mudar o que o usuário consegue fazer.

## Comportamento esperado

| Tela      | O que muda                                                                                                                                                                                                                                                                       | O que não muda                                                                                                                      |
| --------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Login     | Nome "kairo" em peso 800, com tracking negativo. Os campos usam o `Input` base, com 40 px de altura. Com erro de credencial, os dois campos ganham o contorno de erro.                                                                                                           | Os rótulos, os `id`, o `autocomplete`, as mensagens de erro, o botão Entrar e o redirecionamento para `/`.                          |
| Ajustes   | `h1` em peso 800 com tracking negativo; `h2` em peso 700. As seções ficam separadas por 32 px e por um fio de 1 px em `--border`. O horário dos lembretes de dia inteiro e as datas dos tokens ficam em `font-mono`. O bloco do token recém-criado ganha o contorno em `--rule`. | A ordem das seções, os textos, os botões e o que cada ação faz.                                                                     |
| Navegação | Fio de 1 px em `--rule` separando a navegação da área central: em cima, no celular, e à direita, no computador.                                                                                                                                                                  | Os itens, os ícones, os rótulos, o item ativo em `--nav-active`, a largura de 260 px, os alvos de 44 px no celular e a área segura. |

O tema escuro usa as mesmas regras, pelos tokens da `.dark` em `src/app/globals.css`.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                               | Verificação                                                                                       |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- |
| CA1  | No login, o `h1` "kairo" tem as classes de peso 800 (`font-extrabold`) e tracking `-0.025em`.                                                                                                                                                          | unitário (`src/app/login/page.test.tsx`, novo)                                                    |
| CA2  | Os campos E-mail e Senha do login são o `Input` base (`data-slot="input"`), com `h-10`, e continuam com os mesmos `id`, `name`, `type`, `autocomplete` e `required`. Os rótulos continuam ligados aos campos.                                          | unitário (`login-form.test.tsx`)                                                                  |
| CA3  | Com a resposta 401, 400 ou 429 do login, os dois campos ficam com `aria-invalid="true"` e `aria-describedby` apontando para a mensagem de erro, que continua em `role="alert"`. Ao enviar de novo, o `aria-invalid` sai enquanto a resposta não chega. | unitário (`login-form.test.tsx`)                                                                  |
| CA4  | Entrar, ver a página inicial e sair continuam funcionando.                                                                                                                                                                                             | e2e (`e2e/login.spec.ts`, sem mudança)                                                            |
| CA5  | Em `/ajustes`, o `h1` "Ajustes" tem peso 800 e tracking `-0.025em`, e os quatro `h2` têm peso 700.                                                                                                                                                     | e2e (`e2e/design.spec.ts`, pelo `font-weight` computado)                                          |
| CA6  | Em `/ajustes`, cada seção depois da primeira tem um fio de 1 px em `--border` em cima, e a distância entre as seções é de 32 px.                                                                                                                       | e2e (`e2e/design.spec.ts`, pelo `border-top` computado das seções 2 a 4)                          |
| CA7  | O campo do horário dos lembretes de dia inteiro usa `font-mono`.                                                                                                                                                                                       | unitário (`reminder-settings.test.tsx`)                                                           |
| CA8  | Na lista de tokens, as datas de "Criado em" e de "Último uso" ficam num `<time>` em `font-mono`. Quando o token nunca foi usado, "nunca" fica em texto comum, sem `<time>`.                                                                            | unitário (`api-token-settings.test.tsx`)                                                          |
| CA9  | O bloco "Token gerado" tem o contorno de 1 px em `--rule` (`border-rule`), sem `border-primary`. O token continua no `data-testid="created-token"`, em `font-mono`, com os botões de copiar e de fechar.                                               | unitário (`api-token-settings.test.tsx`) e e2e (`e2e/api-tokens.spec.ts`, sem mudança no fluxo)   |
| CA10 | Em 360 px, a navegação tem `border-top` de 1 px na cor de `--rule`. Em 1280 px, tem `border-right` de 1 px na cor de `--rule` e nenhuma borda em cima. Vale nos temas claro e escuro.                                                                  | e2e (`e2e/responsive.spec.ts`)                                                                    |
| CA11 | Os itens da navegação, o item ativo, a largura de 260 px, os alvos de 44 px e o painel de detalhes acima da navegação continuam como antes.                                                                                                            | e2e (`e2e/responsive.spec.ts`, `e2e/theme.spec.ts` e os e2e de painel das #92 e #93, sem mudança) |
| CA12 | `/login` e `/ajustes`, inclusive com o bloco "Token gerado" aberto, não têm `border-radius` nem `box-shadow`, nos temas claro e escuro.                                                                                                                | e2e (`e2e/design.spec.ts`: as páginas de sempre e um teste novo que gera um token)                |
| CA13 | O `docs/design.md` ganha a seção "Navegação", com o fio em `--rule`, o item ativo e a nota de que recolher a barra lateral para 68 px ainda não existe.                                                                                                | revisão do diff                                                                                   |
| CA14 | `make test` e `make lint` verdes.                                                                                                                                                                                                                      | CI                                                                                                |
| CA15 | No tema escuro, o login, os Ajustes e a navegação ficam legíveis, com os fios visíveis.                                                                                                                                                                | manual, no preview ou na homologação                                                              |

## Fora de escopo

- Recolher a barra lateral para 68 px. O `docs/design.md` prevê o recolhimento, mas ele seria uma funcionalidade nova. Pode virar uma issue separada.
- Mudar os fluxos de login, notificações, lembretes e tokens, ou os textos das telas.
- Mudar os tokens ou os componentes base (`src/components/ui/`), que são da #91.
- Trocar os ícones ou a ordem dos itens da navegação.

## Desenho técnico

**Arquivos e módulos:**

- `src/app/login/page.tsx`: o `h1` passa de `text-4xl font-semibold tracking-tight` para `text-4xl font-extrabold tracking-[-0.025em]`.
- `src/app/login/login-form.tsx`:
  - os dois `<input>` com a `inputClass` própria viram o `Input` de `@/components/ui/input`, com `className="h-10 md:text-base"`;
  - a `inputClass` sai;
  - a mensagem de erro ganha `id`, e os campos recebem `aria-invalid` e `aria-describedby` quando há erro.

  A chamada ao `authClient.signIn.email`, o `errorMessage` e o `router.replace("/")` não mudam.

- `src/app/(app)/ajustes/page.tsx`:
  - `h1` com `text-3xl font-extrabold tracking-[-0.025em]`, como `/tarefas` e `/eventos`;
  - `h2` com `text-lg font-bold`, como o `event-list.tsx`;
  - o `main` passa de `space-y-6` para `space-y-8`;
  - as seções 2 a 4 ganham `border-t pt-8`. A cor do fio vem da regra base, `* { border-border }`.
- `src/app/(app)/ajustes/reminder-settings.tsx`: o `Input` do horário ganha `font-mono`.
- `src/app/(app)/ajustes/api-token-settings.tsx`:
  - o bloco "Token gerado" troca `border-primary` por `border-rule`;
  - o `<code data-testid="created-token">` ganha `font-mono`;
  - as datas do item passam a sair num `<time dateTime={iso} className="font-mono">`, com o `formatDateTime` de hoje.
- `src/components/app-nav.tsx`: o `nav` ganha `border-rule`, para a cor valer nas duas bordas que ele já tem (`border-t` no celular e `md:border-r` no computador).
- `docs/design.md`: seção "Navegação" em "Componentes" e linha no histórico.
- Testes: `src/app/login/page.test.tsx` (novo), `login-form.test.tsx`, `reminder-settings.test.tsx`, `api-token-settings.test.tsx`, `src/components/app-nav.test.tsx`, `e2e/design.spec.ts` e `e2e/responsive.spec.ts`.

**Dados:** nenhum.

**Interfaces:** nenhuma nova. As props de `LoginForm`, `ApiTokenSettings`, `ReminderSettings`, `ThemeSettings`, `PushSettings` e `AppNav` não mudam.

**Decisões:**

- A barra lateral continua fixa em 260 px — o corpo da issue tira do escopo "mudar fluxos, funcionalidades", e o recolhimento seria uma funcionalidade nova. Alternativa descartada: implementar o recolhimento aqui. (recomendação da triagem)
- Os campos do login usam o `Input` base — assim seguem "Campos de texto" do `docs/design.md`, como os outros formulários. Alternativa descartada: ajustar a `inputClass` à mão, que duplica o componente base. (recomendação da triagem)
- Os campos do login ficam com `h-10`, e não com o `h-8` padrão do `Input` — o campo de hoje tem cerca de 42 px (`py-2` e `text-base`), e o login é a tela de toque mais usada no celular. Alternativa descartada: o `h-8`, que diminuiria o alvo de toque.
- O fio da navegação e o contorno do token recém-criado usam `--rule` — o `docs/design.md` ("Profundidade", item 1) reserva `--rule` para separar áreas e contornar elementos de destaque. Hoje o token usa `border-primary`, que tem a mesma cor de `--rule` nos dois temas (`#121212` e `#f2f2ee`), mas pelo papel errado. A navegação usa `--border`, o fio das divisões internas. Alternativa descartada: manter o fio neutro na navegação. (recomendação da triagem)
- As seções dos Ajustes ficam separadas por um fio em `--border` — são divisões dentro da mesma página, e o `docs/design.md` ("Espaçamento") separa os grupos por 32 px e por um fio. Alternativa descartada: fio em `--rule`, que daria às seções o peso de uma área à parte.
- As datas dos tokens vão em `<time>` com `font-mono` — a regra "Números como dados" do `docs/design.md` pede `font-mono` em datas, e o `<time>` dá ao teste um alvo sem depender do texto. "nunca" fica em Archivo, porque não é número. (recomendação da triagem)
- Os títulos seguem a tipografia do `docs/design.md`: página em peso 800 e seção em 700, com as mesmas classes de `/tarefas` e `/eventos`. (recomendação da triagem)
- O item ativo da navegação continua com `--nav-active` e `--nav-active-foreground` ("Chips e filtros · Selecionado"), e os ícones e os rótulos não mudam. (recomendação da triagem)
- Com erro de credencial, os dois campos do login ficam com `aria-invalid` — o login não diz qual campo errou, e o `docs/design.md` ("Campos de texto · Erro") pede o contorno em `--destructive`, que o `Input` base já aplica por `aria-invalid`. Alternativa descartada: marcar só a senha, que sugeriria que o e-mail está certo.

**Fontes da documentação:** nenhuma decisão de biblioteca. As classes usadas (`font-extrabold`, `tracking-[...]`, `border-rule`, `font-mono`) já existem no projeto, no Tailwind e nos tokens de `src/app/globals.css`.

**ADR:** nenhum (aplica a ADR 0018).

## Testes

- **Unitários (Vitest, `make test`):**
  - `page.test.tsx`: o `h1` (CA1).
  - `login-form.test.tsx`: os campos com `data-slot="input"`, `h-10` e os atributos de hoje (CA2); o erro 401 e o 429 com `aria-invalid`, `aria-describedby` e `role="alert"`, e o reenvio limpando o `aria-invalid` (CA3).
  - `reminder-settings.test.tsx`: `font-mono` no campo (CA7).
  - `api-token-settings.test.tsx`: `<time>` com `font-mono` e "nunca" sem `<time>` (CA8); `border-rule` no bloco "Token gerado" e `font-mono` no token (CA9).
  - `app-nav.test.tsx`: a classe `border-rule` no `nav`.
- **Ponta a ponta (Playwright, `make e2e`):**
  - `design.spec.ts`: o peso dos títulos (CA5) e os fios das seções (CA6) em `/ajustes`; um teste que gera um token e confere a página sem cantos nem sombras, nos dois temas (CA12).
  - `responsive.spec.ts`: a cor e a espessura do fio da navegação em 360 px e em 1280 px, nos dois temas (CA10).
  - Sem mudança e verdes: `login.spec.ts` (CA4), `api-tokens.spec.ts` (CA9), `theme.spec.ts`, os testes do painel e o resto do `responsive.spec.ts` (CA11).
- **Manual:** o tema escuro, no preview ou na homologação (CA15).

## Passos de produção

nenhum

## Riscos e dúvidas

- O `auth.setup.ts` entra pelo formulário de login antes de todos os e2e. Se um campo perder o rótulo ou o `name`, a suíte inteira cai. O CA2 trava esses atributos no unitário.
- O `Input` base usa `text-base md:text-sm`. Para o login manter os 16 px de hoje também no computador, o `className` passa `md:text-base`, que o `cn` (tailwind-merge) põe no lugar do `md:text-sm`. Abaixo de 768 px, o `text-base` evita o zoom do iOS ao focar o campo.
- O `border-rule` no `nav` não pode criar uma borda nova: a classe só define a cor, e as larguras continuam vindo de `border-t` e `md:border-r`, com `md:border-t-0`.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
