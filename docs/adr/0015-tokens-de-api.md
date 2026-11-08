# ADR 0015: Tokens de API em tabela própria, com hash SHA-256

**Status:** proposto · **Data:** 2026-11-07 · **Origem:** issue #69

## Contexto

A F20 do PRD é uma API só de leitura para outro aplicativo do usuário, autenticada por token (`Authorization: Bearer`). O requisito não funcional "API (F20)" pede tokens guardados só como hash e exibidos uma única vez, revogação individual, limite de requisições e registro do último uso. O ADR 0003 deixou em aberto avaliar o plugin de API key do Better Auth. No Better Auth 1.7.14 do projeto, esse plugin virou um pacote à parte (`@better-auth/api-key`), com tabela própria gerada pela CLI e revogação por exclusão física. O ADR 0004 manda usar exclusão lógica nos dados do usuário.

## Decisão

Guardar os tokens numa tabela própria, `api_token`, seguindo o padrão do ADR 0004. O token tem o formato `kairo_<32 bytes aleatórios em base64url>` e é gerado com o `crypto` do Node. O banco guarda só o hash SHA-256 em hex, com índice único, e um prefixo de 11 caracteres para a tela. A revogação preenche `deleted_at`.

## Alternativas consideradas

| Alternativa                   | Por que não                                                                                                                                                                                    |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plugin `@better-auth/api-key` | Dependência nova, tabela e formato do Better Auth, e revogação por exclusão física. O limite de requisições e o último uso prontos não compensam, num app de um usuário com um ou dois tokens. |
| Hash com bcrypt ou argon2     | O token tem 256 bits aleatórios, sem risco de dicionário. Um hash lento exigiria um identificador separado para achar a linha e custaria caro em toda requisição.                              |
| Token sem prefixo             | Um token vazado não diria de onde veio, e a lista não teria um trecho legível para identificá-lo.                                                                                              |

## Consequências

- A #70 procura o token por `hashApiToken(token)` no índice único, filtra `deleted_at is null`, atualiza `last_used_at` e implementa o limite de requisições por conta própria.
- O proxy (`src/proxy.ts`) precisa, na #70, deixar passar as rotas da API autenticadas por token, que não têm sessão.
- Mudar o formato ou o hash depois invalida todos os tokens já gerados.
- Os tokens revogados ficam no banco, como os outros dados excluídos.
