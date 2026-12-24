---
name: Folha de dados técnica (família)
colors:
  light:
    background: "#ffffff"
    foreground: "#121212"
    card: "#ffffff"
    muted: "#f4f4f1"
    muted-foreground: "#64645e"
    accent: "#e6e6e1"
    primary: "#9f1239"
    primary-foreground: "#ffffff"
    brand-soft: "#fbdde2"
    brand-mid: "#f08a9f"
    brand: "#9f1239"
    brand-foreground: "#ffffff"
    destructive: "#b3261e"
    warning: "#a54c08"
    border: "#c9c9c2"
    rule: "#121212"
    ring: "#121212"
    nav-active: "#fbdde2"
    nav-active-foreground: "#9f1239"
  dark:
    background: "#121212"
    foreground: "#f2f2ee"
    card: "#1d1d1c"
    muted: "#2b2b29"
    muted-foreground: "#b9b9b2"
    accent: "#2b2b29"
    primary: "#f08a9f"
    primary-foreground: "#121212"
    brand-soft: "#481221"
    brand-mid: "#f08a9f"
    brand: "#f08a9f"
    brand-foreground: "#121212"
    destructive: "#ff8a7a"
    warning: "#f5a524"
    border: "#3d3d3a"
    rule: "#f2f2ee"
    ring: "#f2f2ee"
    nav-active: "#481221"
    nav-active-foreground: "#f08a9f"
typography:
  sans: Archivo
  mono: JetBrains Mono
rounded: 4px
shadows: none
---

# Design system do kairo: folha de dados técnica

Fonte da verdade do visual do kairo. Os tokens do cabeçalho e as regras abaixo valem para todas as telas e devem ser seguidos pela implementação. No código, eles vivem em `src/app/globals.css`, nos tokens do shadcn ([ADR 0018](adr/0018-identidade-visual-de-folha-de-dados.md), em parte substituído pelo [ADR 0024](adr/0024-identidade-visual-da-familia.md)).

**Origem:** a linguagem de folha de dados técnica (_datasheet_) da referência [Stratum STR-1](https://impeccable.style/gallery/view/42b03de07823599c/), da galeria do Impeccable, adaptada a uma agenda de uma pessoa só na issue #91. Vale o estilo da referência, não a estrutura das telas dela. A partir daqui, este arquivo muda por PR, como qualquer documento.

**Escopo:** o kairo é de um usuário só (ver [prd.md](prd.md)). Elementos citados aqui que dependem de funcionalidades desejáveis (arrastar e soltar, atalhos de teclado) só entram quando essas funcionalidades entrarem. O que foi descartado no layout está em [mapeamento-layout-prd.md](mapeamento-layout-prd.md).

## Marca e estilo

Uma ferramenta com cara de documento técnico bem impresso: precisa, densa sem ser apertada e sem ornamento.

- **Tinta sobre papel:** texto quase preto sobre branco e neutros levemente quentes. A cor de marca aparece pouco, e por isso chama a atenção.
- **Estrutura por fios:** áreas separadas por fios de 1 px e faixas de fundo neutro, nunca por sombras ou cartões flutuando.
- **Raio de 4 px:** botões, campos e cards têm canto de 4 px, o mesmo dos outros apps da família; nada mais arredondado que isso.
- **Números como dados:** horários, datas e contadores em fonte monoespaçada, como valores numa tabela técnica.

## Cores

| Uso                                                      | Claro                 | Escuro                | Token                                     |
| -------------------------------------------------------- | --------------------- | --------------------- | ----------------------------------------- |
| Fundo do app                                             | `#ffffff`             | `#121212`             | `--background`                            |
| Superfícies (cartões, menus)                             | `#ffffff`             | `#1d1d1c`             | `--card`, `--popover`                     |
| Fundos secundários                                       | `#f4f4f1`             | `#2b2b29`             | `--muted`, `--secondary`                  |
| Faixas e hover                                           | `#e6e6e1`             | `#2b2b29`             | `--accent`                                |
| Texto principal                                          | `#121212`             | `#f2f2ee`             | `--foreground`                            |
| Texto secundário (metadados, horários, prazos distantes) | `#64645e`             | `#b9b9b2`             | `--muted-foreground`                      |
| Botão principal (fundo e texto)                          | `#9f1239` e `#ffffff` | `#f08a9f` e `#121212` | `--primary`, `--primary-foreground`       |
| Marca: texto, links e contadores                         | `#9f1239`             | `#f08a9f`             | `--brand`                                 |
| Marca: superfície leve (etiquetas, destaque)             | `#fbdde2`             | `#481221`             | `--brand-soft`                            |
| Marca: símbolo, gráficos e ilustrações                   | `#f08a9f`             | `#f08a9f`             | `--brand-mid`                             |
| Texto sobre a marca                                      | `#ffffff`             | `#121212`             | `--brand-foreground`                      |
| Erro e exclusão                                          | `#b3261e`             | `#ff8a7a`             | `--destructive`                           |
| Urgência e atraso                                        | `#a54c08`             | `#f5a524`             | `--warning`                               |
| Divisores finos e campos                                 | `#c9c9c2`             | `#3d3d3a`             | `--border`, `--input`                     |
| Fios fortes e contorno do botão secundário               | `#121212`             | `#f2f2ee`             | `--rule`                                  |
| Anel de foco                                             | `#121212`             | `#f2f2ee`             | `--ring`                                  |
| Item ativo da navegação (fundo e texto)                  | `#fbdde2` e `#9f1239` | `#481221` e `#f08a9f` | `--nav-active`, `--nav-active-foreground` |

### Papel de cada cor de estado

- **Rosa-vinho (`--brand`):** a marca. O profundo vai no botão principal e nos links no claro; o médio faz o papel de ação no escuro, com texto `#121212`; o pastel marca o item ativo da navegação e as etiquetas.
- **Vermelho de erro (`--destructive`):** valor próprio, distinto da marca, para o erro e a exclusão continuarem sinalizando perigo. Uma mensagem de erro traz sempre texto que diga o que houve, e nunca depende só da cor.
- **Âmbar (`--warning`):** reservado para urgência e atraso (vencimento no dia, atraso, conflito de horário) e para o contador de um campo perto do limite. O tom é o `#a54c08`, e não um âmbar claro, para servir como cor de texto sobre branco.
- **Conclusão:** não tem cor própria. A tarefa concluída fica tachada e esmaecida (ver Tipografia).

### Contraste

Todo texto tem contraste de pelo menos 4,5:1 sobre o fundo em que aparece, nos dois modos; o teste `src/lib/theme/contrast.test.ts` confere os pares sobre o próprio `globals.css`. O texto secundário (`--muted-foreground`) não vai sobre as faixas (`--accent`) no claro, onde dá 4,76:1, com pouca folga sobre o mínimo: sobre faixas e no hover, o texto usa `--accent-foreground`.

### Modo escuro

O modo escuro (F16, [SPEC-73](../specs/SPEC-73.md)) segue o tema do aparelho por padrão, e o usuário pode fixar o claro ou o escuro em Ajustes. A barra do navegador e do PWA usa o pastel da marca (`#fbdde2`) no claro e `#121212` no escuro. O ícone é a ampulheta da família (favicon, PWA em 192, 512 e maskable, e apple-touch-icon), e o logotipo da sidebar é `kairo-logo.svg` no claro e `kairo-logo-escuro.svg` no escuro, em `public/brand/`.

## Tipografia

- **Archivo** em todo o texto: títulos, tarefas, campos e rótulos. Títulos de página em peso 800, com tracking levemente negativo (cerca de `-0.025em`) e entrelinha justa; títulos de seção em peso 700; corpo em 400 e 500.
- **JetBrains Mono** em horários, datas e contadores (classe `font-mono`), para alinharem na agenda e na lista como valores de uma tabela.
- **Sem segunda hierarquia de documento:** a referência numera seções e tem cabeçalho e rodapé de documento; o kairo não usa esses elementos.
- **Tarefa concluída:** título regular, tachado e com opacidade de 45%.
- **Carregamento:** as duas fontes são variáveis e carregadas por `next/font/google`, auto-hospedadas; um arquivo cobre todos os pesos.
- **Por que não Inter, Plus Jakarta Sans ou Geist:** estão entre as fontes mais repetidas em interfaces geradas por IA, e o detector do Impeccable as aponta (`overused-font`).

## Layout e espaçamento

Layout responsivo para PWA, com transição contínua entre celular e computador.

- **Desktop:**
  - Sidebar de navegação com 260 px, recolhível para 68 px (só ícones).
  - Área central fluida, com largura máxima de 840 px.
  - Painel de detalhes ancorado à direita, com 380 a 440 px, para editar sem sair do contexto.
- **Mobile:**
  - Barra de navegação inferior, respeitando a área segura (`safe-area-inset-bottom`).
  - O painel de detalhes vira uma folha deslizante (bottom sheet).
- **Espaçamento:** base em múltiplos de 4 e 8 px. Itens de uma lista ficam próximos (4 a 8 px); grupos (Hoje, Amanhã, Próximos) ficam separados por 32 px e por um fio.

## Profundidade

Sem sombras. A profundidade vem de três recursos:

1. **Fios:** 1 px em `--border` para divisões internas e em `--rule` para separar áreas e contornar elementos de destaque.
2. **Faixas:** fundos `--muted` e `--accent` para barras, cabeçalhos de grupo e hover.
3. **Sobreposição:** menus, modais e painéis deslizantes usam `--popover` com contorno em `--rule` e um véu sobre o fundo (`rgba(18, 18, 18, 0.4)`), sem desfoque nem sombra.

O foco do teclado é um contorno (`outline`) de 2 px em `--ring`, afastado 2 px do elemento, e não um anel de sombra.

## Formas

Raio de 4 px em botões, campos e cards: `--radius` vale 4 px e todos os `--radius-*` derivam dele. Sem sombra, degradê nem vidro fosco. O teste `e2e/design.spec.ts` confere que nenhum elemento das páginas principais tem `border-radius` diferente de 4 px nem `box-shadow`.

## Componentes

### Checkbox

- **Repouso:** quadrado com contorno de 1 px em `--input`, fundo transparente.
- **Marcado:** preenchimento em `--primary`, com o ícone em `--primary-foreground`.
- **Efeito na tarefa:** o título fica tachado e esmaecido.

### Botões

- **Primário:** fundo `--primary`, texto `--primary-foreground`, sem contorno visível.
- **Secundário (`outline`):** fundo `--background`, contorno de 1 px em `--rule`, texto `--foreground`. Hover com fundo `--muted`.
- **Fantasma:** fundo transparente; hover com fundo `--muted`. Para ações em linha.
- **Exclusão:** texto `--destructive` sobre um fundo levemente tingido da mesma cor.

### Chips e filtros

Retangulares, com contorno de 1 px em `--border` e texto pequeno em peso 500.

- **Neutro** (ex.: nome da lista): fundo `--muted`, texto `--foreground`.
- **Data urgente** (hoje ou atrasada): texto `--warning`, contorno da mesma cor.
- **Selecionado:** fundo `--nav-active`, texto `--nav-active-foreground`.
- **Contador** (pendentes de uma lista no filtro de `/tarefas`, #147): o número depois do nome, em `font-mono`, `text-xs` e algarismos tabulares, na cor do próprio chip (neutro ou selecionado). Sem número com zero e "99+" acima de 99, como o contador do menu.

### Campos de texto

- Fundo transparente, contorno de 1 px em `--input`, sem sombra interna.
- **Foco:** contorno em `--ring` e o `outline` de foco.
- **Erro:** contorno em `--destructive` e a mensagem em texto `--destructive` abaixo do campo.
- **Contador da descrição da tarefa (#164):** abaixo do campo, "usados / limite" em `font-mono`, `text-xs` e algarismos tabulares, em `--muted-foreground`. A partir de 90% do limite, passa a `--warning`, e um texto `sr-only` numa região `role="status"` avisa o leitor de tela, uma vez só e não a cada tecla.
- **Captura rápida (F13):** sem contorno lateral nem superior em repouso, com fio inferior discreto em `--border`, ganhando contorno completo ao receber foco ou erro.
- **Confirmação da captura (F14):** o bloco que mostra a frase interpretada tem fundo `--card` e fio de 1 px em `--rule`, por ser um elemento de destaque. O tipo vem em peso 500, e a data e a hora em `font-mono`.

### Cartões de tarefa e itens da agenda

- Fundo `--card`, contorno de 1 px em `--border`.
- Disposição em linha: checkbox, título, chips (data, lista, prioridade); o horário vem antes do título, em `font-mono`.
- No hover, revela as ações rápidas de editar e excluir em botões de ícone (`variant="ghost"`, `size="icon-sm"`, ícones `Pencil` e `Trash2` com `aria-label` e `title`; confirmações de exclusão e escolha de alcance continuam em texto). O mesmo padrão vale para renomear e excluir linhas no painel de gerenciamento de listas. Com mouse, as ações dos cartões aparecem no hover e no foco do teclado dentro do item; em telas de toque, ficam sempre visíveis.
- **Data de vencimento:** chip com a data e a hora em `font-mono`. Hoje e atrasada usam o chip de data urgente, com o texto "Hoje" ou "Atrasada", para não depender só da cor.
- **Agenda (dia, semana e atrasadas):** no computador (`768 px` ou mais), o horário fica numa coluna fixa de 12 caracteres, em `font-mono` com `tabular-nums`, seguida da coluna da caixa (vazia nos eventos) e do conteúdo, para todos os títulos começarem na mesma posição. No celular, o horário aparece acima do título para não espremer o texto. Na seção **Atrasadas**, a coluna de horário não é renderizada porque a data já vai no chip "Atrasada". Os cartões de evento seguem o mesmo layout horizontal e reveal de ações no hover/foco/toque dos cartões de tarefa.
- **Dia de hoje:** na semana, fio de 1 px em `--rule` à esquerda da seção; no mês, contorno de 1 px em `--rule` por dentro da célula e o número em peso 700, sem fundo tingido. A grade do mês tem fios só à direita e embaixo de cada célula, sem fio duplo.

### Painel de detalhes

Componente `Sheet` (`src/components/ui/sheet.tsx`), sobre o `Drawer` do Base UI.

- **Computador (768 px ou mais):** ancorado à direita, com 380 a 440 px e altura total, e contorno de 1 px em `--rule` à esquerda.
- **Celular:** folha presa à base, com a largura toda, até 90% da altura, contorno em `--rule` em cima e respeitando `safe-area-inset-bottom`. Arrastar para baixo fecha.
- Fundo `--popover` e véu `rgba(18, 18, 18, 0.4)`, sem sombra, sem desfoque e sem cantos.
- Título do painel em peso 700, separado do formulário por fio inferior em `--border`, com botão explícito `Fechar` (`×`) à direita. Ele é o nome acessível do `dialog` ("Editar tarefa", "Nova tarefa", "Editar evento", "Novo evento").
- Esc, o clique no véu, "Fechar" (`×`) e "Cancelar" fecham sem salvar, e o foco volta ao botão que abriu o painel.

### Navegação

Componente `AppNav` (`src/components/app-nav.tsx`): a barra inferior no celular e a barra lateral de 260 px a partir de 768 px.

- Fundo `--background` e fio de 1 px em `--rule` separando a navegação da área central: em cima, no celular, e à direita, no computador.
- **Marca na barra lateral (computador):** o logotipo SVG do kairo (um por tema) fica no topo da sidebar (sem usar `<h1>`), liberando o `<h1>` da página para o título da visão atual em todas as telas.
- **Item ativo:** fundo `--nav-active` e texto `--nav-active-foreground`, como o filtro selecionado.
- **Celular:** barra inferior em 7 colunas (`Hoje`, `Semana`, `Mês`, `Tarefas`, `Eventos`, `Buscar`, `Ajustes`), ícone em cima e rótulo embaixo, com alvos de pelo menos 44 × 44 px, respeitando `safe-area-inset-bottom`. O botão `Sair` fica na seção `Conta` em `/ajustes` (e continua também na base da barra lateral no computador).
- **Contador da caixa de entrada:** o item `Tarefas` mostra quantas tarefas abertas estão na caixa de entrada (sem lista e sem data), em `font-mono` com `tabular-nums`. No celular, o número é um selo de fundo `--brand` e texto `--brand-foreground` no canto superior direito do ícone, fora do fluxo, para não mudar a altura do item; no computador, fica no fim da linha, alinhado à direita, na cor do texto do item (inclusive no item ativo, em `--nav-active-foreground`). De 1 a 99 aparece o número exato e, a partir de 100, `99+`. Com zero, não aparece número. O número visível é `aria-hidden`, e o nome acessível do link vem de um texto `sr-only`: "Tarefas, N na caixa de entrada", sempre com o número exato. Ele se atualiza depois das ações feitas no app e, para mudanças de outro aparelho ou da API, na próxima carga da tela (issue #140).
- **Seletor de visão da agenda:** em `/`, `/semana` e `/mes`, os links `Dia | Semana | Mês` ficam separados da navegação temporal na barra de controles, com a visão ativa marcada em `--nav-active`.
- **Recolher a barra lateral para 68 px** (ver "Layout e espaçamento") ainda não existe: fica para uma issue própria.

### Atalhos de teclado

Para quando a funcionalidade de atalhos entrar: molduras pequenas com fundo `--muted`, contorno de 1 px em `--border` e texto em `font-mono`.

## Histórico

- 2026-10-30: primeira versão, o design system Kinetic Clarity exportado do projeto "Minimalist Task Calendar PWA" no Stitch, com azul primário `#2563EB`, cantos de 8 a 24 px, sombras suaves e IBM Plex Sans ([fabrica#45](https://github.com/ftenorio99/fabrica/issues/45)).
- 2026-11-10: troca pela identidade de folha de dados técnica (issue #91, [SPEC-91](../specs/SPEC-91.md), [ADR 0018](adr/0018-identidade-visual-de-folha-de-dados.md)).
- 2026-11-10: painel de detalhes, chip de vencimento e ações do item no hover (issue #92, [SPEC-92](../specs/SPEC-92.md)).
- 2026-11-10: coluna de horário da agenda, destaque de hoje e grade do mês (issue #93, [SPEC-93](../specs/SPEC-93.md)).
- 2026-11-10: captura rápida sem contorno em repouso, bloco de confirmação e títulos da busca (issue #94).
- 2026-11-10: navegação com fio em `--rule`, login com os campos base e títulos e fios dos Ajustes (issue #95, [SPEC-95](../specs/SPEC-95.md)).
- 2026-11-21: barra inferior mobile com 6 itens, marca `kairo` na sidebar, `<h1>` unificado na agenda e seletor `Dia | Semana | Mês` (issue #112, [SPEC-112](../specs/SPEC-112.md)).
- 2026-11-21: padronização dos cartões de evento com reveal no hover/foco, agenda responsiva sem coluna vazia em Atrasadas e gerenciamento de listas discreto no `Sheet` (issue #113, [SPEC-113](../specs/SPEC-113.md)).
- 2026-11-21: padding responsivo das telas no desktop, fio inferior na captura rápida, cabeçalho com botão fechar no `Sheet` e densidade de Semana/Mês (issue #114, [SPEC-114](../specs/SPEC-114.md)).
- 2026-11-22: botões de ação rápida (`Editar`/`Renomear` e `Excluir`) nos cartões e no gerenciador de listas trocados para ícones `Pencil` e `Trash2` em `size="icon-sm"` com `aria-label` e `title` (issue #118).
- 2026-12-10: contador da caixa de entrada ao lado de `Tarefas` na navegação (issue #140).
- 2026-12-11: contador de caracteres na descrição da tarefa, em âmbar perto do limite (issue #164).
- 2026-12-17: identidade visual da família: marca rosa-vinho, raio de 4 px, ampulheta e logotipo novo ([ADR 0024](adr/0024-identidade-visual-da-familia.md), issue #215).
