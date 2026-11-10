# SPEC-73: Modo escuro

**Issue:** #73 · **PRD:** F16 (item 22 do fatiamento, M7) · **Classe:** implementacao-simples · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A F16 do PRD pede "tema claro e escuro, seguindo o sistema por padrão". Os requisitos não funcionais pedem "contraste adequado nos dois temas". O `src/app/globals.css` já tem a variante `dark` do Tailwind (`.dark` num ancestral) e um bloco `.dark` com os valores padrão do shadcn, mas nada aplica a classe. O `docs/design.md` diz que o modo escuro "deriva desta paleta" e que os valores "são definidos na spec da F16". Hoje há duas cores fixas fora das variáveis do tema: o destaque do item ativo da navegação (`src/components/app-nav.tsx`) e o `themeColor` (`src/app/layout.tsx`).

## Objetivo

O app abre no tema do sistema e, em Ajustes, o usuário pode fixar o claro ou o escuro naquele aparelho. As telas mudam de tema sem piscar no carregamento e mantêm um contraste de pelo menos 4,5:1 no texto.

## Comportamento esperado

**Seção "Aparência" em Ajustes,** a primeira da tela, acima de "Notificações":

- Um grupo de opções "Tema", com "Sistema", "Claro" e "Escuro". "Sistema" vem marcado na primeira visita.
- Escolher uma opção aplica o tema na hora, sem botão de salvar e sem recarregar.
- A escolha fica guardada no navegador (`localStorage`, chave `kairo-theme`, valores `system`, `light` e `dark`). Ela vale para aquele aparelho e navegador, e não para a conta.

**Aplicação do tema:**

| Escolha                                                 | Tema aplicado                           |
| ------------------------------------------------------- | --------------------------------------- |
| "Sistema", ou nada guardado                             | o do `prefers-color-scheme` do aparelho |
| "Claro"                                                 | claro, mesmo com o sistema escuro       |
| "Escuro"                                                | escuro, mesmo com o sistema claro       |
| Valor guardado inválido, ou `localStorage` indisponível | o do sistema, como "Sistema"            |

- O tema escuro é a classe `dark` no `<html>`, com `color-scheme: dark`. O claro é o `<html>` sem a classe, com `color-scheme: light`.
- O tema vale antes da primeira pintura, em todas as páginas, inclusive no `/login`. A página não abre clara para depois escurecer.
- Com "Sistema", trocar o tema do aparelho com o app aberto troca o tema do app na hora, sem recarregar.
- Uma escolha feita numa aba vale nas outras abas abertas, pelo evento `storage`.

**Paleta escura,** derivada das cores do `docs/design.md`, que é atualizado com esta tabela:

| Variável                                        | Uso                                                                       | Escuro    |
| ----------------------------------------------- | ------------------------------------------------------------------------- | --------- |
| `--background`                                  | fundo do app                                                              | `#0F172A` |
| `--foreground`                                  | texto principal                                                           | `#F1F5F9` |
| `--card`, `--popover`                           | superfícies e cartões                                                     | `#1E293B` |
| `--card-foreground`, `--popover-foreground`     | texto nas superfícies                                                     | `#F1F5F9` |
| `--muted`, `--secondary`, `--accent`            | fundos suaves, hover                                                      | `#1E293B` |
| `--muted-foreground`                            | texto secundário                                                          | `#94A3B8` |
| `--secondary-foreground`, `--accent-foreground` | texto nos fundos suaves                                                   | `#F1F5F9` |
| `--primary`                                     | botões principais                                                         | `#F1F5F9` |
| `--primary-foreground`                          | texto nos botões principais                                               | `#0F172A` |
| `--destructive`                                 | erros e exclusão                                                          | `#F87171` |
| `--border`, `--input`                           | contornos e divisores                                                     | `#334155` |
| `--ring`                                        | anel de foco                                                              | `#60A5FA` |
| `--nav-active` (nova)                           | fundo do item ativo da navegação                                          | `#172554` |
| `--nav-active-foreground` (nova)                | texto e ícone do item ativo                                               | `#93C5FD` |
| `--sidebar*`                                    | o mesmo par de `--background`/`--foreground`, `--border` e `--ring` acima |           |

- No claro, as variáveis atuais não mudam, e as duas novas valem `#EFF6FF` e `#2563EB`, as cores fixas de hoje da navegação.
- O `--primary` escuro claro sobre fundo escuro espelha o claro de hoje, em que o `--primary` é quase preto sobre branco.

**Cores fixas:**

- O destaque do item ativo da navegação passa a usar `bg-nav-active text-nav-active-foreground`, por variáveis do tema.
- O `themeColor` do `viewport` vira uma lista por esquema: `#2563EB` com `(prefers-color-scheme: light)` e `#0F172A` com `(prefers-color-scheme: dark)`.

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Verificação                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| CA1 | `resolveTheme(stored, systemDark)` devolve o tema aplicado da tabela: `system` e ausente seguem o sistema, `light` e `dark` vencem o sistema, e um valor inválido segue o sistema.                                                                                                                                                                                                                                                                                        | unitário (`src/lib/theme/theme.test.ts`)                                                                                          |
| CA2 | Todo par de texto e fundo da paleta tem contraste de pelo menos 4,5:1 no escuro, calculado pela fórmula da WCAG 2.x sobre os valores do bloco `.dark` do `src/app/globals.css`. Os pares são `foreground`/`background`, `muted-foreground`/`background`, `muted-foreground`/`card`, `card-foreground`/`card`, `primary-foreground`/`primary`, `destructive`/`background` e `nav-active-foreground`/`nav-active`. O par `nav-active` do claro também tem pelo menos 4,5:1. | unitário (`src/lib/theme/contrast.test.ts`)                                                                                       |
| CA3 | A seção "Aparência" de Ajustes mostra "Sistema", "Claro" e "Escuro", com "Sistema" marcado sem nada guardado e com o valor guardado marcado quando ele existe. Escolher uma opção grava o valor e troca a classe `dark` do `<html>` na hora.                                                                                                                                                                                                                              | unitário (`src/app/(app)/ajustes/theme-settings.test.tsx`)                                                                        |
| CA4 | Ponta a ponta, com o sistema escuro (`colorScheme: "dark"`) e nada guardado: o `<html>` tem a classe `dark` já no HTML carregado, antes de qualquer interação, e o fundo do `body` é `#0F172A`. Com o sistema claro, não tem a classe. Isso vale em `/` e em `/login`.                                                                                                                                                                                                    | e2e (`e2e/theme.spec.ts`)                                                                                                         |
| CA5 | Ponta a ponta: com o sistema claro, escolher "Escuro" em Ajustes escurece a tela sem recarregar. Recarregar e abrir `/tarefas` mantém o escuro. Voltar para "Sistema" volta ao claro.                                                                                                                                                                                                                                                                                     | e2e (`e2e/theme.spec.ts`)                                                                                                         |
| CA6 | Ponta a ponta: com "Sistema", trocar o esquema do navegador de claro para escuro (`page.emulateMedia`) troca a classe do `<html>` sem recarregar. Com "Claro" fixado, a mesma troca não muda o tema.                                                                                                                                                                                                                                                                      | e2e (`e2e/theme.spec.ts`)                                                                                                         |
| CA7 | O item ativo da navegação usa as variáveis `--nav-active` e `--nav-active-foreground`, e nenhum componente em `src/` (fora dos testes) tem cor fixa em hexadecimal nas classes.                                                                                                                                                                                                                                                                                           | unitário (`src/components/app-nav.test.tsx`) e e2e (`e2e/theme.spec.ts`, cor calculada do item ativo no escuro igual a `#93C5FD`) |
| CA8 | A página tem duas metas `theme-color`: `#2563EB` com `(prefers-color-scheme: light)` e `#0F172A` com `(prefers-color-scheme: dark)`.                                                                                                                                                                                                                                                                                                                                      | e2e (`e2e/pwa.spec.ts`)                                                                                                           |

## Fora de escopo

- **Alinhar o tema claro ao `docs/design.md`** (fundo `#F8F9FA`, primária azul nos botões, fonte IBM Plex Sans): o claro de hoje não muda, fora as duas variáveis novas da navegação.
- **Guardar a escolha na conta,** para valer em todos os aparelhos (recomendação 2 da triagem).
- **Um botão de tema na navegação** ou um atalho de teclado: a escolha fica em Ajustes.
- **`background_color` e `theme_color` do manifesto por tema:** o manifesto é estático e não aceita variação por esquema. A tela de abertura do PWA continua clara.
- **Ícones do app** em versão escura.
- **O `themeColor` seguir a escolha fixada:** ele segue o esquema do sistema, pela meta com `media`.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/theme/theme.ts` (novo): `THEME_KEY = "kairo-theme"`, o tipo `ThemeChoice = "system" | "light" | "dark"`, `parseThemeChoice(value: unknown): ThemeChoice`, `resolveTheme(stored: unknown, systemDark: boolean): "light" | "dark"` e `applyTheme(theme)`, que troca a classe `dark` e o `color-scheme` do `<html>`.
- `src/lib/theme/theme-script.ts` (novo): `THEME_SCRIPT`, o texto do script que roda no `<head>`. Ele lê o `localStorage` dentro de `try`/`catch`, aplica o tema e escuta o `change` do `matchMedia("(prefers-color-scheme: dark)")` e o evento `storage`. O texto repete a regra do `resolveTheme` em JavaScript puro, sem import, porque roda antes do React.
- `src/lib/theme/theme.test.ts` e `src/lib/theme/contrast.test.ts` (novos). O teste de contraste lê o `globals.css`, extrai os valores hexadecimais do bloco `.dark` e das variáveis novas do `:root` e calcula a razão.
- `src/app/layout.tsx`: o `<script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />` no `<head>`, antes do manifesto, e o `suppressHydrationWarning` no `<html>`, porque o script muda a classe antes da hidratação. O `themeColor` vira a lista por `media`.
- `src/app/globals.css`: os valores escuros da tabela no bloco `.dark`, as variáveis `--nav-active` e `--nav-active-foreground` no `:root` e no `.dark`, e as cores `--color-nav-active` e `--color-nav-active-foreground` no `@theme inline`.
- `src/components/app-nav.tsx`: o `ACTIVE_CLASS` com `bg-nav-active text-nav-active-foreground` e o hover igual.
- `src/app/(app)/ajustes/theme-settings.tsx` (novo): componente cliente com o grupo de opções (`<fieldset>` com `<legend>Tema</legend>` e três `<input type="radio">`). Ele lê o valor guardado depois de montar, grava no `localStorage` e chama o `applyTheme`.
- `src/app/(app)/ajustes/theme-settings.test.tsx` (novo).
- `src/app/(app)/ajustes/page.tsx`: a seção "Aparência", a primeira. Ela não depende da sessão, então fica fora do `Suspense`.
- `docs/design.md`: a tabela da paleta escura no lugar da frase "seus valores são definidos na spec da F16".
- `e2e/theme.spec.ts` (novo) e `e2e/pwa.spec.ts`.

**Dados:** nenhuma tabela, coluna ou migração. A escolha fica no `localStorage` do navegador.

**Interfaces:**

- `localStorage["kairo-theme"]`: `"system" | "light" | "dark"`. Ausente equivale a `"system"`.
- `<html class="dark" style="color-scheme: dark">` no tema escuro.
- `resolveTheme(stored: unknown, systemDark: boolean): "light" | "dark"` e `applyTheme(theme: "light" | "dark"): void`.

**Decisões:**

- A escolha é um grupo "Sistema", "Claro" e "Escuro" em Ajustes, com "Sistema" como padrão, porque o PRD diz "seguindo o sistema por padrão" (F16), e os Ajustes já guardam as preferências (SPEC-25, SPEC-26). (recomendação da triagem) Alternativa descartada: só seguir o sistema, sem escolha.
- A escolha fica no navegador, por aparelho, e não na conta. Seguir o sistema já é uma escolha por aparelho, e assim não há migração. (recomendação da triagem) Alternativa descartada: uma coluna nas preferências da conta, que pede migração.
- A paleta escura deriva do `docs/design.md`, com os valores desta spec registrados de volta nele e contraste mínimo de 4,5:1, pela regra de acessibilidade do PRD. (recomendação da triagem) Alternativa descartada: manter o `.dark` padrão do shadcn, que ignora as cores da marca.
- As cores fixas viram variáveis do tema, e o `themeColor` ganha uma versão por esquema de cores, porque o `docs/design.md` reserva a cor para estado, foco e progresso nos dois temas. (recomendação da triagem) Alternativa descartada: deixar as cores fixas iguais nos dois temas.
- O tema sai de um script inline no `<head>`, que roda antes da primeira pintura, e não de um cookie lido no servidor. O root layout continua estático (`cacheComponents`), e a escolha "Sistema" depende do aparelho, que o servidor não conhece. Alternativa descartada: cookie com a classe no HTML do servidor, que tornaria todas as páginas dinâmicas e ainda assim não resolveria o "Sistema".
- O script é escrito à mão, sem a biblioteca `next-themes`. São poucas linhas, e o projeto evita dependências para o que cabe em um arquivo. Alternativa descartada: `next-themes`, uma dependência nova para o mesmo resultado.
- O `--primary` escuro é claro (`#F1F5F9` com texto `#0F172A`), espelhando o claro de hoje, em que o botão principal é quase preto. Assim, a hierarquia dos botões é a mesma nos dois temas. Alternativa descartada: botões azuis só no escuro, que fariam os temas divergirem.
- O teste de contraste lê o próprio `globals.css`, para a paleta testada ser a que o app usa. Alternativa descartada: copiar os valores num arquivo de teste, que pode divergir do CSS.

**Fontes da documentação:**

- next 16.4.3: doc local em `node_modules/next/dist/docs/`, a ser consultada na implementação para o `viewport.themeColor` com `media` e para o `<script>` no root layout com `cacheComponents`.
- tailwindcss 4: não verificada (`@custom-variant dark` e `@theme inline` já usados em `src/app/globals.css`).
- Playwright: não verificada (`colorScheme` no `test.use` e `page.emulateMedia({ colorScheme })`).

**ADR:** nenhum. O tema vale só para a interface, sem mudar dados nem padrões do servidor.

## Testes

- **Unitários** (`make test`):
  - `src/lib/theme/theme.test.ts`: CA1, com as quatro linhas da tabela de aplicação e o `applyTheme` no `document` do jsdom.
  - `src/lib/theme/contrast.test.ts`: CA2.
  - `src/app/(app)/ajustes/theme-settings.test.tsx`: CA3, com o `localStorage` e o `matchMedia` do jsdom simulados.
  - `src/components/app-nav.test.tsx`: a parte unitária do CA7, a classe do item ativo. Uma busca por `#[0-9a-fA-F]{3,8}` nas classes dos `.tsx` de `src/` (fora dos testes) confere que não restou cor fixa.
- **Ponta a ponta** (`make e2e`):
  - `e2e/theme.spec.ts`: CA4 a CA6 e a parte e2e do CA7.
  - `e2e/pwa.spec.ts`: CA8.

## Riscos e dúvidas

- **Telas que não usam as variáveis:** um componente com cor própria pode ficar ilegível no escuro. O CA7 procura as cores fixas, mas a conferência visual só aparece usando o app.
- **Aviso de hidratação:** o script muda a classe do `<html>` antes do React. O `suppressHydrationWarning` vale só para os atributos do próprio `<html>`.
- **`themeColor` e escolha fixada:** com "Escuro" fixado e o sistema claro, a barra do navegador no Android continua azul.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
