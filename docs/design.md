---
name: Kinetic Clarity
colors:
  surface: "#faf8ff"
  surface-dim: "#d2d9f4"
  surface-bright: "#faf8ff"
  surface-container-lowest: "#ffffff"
  surface-container-low: "#f2f3ff"
  surface-container: "#eaedff"
  surface-container-high: "#e2e7ff"
  surface-container-highest: "#dae2fd"
  on-surface: "#131b2e"
  on-surface-variant: "#434655"
  inverse-surface: "#283044"
  inverse-on-surface: "#eef0ff"
  outline: "#737686"
  outline-variant: "#c3c6d7"
  surface-tint: "#0053db"
  primary: "#004ac6"
  on-primary: "#ffffff"
  primary-container: "#2563eb"
  on-primary-container: "#eeefff"
  inverse-primary: "#b4c5ff"
  secondary: "#006c49"
  on-secondary: "#ffffff"
  secondary-container: "#6cf8bb"
  on-secondary-container: "#00714d"
  tertiary: "#784b00"
  on-tertiary: "#ffffff"
  tertiary-container: "#996100"
  on-tertiary-container: "#ffeedd"
  error: "#ba1a1a"
  on-error: "#ffffff"
  error-container: "#ffdad6"
  on-error-container: "#93000a"
  primary-fixed: "#dbe1ff"
  primary-fixed-dim: "#b4c5ff"
  on-primary-fixed: "#00174b"
  on-primary-fixed-variant: "#003ea8"
  secondary-fixed: "#6ffbbe"
  secondary-fixed-dim: "#4edea3"
  on-secondary-fixed: "#002113"
  on-secondary-fixed-variant: "#005236"
  tertiary-fixed: "#ffddb8"
  tertiary-fixed-dim: "#ffb95f"
  on-tertiary-fixed: "#2a1700"
  on-tertiary-fixed-variant: "#653e00"
  background: "#faf8ff"
  on-background: "#131b2e"
  surface-variant: "#dae2fd"
typography:
  headline-xl:
    fontFamily: IBM Plex Sans
    fontSize: 2.25rem
    fontWeight: "700"
    lineHeight: 2.75rem
    letterSpacing: -0.025em
  headline-lg:
    fontFamily: IBM Plex Sans
    fontSize: 1.75rem
    fontWeight: "600"
    lineHeight: 2.25rem
    letterSpacing: -0.02em
  headline-lg-mobile:
    fontFamily: IBM Plex Sans
    fontSize: 1.375rem
    fontWeight: "600"
    lineHeight: 1.875rem
    letterSpacing: -0.015em
  title-md:
    fontFamily: IBM Plex Sans
    fontSize: 1.125rem
    fontWeight: "600"
    lineHeight: 1.625rem
    letterSpacing: -0.015em
  body-lg:
    fontFamily: IBM Plex Sans
    fontSize: 1rem
    fontWeight: "400"
    lineHeight: 1.5rem
    letterSpacing: -0.011em
  body-md:
    fontFamily: IBM Plex Sans
    fontSize: 0.875rem
    fontWeight: "400"
    lineHeight: 1.375rem
    letterSpacing: -0.006em
  body-sm:
    fontFamily: IBM Plex Sans
    fontSize: 0.75rem
    fontWeight: "400"
    lineHeight: 1.125rem
    letterSpacing: 0em
  label-md:
    fontFamily: IBM Plex Sans
    fontSize: 0.875rem
    fontWeight: "500"
    lineHeight: 1.25rem
    letterSpacing: -0.006em
  label-sm:
    fontFamily: IBM Plex Sans
    fontSize: 0.6875rem
    fontWeight: "600"
    lineHeight: 0.875rem
    letterSpacing: 0.04em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  gutter: 1rem
  gutter-desktop: 1.5rem
  margin: 1rem
  margin-desktop: 2rem
  space-xs: 0.25rem
  space-sm: 0.5rem
  space-md: 0.75rem
  space-lg: 1.25rem
  space-xl: 2rem
---

# Design system do kairo: Kinetic Clarity

Fonte da verdade do visual do kairo. Os tokens do cabeçalho (cores, tipografia, arredondamento e espaçamento) e as regras abaixo valem para todas as telas e devem ser seguidos pela implementação.

**Origem:** exportado em 2026-10-30 do projeto "Minimalist Task Calendar PWA" no Stitch, que deixou de ser usado. Os tokens são os originais; o texto foi traduzido e ajustado ao uso de uma pessoa só (sem avatar, público-alvo corporativo ou alça de arraste no cartão de tarefa). A partir daqui este arquivo é mantido no repositório e muda por PR, como qualquer documento.

**Escopo:** o kairo é de um usuário só (ver [prd.md](prd.md)). Elementos citados aqui que dependem de funcionalidades desejáveis (arrastar e soltar, atalhos de teclado) só entram quando essas funcionalidades entrarem. O que foi descartado no layout está em [mapeamento-layout-prd.md](mapeamento-layout-prd.md).

## Marca e estilo

Uma linguagem de produtividade contemporânea, que junta o rigor utilitário do Linear à familiaridade do Google Tasks, com atrito cognitivo mínimo, organização precisa do dia e desempenho rápido como PWA.

- **Minimalismo estruturado:** espaços em branco generosos, hierarquia tipográfica firme e quase nenhum ornamento.
- **Foco:** a cor é reservada para estado, foco e progresso das tarefas.
- **Resposta tátil:** microinterações nítidas, checkboxes com retorno suave e transições de painéis no estilo de sistemas operacionais modernos.

## Cores

- **Primária (`#2563EB`):** ações principais, navegação ativa, foco e botões de criação. Hover em `#1D4ED8`; fundo ativo suave em `#EFF6FF`.
- **Secundária (`#10B981`):** só para conclusão: checkbox marcado, status concluído e progresso.
- **Terciária (`#F59E0B`):** urgência: vencimento no dia, atrasos, conflitos de horário e prioridade alta.
- **Neutros e superfícies:**
  - Fundo do app: `#F8F9FA`.
  - Superfícies elevadas e cartões: `#FFFFFF`.
  - Contornos e divisores: `#E5E7EB`; divisões internas em `#F1F5F9`.
  - Texto principal: `#0F172A`.
  - Texto secundário (metadados, horários, prazos distantes): `#64748B`.

### Modo escuro

O modo escuro (F16, [SPEC-73](../specs/SPEC-73.md)) deriva desta paleta, com texto em contraste de pelo menos 4,5:1. Ele segue o tema do aparelho por padrão, e o usuário pode fixar o claro ou o escuro em Ajustes.

| Uso                                     | Escuro                |
| --------------------------------------- | --------------------- |
| Fundo do app                            | `#0F172A`             |
| Superfícies, cartões e fundos suaves    | `#1E293B`             |
| Contornos e divisores                   | `#334155`             |
| Texto principal                         | `#F1F5F9`             |
| Texto secundário                        | `#94A3B8`             |
| Botão principal (fundo e texto)         | `#F1F5F9` e `#0F172A` |
| Erros e exclusão                        | `#F87171`             |
| Anel de foco                            | `#60A5FA`             |
| Item ativo da navegação (fundo e texto) | `#172554` e `#93C5FD` |

No claro, o item ativo da navegação usa `#EFF6FF` e `#2563EB`, como acima.

## Tipografia

**IBM Plex Sans** em tudo: títulos, tarefas, campos e metadados. A hierarquia vem do tamanho e do peso, não de uma segunda família.

- **Por que não Plus Jakarta Sans + Inter (escolha original do Stitch):** as duas estão entre as fontes mais repetidas em interfaces geradas por IA, e o detector do Impeccable as aponta (`overused-font`), assim como a Geist do scaffold. Decisão do usuário em 2026-10-30, depois do piloto registrado na [fabrica#45](https://github.com/ftenorio99/fabrica/issues/45).
- **Números:** horários, datas e contadores usam algarismos tabulares (`font-variant-numeric: tabular-nums`), para alinharem na agenda e na lista.
- **Carregamento:** só os pesos usados (400, 500, 600 e 700), via `next/font`.

- **Títulos e painéis:** `headline-xl` no calendário expandido; `headline-lg-mobile` no celular.
- **Itens de lista:** título da tarefa em `body-md` peso 500 quando aberta; quando concluída, `body-md` regular, tachado e com opacidade de 45%.
- **Metadados e chips:** `label-sm` em caixa alta com tracking de `0.04em`.

## Layout e espaçamento

Layout responsivo para PWA, com transição contínua entre celular e computador.

- **Desktop:**
  - Sidebar de navegação com 260 px, recolhível para 68 px (só ícones).
  - Área central fluida, com largura máxima de 840 px.
  - Painel de detalhes ancorado à direita, com 380 a 440 px, para editar sem sair do contexto.
- **Mobile:**
  - Barra de navegação inferior flutuante, respeitando a área segura (`safe-area-inset-bottom`).
  - O painel de detalhes vira uma folha deslizante (bottom sheet).
- **Espaçamento:**
  - Base em múltiplos de 4 e 8 px.
  - Entre itens de uma lista: `space-xs` a `space-sm`.
  - Entre grupos (Hoje, Amanhã, Próximos): `space-xl`.

## Elevação e profundidade

Profundidade por bordas de baixo contraste e sombras quase imperceptíveis, sem sombras pesadas.

1. **Nível 0 (fundo):** `#F8F9FA`, sem sombra.
2. **Nível 1 (cartões e grupos):** `#FFFFFF`, borda de 1 px em `#E5E7EB`, sombra `0 1px 2px 0 rgba(15, 23, 42, 0.04)`.
3. **Nível 2 (hover e itens arrastados):** sombra `0 8px 16px -4px rgba(15, 23, 42, 0.08), 0 2px 4px -2px rgba(15, 23, 42, 0.04)` e borda em `#CBD5E1`.
4. **Nível 3 (modais, menus e painéis deslizantes):** `#FFFFFF` com sombra `0 20px 25px -5px rgba(15, 23, 42, 0.1), 0 8px 10px -6px rgba(15, 23, 42, 0.04)` e fundo com desfoque (`backdrop-filter: blur(8px); background: rgba(15, 23, 42, 0.25)`).

## Formas

- **`rounded-md` (8 px):** campos, botões secundários e atalhos de teclado.
- **`rounded-lg` (16 px):** cartões de tarefa, itens da agenda, menus e modais.
- **`rounded-xl` (24 px):** cartões de visão geral, grupos semanais e painéis no celular.
- **`rounded-full`:** chips de status, chips de data e botão flutuante de criação.

## Componentes

### Checkbox

- **Repouso:** círculo ou quadrado com raio de 6 px e contorno de 1,5 px em `#CBD5E1`, fundo transparente.
- **Hover:** contorno em `#2563EB` e preenchimento `#EFF6FF`.
- **Marcado:** preenchimento em `#10B981` com o ícone em `#FFFFFF` e uma micro-escala de `0.85` para `1` em 140 ms.
- **Efeito na tarefa:** o título ganha tachado animado e muda para `#94A3B8`.

### Botões

- **Primário:** fundo `#2563EB`, texto `#FFFFFF`, sem borda, raio de 10 px, padding `0.5rem 1rem`. Hover em `#1D4ED8`.
- **Secundário:** fundo `#FFFFFF`, borda de 1 px em `#E5E7EB`, texto `#0F172A`. Hover com fundo `#F8F9FA` e borda `#D1D5DB`.
- **Fantasma:** fundo transparente, texto `#64748B`. Hover com fundo `#F1F5F9` e texto `#0F172A`. Para ordenação e ações em linha.

### Chips e filtros

Formato pill (`rounded-full`), altura de 28 px, tipografia `label-sm`.

- **Neutro** (ex.: nome da lista): fundo `#F1F5F9`, texto `#475569`, sem borda.
- **Data urgente** (hoje ou atrasada): fundo `#FEF3C7`, texto `#B45309`, borda de 1 px em `#FDE68A`.
- **Selecionado:** fundo `#EFF6FF`, texto `#1D4ED8`, borda de 1 px em `#BFDBFE`.

### Campos de texto

- Fundo `#FFFFFF`, borda de 1 px em `#E5E7EB`, raio de 8 px, sem sombra interna.
- **Foco:** borda em `#2563EB` com anel `0 0 0 3px rgba(37, 99, 235, 0.15)`.
- **Captura rápida (F13):** sem borda visível até receber o cursor, para anotar em sequência sem quebra visual.

### Cartões de tarefa

- Fundo `#FFFFFF`, borda de 1 px em `#E5E7EB`.
- Disposição em linha: checkbox, título, chips (data, lista, prioridade).
- No hover, revela as ações rápidas de excluir e reagendar.

### Atalhos de teclado

Para quando a funcionalidade de atalhos entrar: molduras pequenas com fundo `#F8F9FA`, borda de 1 px em `#E2E8F0`, raio de 4 px e texto `#64748B` em `label-sm`.
