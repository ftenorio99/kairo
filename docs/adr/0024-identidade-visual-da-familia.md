# ADR 0024: Identidade visual da família de apps

**Status:** aceito · **Data:** 2026-12-17 · **Origem:** issue #215 · **Substitui:** o ADR 0018 no raio e na marca

## Contexto

Os apps pessoais passam a compartilhar uma identidade: mesmos neutros, mesma tipografia e mesmos componentes, mudando só a cor de marca. O ADR 0018 fixava cantos retos e o vermelho `#c8102e` como marca e erro.

## Decisão

- Marca do kairo: pastel `#fbdde2`, médio `#f08a9f` e profundo `#9f1239`, com os tokens do pacote da família.
- Raio de 4 px em botões, campos e cards; `--radius-*` derivam de `--radius`. Continuam valendo os fios de 1 px, sem sombra, degradê nem vidro fosco.
- Símbolo de ampulheta no favicon, nos ícones do PWA e no apple-touch-icon; logotipo SVG por tema na sidebar.
- A cor de erro (`--destructive`) é um vermelho próprio, `#b3261e` no claro e `#ff8a7a` no escuro, distinto da marca.
- O resto do ADR 0018 (neutros, Archivo e JetBrains Mono, fios) segue valendo. O `docs/design.md` continua sendo a fonte da verdade.

## Alternativas consideradas

| Alternativa                          | Por que não                            |
| ------------------------------------ | -------------------------------------- |
| Editar o ADR 0018 em lugar           | Perde o histórico da decisão anterior. |
| Usar a marca também como cor de erro | Confunde ação e erro.                  |

## Consequências

- O teste de design aceita raio de 4 px e continua reprovando sombra; o `tokens.test.ts` falha se `#c8102e` ou `#2563eb` voltarem ao código.
- O script `pnpm icons` saiu: os ícones vêm prontos do pacote da marca.
