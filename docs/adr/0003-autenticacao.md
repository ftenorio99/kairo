# ADR 0003: Autenticação com Better Auth (e-mail e senha, sessão no banco e checagem no proxy)

**Status:** proposto · **Data:** 2026-10-29 · **Origem:** issue #8

## Contexto

O PRD exige login de um único usuário, sem cadastro público (F1), "sessão com expiração e nenhuma página ou API acessível sem login ou token válido". O método de login ficou para a spec de F1, e o usuário pediu a análise do Better Auth. A escolha vale para todas as funcionalidades seguintes, que precisam saber como proteger páginas, Server Actions e route handlers, e para o deploy (#9), que precisa configurar segredo, URL e proxy reverso. A stack é Next 16 com `cacheComponents` e `proxy.ts`, Drizzle 0.45 e Postgres 18 (ADR 0002).

## Decisão

Usar o Better Auth com o adaptador Drizzle:

- **Login:** e-mail e senha, com `disableSignUp`.
- **Sessão:** guardada no banco, por 30 dias, renovada a cada uso.
- **Rate limit:** 5 tentativas por minuto no endpoint de login.
- **Conta:** criada e redefinida só pelo comando `make user-create`.

O `proxy.ts` confere a sessão no banco em toda requisição e bloqueia páginas (redireciona para `/login`) e APIs (`401`). As exceções são `/login`, `/api/auth/*` e `/api/health`. Além disso, toda Server Action e todo route handler protegido chama `requireSession()`.

## Alternativas consideradas

| Alternativa                                              | Por que não                                                                                                                     |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Autenticação própria (guia do Next 16)                   | Menos dependências, mas expiração, revogação, rate limit e hash ficariam escritos e testados à mão, num ponto sensível.         |
| Auth.js (NextAuth)                                       | O foco é login social. O suporte a credenciais é limitado e desencorajado, e a sessão no banco com credenciais exige contornos. |
| Link mágico por e-mail                                   | Exige um provedor de e-mail e uma integração a mais. Pode virar plugin depois.                                                  |
| Passkey                                                  | Exige HTTPS também no desenvolvimento e mais UI. Pode virar plugin depois.                                                      |
| Só o cookie no proxy, com a checagem real em cada página | Mais rápido, mas uma página que esqueça a checagem fica aberta. Com um único usuário, a consulta por requisição é desprezível.  |

## Consequências

- **Proteção das funcionalidades novas:** as páginas ficam protegidas pelo proxy sem nenhum código extra. Toda Server Action e todo route handler novo chama `requireSession()` no início, e a revisão confere isso.
- **Tabelas:** `user`, `session`, `account` e `verification` pertencem ao Better Auth. Mudanças nelas seguem o schema gerado pela CLI dele e passam pelo fluxo de migrações do ADR 0002.
- **Configuração obrigatória:** `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL`, no `.env` local, no CI (valor de teste) e no deploy (#9, segredo real fora do repositório). O deploy também configura `trustedProxies` e os cookies `Secure`.
- **Senha:** não há "esqueci a senha". A redefinição é pelo `make user-create` no servidor.
- **Evolução:** passkey, link mágico ou 2FA entram como plugins do Better Auth. Os tokens da API de leitura (F20) podem avaliar o plugin de API key do Better Auth.
- **Login pelo endpoint HTTP:** o login passa pelo endpoint HTTP do Better Auth (`authClient`), porque as chamadas `auth.api.*` no servidor ignoram o rate limit.
