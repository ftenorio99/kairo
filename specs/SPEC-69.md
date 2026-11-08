# SPEC-69: Tokens de API: gerar, listar e revogar nas configurações

**Issue:** #69 · **PRD:** F20 (item 18 do fatiamento, M6) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-07

## Contexto

A F20 do PRD é uma API REST só de leitura para outro aplicativo do usuário, autenticada por token de API (`Authorization: Bearer`) "gerado e revogado nas configurações". O requisito não funcional "API (F20)" pede tokens guardados só como hash, exibidos uma única vez na criação, revogáveis um a um, com limite de requisições e registro do último uso. Esta issue entrega a gestão dos tokens na tela de Ajustes. Os endpoints, a validação do token nas requisições, o limite de requisições e a atualização do último uso ficam na #70 (item 19).

## Objetivo

O usuário gera, vê e revoga tokens de API em `/ajustes`, e o banco guarda de cada token só o hash, pronto para a #70 validar as requisições.

## Comportamento esperado

Na tela `/ajustes`, uma seção nova **Tokens de API**, depois de "Lembretes":

| Situação                                                                | O que acontece                                                                                                                                                                                                                 |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Sem nenhum token ativo                                                  | A seção mostra "Nenhum token ativo." e o formulário de criação.                                                                                                                                                                |
| Gerar                                                                   | O usuário digita um nome (ex.: "App de leitura") e clica em **Gerar token**. Aparece um quadro com o token inteiro, um botão **Copiar** e o aviso "Copie agora: este token não será mostrado de novo." O token entra na lista. |
| Copiar                                                                  | O token vai para a área de transferência, e o botão mostra "Copiado" por alguns segundos.                                                                                                                                      |
| Fechar o quadro, recarregar ou sair da página                           | O token inteiro some e não aparece mais em lugar nenhum. Na lista fica só o prefixo (ex.: `kairo_AbC1…`).                                                                                                                      |
| Nome vazio (ou só espaços) ou com mais de 50 caracteres                 | Erro no campo ("Informe um nome" ou "Use até 50 caracteres"), e nenhum token é criado.                                                                                                                                         |
| Lista                                                                   | Os tokens ativos, do mais novo para o mais antigo. Cada um com o nome, o prefixo, "Criado em dd/mm/aaaa HH:mm" e "Último uso: nunca" (ou a data e a hora, quando a #70 começar a registrar). Datas no fuso America/Sao_Paulo.  |
| Revogar                                                                 | O botão **Revogar** do token troca por "Revogar o token \"<nome>\"? O outro app perde o acesso." com **Confirmar revogação** e **Cancelar**. Confirmado, o token sai da lista e não volta.                                     |
| Revogar um token que já foi revogado ou que não existe (ex.: duas abas) | Mensagem "Token não encontrado." e a lista é recarregada.                                                                                                                                                                      |
| Falha ao carregar a lista                                               | "Não foi possível carregar os tokens.", como nas outras seções da tela.                                                                                                                                                        |

## Critérios de aceite

| ID  | Critério                                                                                                                                                                                                                   | Verificação                                   |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| CA1 | Gerar um token com nome válido mostra o token inteiro uma vez, no formato `kairo_` seguido de 43 caracteres base64url (32 bytes aleatórios), com o botão **Copiar** e o aviso de exibição única; o token aparece na lista. | unitário (serviço: formato e unicidade) + e2e |
| CA2 | O banco guarda do token só o hash SHA-256 (hex) e o prefixo de 11 caracteres (`kairo_` + 5); o token inteiro não fica em nenhuma coluna. O hash bate com `hashApiToken(token)`.                                            | unitário (`service.db.test.ts`)               |
| CA3 | O nome é obrigatório, com 1 a 50 caracteres depois de tirar os espaços das pontas; nome inválido devolve erro no campo `name` e não cria token.                                                                            | unitário (schema zod e action)                |
| CA4 | A lista mostra só os tokens ativos do usuário, do mais novo para o mais antigo, com nome, prefixo, data de criação e "Último uso: nunca" quando `last_used_at` é nulo; os dados enviados à tela não incluem o hash.        | unitário (serviço e componente) + e2e         |
| CA5 | Depois de fechar o quadro ou recarregar a página, o token inteiro não aparece mais na tela.                                                                                                                                | e2e                                           |
| CA6 | Revogar pede confirmação na própria linha; confirmado, o token some da lista e fica com `deleted_at` preenchido no banco; cancelar mantém o token.                                                                         | unitário (serviço) + e2e                      |
| CA7 | Revogar um token já revogado, inexistente ou de outro usuário devolve o erro "Token não encontrado." e não altera nada.                                                                                                    | unitário (`service.db.test.ts` e action)      |
| CA8 | As três Server Actions (`getApiTokens`, `createApiToken`, `revokeApiToken`) chamam `requireSession()` antes de tudo e falham sem sessão.                                                                                   | unitário (actions com a sessão mockada)       |
| CA9 | A migração gerada cria a tabela `api_token` com índice único em `token_hash` e é aplicada pelos testes de banco.                                                                                                           | unitário (`migrations.db.test.ts`)            |

## Fora de escopo

- Endpoints da API, validação do `Authorization: Bearer`, limite de requisições por token e atualização do `last_used_at`: #70.
- Editar o nome de um token, permissões por token, validade ou expiração.
- Desfazer uma revogação ou listar os tokens revogados.
- Limpeza física dos tokens revogados.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/api-tokens-schema.ts` (novo) e `src/db/schema.ts` (exporta o novo schema).
- `drizzle/0011_api_tokens.sql` (gerado por `make db-generate`).
- `src/lib/api-tokens/schema.ts` (zod: `createApiTokenInput`, `apiTokenId`), `types.ts`, `token.ts` (geração, prefixo e hash) e `service.ts`, com testes `*.test.ts` e `service.db.test.ts`.
- `src/app/actions/api-tokens.ts` (novo) e teste.
- `src/app/(app)/ajustes/api-token-settings.tsx` (novo, client component) e teste; `src/app/(app)/ajustes/page.tsx` ganha a seção.
- `e2e/api-tokens.spec.ts` (novo).
- `docs/adr/0015-tokens-de-api.md` (novo, proposto).

**Dados:** tabela `api_token`:

| Coluna                     | Tipo                   | Observação                                         |
| -------------------------- | ---------------------- | -------------------------------------------------- |
| `id`                       | `text` PK              | `crypto.randomUUID()`                              |
| `user_id`                  | `text` not null        | FK para `user.id`, `on delete cascade`, com índice |
| `name`                     | `text` not null        | 1 a 50 caracteres                                  |
| `prefix`                   | `text` not null        | 11 primeiros caracteres do token                   |
| `token_hash`               | `text` not null        | SHA-256 em hex, índice único                       |
| `last_used_at`             | `timestamptz`          | nulo até a #70 registrar um uso                    |
| `created_at`, `updated_at` | `timestamptz` not null | padrão do ADR 0004                                 |
| `deleted_at`               | `timestamptz`          | preenchido na revogação                            |

**Interfaces:**

- `src/lib/api-tokens/token.ts`: `generateApiToken(): string`, `tokenPrefix(token): string`, `hashApiToken(token): string` (exportada para a #70 procurar o token pelo hash).
- `src/lib/api-tokens/service.ts`: `createApiToken(userId, name) → { token, apiToken }`, `listApiTokens(userId) → ApiToken[]`, `revokeApiToken(userId, id) → boolean`. `ApiToken` = `{ id, name, prefix, createdAt, lastUsedAt }`, sem o hash.
- `src/app/actions/api-tokens.ts`: `getApiTokens()`, `createApiToken(input)` e `revokeApiToken(id)`, devolvendo `ActionResult` (`{ ok: true, data } | { ok: false, errors }`). Só `createApiToken` devolve o token inteiro, uma vez, junto do `ApiToken`. As mutações chamam `refresh()` quando dão certo.
- `ApiTokenSettings` recebe `initialTokens: ApiToken[]`; a página carrega a lista num `Suspense`, como as seções de notificações e lembretes.

**Decisões:**

- Tabela própria com o módulo `crypto` do Node, e não o plugin de API key do Better Auth — no Better Auth 1.7.14 do projeto o plugin virou o pacote à parte `@better-auth/api-key`, que seria uma dependência nova com tabela própria gerada pela CLI e revogação por exclusão física, contra o ADR 0004. A tabela própria segue o padrão de dados do projeto e deixa a #70 livre para desenhar o limite de requisições. Alternativa descartada: o plugin, que traz o limite de requisições e o último uso prontos, mas também a dependência e o formato dele. Registrado no ADR 0015.
- Hash SHA-256 sem sal, e não bcrypt ou argon2 — o token tem 256 bits aleatórios, então não há ataque de dicionário a evitar, e o SHA-256 permite procurar o token pelo hash com um índice único na #70. Alternativa descartada: bcrypt, que exigiria guardar um identificador separado para achar a linha e custaria caro em toda requisição.
- Formato `kairo_<43 caracteres base64url>` — o prefixo fixo identifica a origem de um token vazado e dá um trecho legível para a lista. Alternativa descartada: só os bytes aleatórios, sem prefixo.
- **Divisão com a #70** (recomendação da triagem): esta issue cria e guarda o token, com a coluna `last_used_at` mostrada como "nunca"; a validação do `Authorization: Bearer`, o limite de requisições por token e a atualização do último uso ficam na #70, porque o fatiamento do PRD define o item 18 como "gerar, listar e revogar" e o item 19 como os endpoints. Alternativa descartada: trazer já para cá a função de validação, com testes.
- **Nome obrigatório** (recomendação da triagem): o PRD pede revogação individual e registro do último uso "para notar acesso estranho", o que exige distinguir um token do outro na lista. Alternativa descartada: sem nome, só com o prefixo e a data.
- **Sem expiração** (recomendação da triagem): o requisito "API (F20)" pede revogação individual e não fala em validade. Alternativa descartada: validade escolhida na criação.
- **Revogação por exclusão lógica** (recomendação da triagem): `deleted_at` preenchido e o token fora da lista, como o ADR 0004 manda para os dados do usuário; um token revogado nunca volta. Alternativa descartada: apagar a linha.
- **Exibição única com prefixo na lista** (recomendação da triagem): o token inteiro aparece só na criação, com botão de copiar e aviso; na lista fica o prefixo, como pede o requisito "API (F20)". Alternativa descartada: não mostrar nenhum trecho na lista.
- **Estrutura** (recomendação da triagem): seção nova em `/ajustes`, como prevê o comentário de `src/app/(app)/ajustes/page.tsx`, com Server Actions sobre serviço, `requireSession()` e zod (ADRs 0003 e 0004). Alternativa descartada: uma página própria `/ajustes/tokens`.
- Confirmação da revogação na própria linha, com **Confirmar revogação** e **Cancelar** — mesmo padrão da exclusão de listas (`src/app/(app)/tarefas/list-manager.tsx`) e de eventos. Alternativa descartada: `window.confirm`, que o projeto não usa.

**Fontes da documentação:**

- better-auth 1.7.14 (instalado) — Context7 `/better-auth/better-auth/v1.7.15` (docs do plugin de API key: pacote `@better-auth/api-key`, rate limit e `verifyApiKey`); conferido em `node_modules/better-auth/dist/plugins`, que não traz o plugin. Versão não confirmada (Context7 tem a 1.7.15).
- Node `crypto` (`randomBytes`, `createHash`) — não verificada; API estável do Node.

**ADR:** `docs/adr/0015-tokens-de-api.md`

## Testes

- `src/lib/api-tokens/token.test.ts`: formato do token, prefixo de 11 caracteres, hash determinístico e diferente para tokens diferentes (CA1, CA2).
- `src/lib/api-tokens/schema.test.ts`: nome vazio, só espaços, 50 e 51 caracteres, espaços nas pontas (CA3).
- `src/lib/api-tokens/service.db.test.ts`: criação guarda hash e prefixo sem o token (CA2); lista só ativos, do usuário, em ordem, sem hash (CA4); revogação preenche `deleted_at`, e revogar de novo, inexistente ou de outro usuário devolve `false` (CA6, CA7).
- `src/app/actions/api-tokens.test.ts`: sem sessão, as três actions falham (CA8); erro de campo no nome (CA3); "Token não encontrado." (CA7).
- `src/app/(app)/ajustes/api-token-settings.test.tsx`: lista vazia, quadro com token e aviso, "Último uso: nunca", confirmação e cancelamento da revogação (CA1, CA4, CA6).
- `src/db/migrations.db.test.ts`: a migração nova aplica e cria o índice único (CA9).
- `e2e/api-tokens.spec.ts`: gerar, copiar (Chromium com permissão de clipboard), ver na lista, recarregar e não ver o token inteiro, revogar com confirmação (CA1, CA4, CA5, CA6).
- Comandos: `make test`, `make lint`, `make e2e`.

## Riscos e dúvidas

- O formato e o hash do token passam a ser contrato com a #70 e com o outro app; mudá-los depois invalida os tokens já gerados.
- A permissão de clipboard no Playwright pode variar entre navegadores; o e2e confere o botão só no Chromium.

## Histórico

- 2026-11-07: criação.
- 2026-11-07: aprovada.
