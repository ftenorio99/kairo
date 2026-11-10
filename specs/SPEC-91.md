# SPEC-91: Fundação do redesenho com a identidade de folha de dados técnica

**Issue:** #91 · **PRD:** transversal (telas de F2 a F15) e F16 · **Classe:** implementacao-simples · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

O visual do kairo segue o Kinetic Clarity (`docs/design.md`), exportado do Stitch, e o código ainda diverge do documento: o `src/app/layout.tsx` carrega a Geist do scaffold, e não a IBM Plex Sans. A issue #91 troca a identidade pela linguagem de folha de dados técnica da referência [Stratum STR-1](https://impeccable.style/gallery/view/42b03de07823599c/). Na triagem, a issue foi dividida: esta é a **fundação** (documento, tokens, fontes e componentes base), e a estrutura das telas fica para as issues #92 a #95, que dependem desta.

## Objetivo

O kairo inteiro passa a usar a nova identidade (tinta quase preta, neutros quentes, vermelho de marca, cantos retos, fios sem sombra, Archivo e JetBrains Mono), nos modos claro e escuro, com o `docs/design.md` reescrito como fonte da verdade, sem mudar nenhum fluxo.

## Comportamento esperado

- Todas as telas mudam de aparência ao mesmo tempo, porque herdam os tokens e os componentes base. A disposição dos elementos e os fluxos não mudam.
- O texto e os títulos aparecem em Archivo. Horários, datas e contadores, que hoje usam algarismos tabulares, aparecem em JetBrains Mono.
- Nenhum elemento tem canto arredondado nem sombra. A separação entre áreas é feita por fios de 1 px e por fundos neutros.
- O vermelho `#c8102e` é a cor de marca e também a de erro e exclusão. O âmbar fica reservado para urgência e atraso: o token passa a existir, mas nenhuma tela o usa ainda.
- O modo escuro continua seguindo o sistema por padrão e respeitando a escolha fixada em Ajustes (SPEC-73), agora com a paleta escura nova.
- A cor do tema do navegador e do manifesto do PWA passa a ser o vermelho de marca no claro.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Verificação                                                                                                                                                                      |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CA1  | O `docs/design.md` descreve a nova identidade: marca e estilo, as paletas clara e escura com os valores da tabela de tokens desta spec, tipografia (Archivo e JetBrains Mono, com o uso de cada uma), formas (cantos retos sem exceção), profundidade (fios, sem sombra) e o papel de cada cor de estado. Não sobra referência ao Kinetic Clarity, à IBM Plex Sans nem ao azul `#2563EB` como cor vigente; a origem antiga pode aparecer só no histórico do arquivo. | manual — leitura na revisão; `grep -n -E 'Kinetic\|Plex\|2563EB' docs/design.md` só acha linhas do histórico                                                                     |
| CA2  | Os blocos `:root` e `.dark` de `src/app/globals.css` têm os valores da tabela de tokens desta spec, em hexadecimal, incluindo os tokens novos `--brand`, `--brand-foreground`, `--warning` e `--rule`.                                                                                                                                                                                                                                                               | unitário — `src/lib/theme/tokens.test.ts` lê o `globals.css` e compara com a tabela                                                                                              |
| CA3  | No claro e no escuro, cada par de texto sobre fundo da lista de pares desta spec tem contraste de pelo menos 4,5:1.                                                                                                                                                                                                                                                                                                                                                  | unitário — `src/lib/theme/contrast.test.ts`, estendido ao claro                                                                                                                  |
| CA4  | Em cada página (`/`, `/tarefas`, `/semana`, `/mes`, `/eventos`, `/busca`, `/ajustes` e `/login`), nos modos claro e escuro, nenhum elemento visível tem `border-radius` calculado diferente de `0px`.                                                                                                                                                                                                                                                                | e2e — `e2e/design.spec.ts` percorre os elementos com `getComputedStyle`                                                                                                          |
| CA5  | Nas mesmas páginas e modos, nenhum elemento visível tem `box-shadow` calculado diferente de `none`.                                                                                                                                                                                                                                                                                                                                                                  | e2e — `e2e/design.spec.ts`                                                                                                                                                       |
| CA6  | O `body` usa a Archivo (a primeira família calculada é a gerada pelo `next/font` para a Archivo), e a Geist não é mais importada em `src/`.                                                                                                                                                                                                                                                                                                                          | e2e — `e2e/design.spec.ts` confere o `font-family` calculado; unitário — `src/lib/theme/tokens.test.ts` confere que nenhum arquivo de `src/` importa `Geist`                     |
| CA7  | Os horários e as datas da agenda (visão do dia, da semana e do mês) e da lista de eventos usam a JetBrains Mono, e nenhum elemento de `src/` usa mais `tabular-nums` sem `font-mono`.                                                                                                                                                                                                                                                                                | e2e — `e2e/design.spec.ts` confere a família calculada de um horário na visão do dia e de um dia na visão do mês; unitário — busca por `tabular-nums` sem `font-mono` nos `.tsx` |
| CA8  | Uma mensagem de erro de formulário (ex.: login com senha errada) aparece com a cor `--destructive` do tema em uso: `#c8102e` no claro e `#ff6b7f` no escuro.                                                                                                                                                                                                                                                                                                         | e2e — `e2e/design.spec.ts`, no login                                                                                                                                             |
| CA9  | O `theme-color` claro do `layout.tsx` e o `theme_color` do `public/manifest.webmanifest` são `#c8102e`; o `theme-color` escuro e o `background_color` do manifesto são `#121212` e `#ffffff`.                                                                                                                                                                                                                                                                        | unitário — `src/app/pwa.test.ts` atualizado                                                                                                                                      |
| CA10 | O modo escuro segue o sistema por padrão e respeita a escolha de Ajustes, com o fundo escuro novo (`#121212`).                                                                                                                                                                                                                                                                                                                                                       | e2e — `e2e/theme.spec.ts`, com a cor de fundo atualizada                                                                                                                         |
| CA11 | Nenhum fluxo muda: `make test`, `make lint` e `make e2e` passam, e os testes existentes só mudam onde conferem cor, fonte ou raio.                                                                                                                                                                                                                                                                                                                                   | `make test`, `make lint`, `make e2e`; o PR lista cada teste alterado e o motivo                                                                                                  |
| CA12 | O `impeccable detect` sobre as páginas renderizadas não aponta `overused-font` nem paleta típica de IA. Os demais achados, se houver, ficam listados no PR com a decisão para cada um.                                                                                                                                                                                                                                                                               | manual — `DO_NOT_TRACK=1 npx impeccable@4.8.0 detect` sobre o HTML salvo das páginas logadas, como no piloto da fabrica#45                                                       |

## Fora de escopo

- Mudar a estrutura, a disposição ou os fluxos das telas: são as issues #92 (tarefas), #93 (agenda), #94 (captura, busca e caixa de entrada) e #95 (login, ajustes e navegação).
- Marcar atrasos ou urgência nas telas com o âmbar: o token passa a existir, mas o uso entra quando alguma issue pedir.
- Elementos de folha de dados além da fonte mono: numeração de seções, cabeçalho de documento e rodapé ficaram de fora na triagem.
- Pôr o `impeccable detect` no CI ou na revisão automática, que é da fabrica#45.

## Desenho técnico

**Arquivos e módulos:**

- `docs/design.md`: reescrito (CA1). O histórico registra a troca e a origem antiga.
- `src/app/globals.css`: tokens novos nos blocos `:root` e `.dark`; `--radius: 0` e todos os `--radius-*` do `@theme inline` em `0`; `--font-sans` e `--font-mono` ligados às variáveis do `next/font`; `--color-brand`, `--color-brand-foreground`, `--color-warning` e `--color-rule` expostos ao Tailwind.
- `src/app/layout.tsx`: troca a `Geist` por `Archivo` e `JetBrains_Mono` de `next/font/google`, com `variable: "--font-sans"` e `variable: "--font-mono"`; atualiza o `themeColor`.
- `public/manifest.webmanifest`: `theme_color` e `background_color`.
- `src/components/ui/button.tsx`, `input.tsx`, `textarea.tsx`, `checkbox.tsx`: tiram `rounded*` e qualquer `shadow*`; o botão primário fica preto sólido com texto branco, e o secundário (`outline`) com contorno de 1 px em `--rule`.
- Componentes com `rounded*` fixo (`app-nav.tsx`, `quick-capture.tsx`, `reminders-field.tsx`, `login-form.tsx`, `task-item.tsx`, `task-list.tsx`, `list-manager.tsx`, `list-filter.tsx`, `event-item.tsx`, `api-token-settings.tsx`, `agenda-item.tsx`, `event-agenda-item.tsx`, `month-view.tsx`): só tiram a classe de raio. Com os tokens em zero o efeito já é nulo, mas a classe sai para o código não contradizer o design.
- Arquivos com `tabular-nums` (`agenda-item.tsx`, `agenda-list.tsx`, `event-agenda-item.tsx`, `month-view.tsx`, `event-item.tsx`): ganham `font-mono` (CA7).
- Testes: `src/lib/theme/tokens.test.ts` (novo), `src/lib/theme/contrast.test.ts`, `src/app/pwa.test.ts`, `e2e/design.spec.ts` (novo), `e2e/theme.spec.ts`.

**Dados:** nenhum.

**Interfaces:** nenhuma rota ou função pública muda. Os componentes de `src/components/ui` mantêm as mesmas props e variantes.

**Tokens:**

| Token                                        | Claro     | Escuro    | Uso                                           |
| -------------------------------------------- | --------- | --------- | --------------------------------------------- |
| `--background`                               | `#ffffff` | `#121212` | fundo do app                                  |
| `--foreground`                               | `#121212` | `#f2f2ee` | texto principal                               |
| `--card` / `--popover`                       | `#ffffff` | `#1d1d1c` | superfícies                                   |
| `--card-foreground` / `--popover-foreground` | `#121212` | `#f2f2ee` | texto nas superfícies                         |
| `--muted` / `--secondary`                    | `#f4f4f1` | `#2b2b29` | fundos secundários                            |
| `--muted-foreground`                         | `#6a6a64` | `#b9b9b2` | metadados e texto secundário                  |
| `--secondary-foreground`                     | `#121212` | `#f2f2ee` | texto em fundo secundário                     |
| `--accent`                                   | `#e6e6e1` | `#2b2b29` | faixas, hover                                 |
| `--accent-foreground`                        | `#121212` | `#f2f2ee` | texto em faixa e hover                        |
| `--primary`                                  | `#121212` | `#f2f2ee` | botão principal                               |
| `--primary-foreground`                       | `#ffffff` | `#121212` | texto do botão principal                      |
| `--brand`                                    | `#c8102e` | `#c8102e` | marca e destaque                              |
| `--brand-foreground`                         | `#ffffff` | `#ffffff` | texto sobre a marca                           |
| `--destructive`                              | `#c8102e` | `#ff6b7f` | erro e exclusão                               |
| `--warning`                                  | `#b45309` | `#f5a524` | urgência e atraso (sem uso nas telas por ora) |
| `--border` / `--input`                       | `#c9c9c2` | `#3d3d3a` | divisores finos e campos                      |
| `--rule`                                     | `#121212` | `#f2f2ee` | fios fortes e contorno do botão secundário    |
| `--ring`                                     | `#121212` | `#f2f2ee` | anel de foco                                  |
| `--nav-active`                               | `#fbe9ec` | `#3d0a14` | fundo do item ativo da navegação              |
| `--nav-active-foreground`                    | `#a50d25` | `#ffb3bf` | texto do item ativo da navegação              |

Os tokens `--sidebar-*` seguem os equivalentes acima (`--sidebar` = `--background`, `--sidebar-primary` = `--primary` etc.), e os `--chart-*` ficam como estão, porque não há gráfico no app.

**Pares de contraste (CA3)**, todos com pelo menos 4,5:1, calculados para esta paleta:

- claro: `foreground`/`background` 18,7; `muted-foreground`/`background` 5,4; `muted-foreground`/`muted` 4,9; `primary-foreground`/`primary` 18,7; `destructive`/`background` 5,9; `brand-foreground`/`brand` 5,9; `warning`/`background` 5,0; `nav-active-foreground`/`nav-active` 6,7;
- escuro: `foreground`/`background` 16,7; `muted-foreground`/`background` 9,5; `muted-foreground`/`card` 8,6; `card-foreground`/`card` 15,0; `primary-foreground`/`primary` 16,7; `destructive`/`background` 6,8; `brand-foreground`/`brand` 5,9; `warning`/`background` 9,2; `nav-active-foreground`/`nav-active` 10,0.
- O `muted-foreground` sobre o `accent` claro dá 4,35:1, então o hover e as faixas usam o `accent-foreground`, e não o `muted-foreground`. O `docs/design.md` registra essa regra.

**Decisões:**

- **Modo escuro derivado da nova identidade,** com texto em pelo menos 4,5:1, seguindo o sistema e a escolha de Ajustes (recomendação da triagem). Fonte: F16 obrigatório no PRD e a regra de contraste do `docs/design.md`. Alternativa descartada: tema só claro.
- **O `docs/design.md` reescrito é a fonte da verdade,** e as issues #92 a #95 o seguem (recomendação da triagem). Alternativa descartada: um `DESIGN.md` do Impeccable em paralelo, como decidido na fabrica#45.
- **Paleta da referência, com o vermelho `#c8102e` como marca e erro e o âmbar como urgência e atraso** (resposta 2 da triagem). O âmbar é o `#b45309` no claro, e não o `#F59E0B` do design antigo, porque o `#F59E0B` dá 2,1:1 sobre branco e não serviria como texto. Alternativa descartada: manter o `#F59E0B` e usá-lo só como fundo.
- **Cantos retos sem exceção e nenhuma sombra** (resposta 3 da triagem). Fica garantido por `--radius: 0` e todos os `--radius-*` em zero, mais a remoção das classes `rounded*` e `shadow*`. Alternativa descartada: só zerar os tokens e deixar as classes, o que deixaria o código contradizendo o design e quebraria com `rounded-full`, que não passa pelos tokens.
- **Archivo no texto e JetBrains Mono em horários, datas e contadores,** carregadas por `next/font/google` como fontes variáveis, que são auto-hospedadas e não fazem requisição ao Google no navegador (resposta 4 da triagem e regra de carregamento do `docs/design.md`). Como são variáveis, não há lista de pesos: um arquivo cobre todos. Alternativa descartada: `next/font/local` com arquivos versionados, que só acrescenta manutenção.
- **A mono substitui os algarismos tabulares** nos lugares que hoje usam `tabular-nums`. A JetBrains Mono já tem largura fixa, e a classe `tabular-nums` pode ficar ou sair, desde que `font-mono` esteja presente. Alternativa descartada: Archivo com `tabular-nums` e mono só nos códigos, que contraria a resposta 4.
- **Vermelho de marca no `theme-color` claro e no manifesto,** para a barra do navegador e do PWA ter a cor da marca, como o cabeçalho da referência. Alternativa descartada: `#121212`, mais neutro, mas sem identidade.
- **Os tokens do shadcn são mantidos e só ganham valores novos,** mais quatro tokens próprios. Os componentes de `src/components/ui` continuam lendo `--primary`, `--destructive` etc. Alternativa descartada: um conjunto de tokens novo com os nomes da referência (`--ink`, `--paper`), que obrigaria a reescrever todos os componentes nesta issue.

**Fontes da documentação:**

- next 16.4.3: `node_modules/next/dist/docs/01-app/01-getting-started/13-fonts.md` (Google Fonts auto-hospedadas, fontes variáveis sem `weight`, opção `variable`).
- tailwindcss 4.3.3: não verificada. Assume-se que `rounded-*` lê os `--radius-*` do `@theme`, como o próprio `globals.css` já faz, e que `rounded-full` não passa por eles.
- shadcn ^4.23.0: não verificada. Só os valores dos tokens mudam.

**ADR:** [docs/adr/0018-identidade-visual-de-folha-de-dados.md](../docs/adr/0018-identidade-visual-de-folha-de-dados.md)

## Testes

- **`src/lib/theme/tokens.test.ts` (novo):** lê os blocos `:root` e `.dark` do `globals.css` e compara cada token da tabela (CA2). Também confere que nenhum `.ts`/`.tsx` de `src/` importa `Geist` (CA6) e que todo `tabular-nums` nos `.tsx` vem com `font-mono` (CA7).
- **`src/lib/theme/contrast.test.ts`:** acrescenta os pares claros e atualiza os escuros conforme a lista acima (CA3).
- **`src/app/pwa.test.ts`:** novos `theme_color` e `background_color` (CA9).
- **`e2e/design.spec.ts` (novo):** com o usuário de teste logado, percorre as oito páginas nos dois esquemas de cor. Em cada uma, avalia todos os elementos visíveis e falha listando o seletor de quem tiver `border-radius` ou `box-shadow` (CA4, CA5). Também confere a família da fonte do `body` (CA6), a de um horário na visão do dia e de um dia na visão do mês (CA7), e a cor do erro no login com senha errada, nos dois esquemas (CA8).
- **`e2e/theme.spec.ts`:** a cor de fundo escura passa a ser `rgb(18, 18, 18)` (CA10).
- `make test`, `make lint` e `make e2e` verdes (CA11). O CA12 é verificação manual, registrada no PR.

## Passos de produção

nenhum

## Riscos e dúvidas

- **Fontes no build:** o `next/font/google` baixa as fontes no build. Se o build no sandbox ou no CI não alcançar o Google Fonts, o build falha. O `Geist` atual já passa por esse caminho, então o risco é o mesmo de hoje.
- **Componentes do shadcn com sombra embutida:** se algum componente de `shadcn/tailwind.css` aplicar sombra ou raio fora das classes do `.tsx`, o CA4 ou o CA5 aponta, e a correção é sobrescrever o token ou a classe no `globals.css`.
- **Telas com aparência estranha:** sem mudar a estrutura, algumas telas podem ficar com cara de transição até as issues #92 a #95. É o efeito esperado da divisão.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: aprovada.
