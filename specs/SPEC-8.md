# SPEC-8: Login de usuário único

**Issue:** #8 · **PRD:** F1 (e o requisito não funcional de segurança) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-10-29

## Contexto

O PRD pede que o kairo seja usado por uma pessoa só, com "acesso protegido por login de um único usuário, sem cadastro público" (F1). Os requisitos não funcionais exigem "sessão com expiração e nenhuma página ou API acessível sem login". Hoje qualquer pessoa que abrir o app vê tudo. Esta issue fecha o app antes do deploy (#9) e das funcionalidades com dados (#10 em diante). O método de login ficou para esta spec, e o usuário pediu na triagem a análise do Better Auth, que é a base desta proposta.

## Objetivo

O app só abre para o usuário dono, que entra com e-mail e senha. Ele não tem tela de cadastro, a sessão expira, há limite de tentativas de login e a conta é criada por um comando no terminal.

## Comportamento esperado

| Situação                                                         | Resultado                                                                                                                                                    |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Visitante sem sessão abre `/` (ou qualquer página)               | Redirecionado (`307`) para `/login`.                                                                                                                         |
| Visitante sem sessão chama uma rota em `/api/`                   | `401` com `{"error":"unauthorized"}`. Ficam de fora `/api/auth/*`, que é do Better Auth, e `/api/health`, que continua pública para o healthcheck do deploy. |
| Em `/login`, e-mail e senha corretos                             | A sessão é criada (cookie `httpOnly`) e o usuário vai para `/`.                                                                                              |
| E-mail inexistente ou senha errada                               | A tela mostra "E-mail ou senha inválidos.", sem dizer qual dos dois errou. Nenhum cookie de sessão é gravado.                                                |
| 6ª tentativa de login do mesmo IP em 60 s                        | O endpoint responde `429` e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos."                                                              |
| Alguém chama `POST /api/auth/sign-up/email`                      | `400` com o código `EMAIL_PASSWORD_SIGN_UP_DISABLED`. Nenhuma linha é criada.                                                                                |
| Usuário logado abre `/login`                                     | Redirecionado para `/`.                                                                                                                                      |
| Usuário clica em "Sair" em `/`                                   | A sessão é apagada no banco, o cookie é limpo e o usuário vai para `/login`. O cookie antigo deixa de valer.                                                 |
| Sessão sem uso há mais de 30 dias                                | Expira, e a próxima requisição é tratada como visitante sem sessão. Cada uso, no máximo uma vez por dia, renova o prazo de 30 dias.                          |
| `make user-create EMAIL=eu@exemplo.com` sem usuário cadastrado   | Pede a senha duas vezes, sem mostrar o que é digitado, exige no mínimo 12 caracteres e cria o usuário. Sai com 0.                                            |
| `make user-create` com o mesmo e-mail já cadastrado              | Redefine a senha e apaga todas as sessões abertas desse usuário. É o único jeito de redefinir a senha, já que não há fluxo de "esqueci a senha".             |
| `make user-create` com outro e-mail, quando já existe um usuário | Falha com "Já existe um usuário (<e-mail>): o kairo tem um único usuário." e código ≠ 0. Nada muda.                                                          |
| `BETTER_AUTH_SECRET` não definida                                | A primeira requisição que usa autenticação falha com "BETTER_AUTH_SECRET não definida: copie .env.example para .env". O `pnpm build` passa sem ela.          |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                | Verificação                                                                        |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| CA1  | Sem sessão, qualquer página responde `307` para `/login`, e qualquer rota de `/api/` responde `401` com `{"error":"unauthorized"}`. As exceções são `/login`, `/api/auth/*`, `/api/health` e os arquivos estáticos (`/_next/*`, `favicon.ico`).                                                                                                         | unitário (proxy, com a checagem de sessão mockada) + manual (`curl -i`)            |
| CA2  | Com e-mail e senha corretos, `POST /api/auth/sign-in/email` responde `200` e grava o cookie de sessão. Com esse cookie, a checagem de sessão do proxy devolve o usuário.                                                                                                                                                                                | teste de banco (handler do Better Auth com `Request` real)                         |
| CA3  | Com e-mail inexistente ou senha errada, o endpoint responde `401` sem cookie de sessão, e a tela de login mostra "E-mail ou senha inválidos." nos dois casos.                                                                                                                                                                                           | teste de banco + unitário (formulário com o cliente mockado)                       |
| CA4  | Do mesmo IP, a 6ª tentativa de login em 60 s responde `429`, mesmo em desenvolvimento, e a tela mostra "Muitas tentativas. Tente de novo em alguns minutos."                                                                                                                                                                                            | teste de banco (6 requisições com o mesmo `x-forwarded-for`) + unitário (mensagem) |
| CA5  | `POST /api/auth/sign-up/email` responde `400` com `EMAIL_PASSWORD_SIGN_UP_DISABLED`, e a tabela `user` continua com o mesmo número de linhas.                                                                                                                                                                                                           | teste de banco                                                                     |
| CA6  | A sessão dura 30 dias (`expiresIn`) e é renovada no máximo uma vez por dia (`updateAge`). Uma sessão com `expires_at` no passado é tratada como ausente.                                                                                                                                                                                                | teste de banco (sessão com `expires_at` vencido) + leitura da config               |
| CA7  | "Sair" chama o sign-out, apaga a linha da sessão e leva para `/login`. O cookie antigo não autentica mais.                                                                                                                                                                                                                                              | teste de banco (sign-out e checagem com o cookie antigo) + manual no navegador     |
| CA8  | Usuário logado que abre `/login` é redirecionado para `/`.                                                                                                                                                                                                                                                                                              | unitário (proxy)                                                                   |
| CA9  | `make user-create EMAIL=<e-mail>` cria o usuário com senha de no mínimo 12 caracteres, lida sem eco. Com o mesmo e-mail, redefine a senha e apaga as sessões abertas. Com outro e-mail, quando já existe usuário, falha com a mensagem da tabela e código ≠ 0. O usuário criado consegue fazer login (CA2).                                             | teste de banco (`createOrResetUser`) + manual (comando)                            |
| CA10 | Uma migração nova em `drizzle/` cria as tabelas `user`, `session`, `account` e `verification`, aplicada pelo `make db-migrate`.                                                                                                                                                                                                                         | teste de banco + manual (`make db-migrate`)                                        |
| CA11 | `.env.example` ganha `BETTER_AUTH_SECRET`, com um valor de exemplo marcado como só local e a instrução para gerar um próprio, e `BETTER_AUTH_URL=http://localhost:3000`. Sem `BETTER_AUTH_SECRET`, a primeira requisição autenticada falha com a mensagem da tabela, e o `pnpm build` passa sem as duas variáveis. Nenhum segredo real entra no commit. | unitário (`getAuth()` sem a variável) + manual (build)                             |
| CA12 | O workflow `CI` define `BETTER_AUTH_SECRET` (valor fixo de teste) e `BETTER_AUTH_URL`, e o check do PR fica verde com `make lint` e `make test`.                                                                                                                                                                                                        | manual (check do PR)                                                               |
| CA13 | O `README.md` ganha a seção "Login": como gerar o `BETTER_AUTH_SECRET`, criar ou redefinir o usuário com `make user-create`, e o aviso de que não há cadastro nem "esqueci a senha".                                                                                                                                                                    | manual                                                                             |

## Fora de escopo

- Passkey, link mágico, login social e 2FA. Os plugins do Better Auth permitem acrescentar depois, sem trocar de biblioteca.
- Fluxo de "esqueci a senha" por e-mail. A redefinição é pelo `make user-create`.
- Tela de configurações da conta (trocar e-mail ou nome, listar sessões).
- Configuração de produção: HTTPS, `trustedProxies` do proxy reverso, cookies `Secure` e o segredo no servidor. Fica para o deploy (#9), que vai registrar isso.
- Playwright e `make e2e`, que seguem como placeholder. O fluxo é coberto por testes de banco, que chamam o handler HTTP real, e por testes unitários do proxy e da tela.
- Voltar para a página pedida depois do login (`callbackURL`). Por enquanto, tudo leva para `/`.

## Desenho técnico

**Arquivos e módulos:**

- `package.json`: dependência `better-auth` (1.7.x, a estável atual) e dependência de dev `tsx`, para rodar o script de criação de usuário com o alias `@/`. Lockfile no mesmo commit (ADR 0001).
- `src/lib/auth/index.ts`: `getAuth()`, que cria na primeira chamada e reaproveita depois a instância `betterAuth({...})`, no mesmo padrão preguiçoso do `getDb()` (ADR 0002). A configuração tem:
  - `database: drizzleAdapter(getDb(), { provider: "pg", schema })`;
  - `secret` vindo de `BETTER_AUTH_SECRET`, validado na primeira chamada com a mensagem do CA11, e `baseURL` vindo de `BETTER_AUTH_URL`;
  - `emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 }`, sem `sendResetPassword`;
  - `session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 }`;
  - `rateLimit: { enabled: true, storage: "memory", customRules: { "/sign-in/email": { window: 60, max: 5 } } }`;
  - `telemetry: { enabled: false }` e `plugins: [nextCookies()]`.
- `src/lib/auth/session.ts`: `getSession(headers)`, um atalho para `getAuth().api.getSession({ headers })`, e `requireSession()`, que lê `headers()` de `next/headers` e lança se não houver sessão. É o que as próximas issues vão usar em Server Actions e route handlers.
- `src/lib/auth/client.ts`: `authClient = createAuthClient()` de `better-auth/react`, usado só em Client Components.
- `src/lib/auth/create-user.ts`: `createOrResetUser({ email, name, password })`, com a regra do CA9. Gera o hash com `hashPassword` de `better-auth/crypto` e grava `user` e `account` (`providerId: "credential"`, `accountId` igual ao id do usuário, `password` com o hash) numa transação do Drizzle. Na redefinição, atualiza o hash e apaga as sessões do usuário. Vai direto ao banco porque `disableSignUp` bloqueia o `signUpEmail`, e o plugin `admin` (`createUser`) traria colunas de papéis sem uso.
- `scripts/create-user.ts`: lê `EMAIL` (obrigatório) e `NAME` (padrão: a parte antes do `@`), pede a senha duas vezes com eco desligado (`node:readline`) e chama `createOrResetUser`. Sai com ≠ 0 e a mensagem em caso de erro.
- `src/app/api/auth/[...all]/route.ts`: `GET` e `POST` que delegam para `getAuth().handler(request)` via `toNextJsHandler`, com a instância criada na requisição, não na importação.
- `src/proxy.ts`: a função `proxy` do Next 16 (runtime Node, o padrão). Para cada requisição coberta pelo `matcher`, chama `getSession(request.headers)`, que faz a checagem completa no banco:
  - sem sessão em página: `307` para `/login`;
  - sem sessão em `/api/*`: `401` JSON;
  - com sessão em `/login`: `307` para `/`.

  O `matcher` exclui `/api/auth`, `/api/health`, `/_next/static`, `/_next/image` e `favicon.ico`. A lógica de decisão fica numa função pura exportada (`decide(pathname, hasSession)`), para o teste unitário.

- `src/app/login/page.tsx` e `src/app/login/login-form.tsx`: a página (Server Component estático) e o formulário (Client Component), com e-mail, senha e o botão "Entrar". Usa `authClient.signIn.email`, ou seja, o endpoint HTTP, para o rate limit valer. Mostra as mensagens do CA3 e do CA4 conforme o status (`401` ou `429`) e, com sucesso, faz `router.replace("/")`. Usa o `Button` existente de `src/components/ui/button.tsx`.
- `src/components/sign-out-button.tsx`: botão "Sair" (Client Component) que chama `authClient.signOut()` e depois `router.replace("/login")`. Entra em `src/app/page.tsx`, ao lado do título.
- `src/db/auth-schema.ts`: as tabelas do Better Auth, geradas pela CLI dele (`auth generate --adapter drizzle --dialect postgresql`) e revisadas. `src/db/schema.ts` reexporta esse arquivo.
- `drizzle/0001_*.sql` e os metadados: migração gerada por `make db-generate`.
- `Makefile`: alvo `user-create` (`pnpm tsx scripts/create-user.ts`), com `EMAIL` vindo da linha de comando.
- `.env.example`: `BETTER_AUTH_SECRET` e `BETTER_AUTH_URL` (CA11).
- `.github/workflows/ci.yml`: no bloco `env` do job, `BETTER_AUTH_SECRET` com um valor fixo de teste e `BETTER_AUTH_URL=http://localhost:3000`. Nenhuma action nova.
- `README.md`: seção "Login" (CA13) e a linha do `make user-create` na tabela de comandos.

**Dados:** quatro tabelas do Better Auth, com nomes e colunas do schema gerado pela CLI:

- `user`: `id`, `name`, `email` (único), `email_verified`, `image`, `created_at`, `updated_at`;
- `session`: `id`, `token` (único), `user_id` → `user`, `expires_at`, `ip_address`, `user_agent` e as datas;
- `account`: `id`, `account_id`, `provider_id`, `user_id` → `user`, `password` (hash) e as datas;
- `verification`: usada pelo Better Auth para tokens; fica vazia nesta issue.

Nenhum dado de domínio. Os testes de banco limpam essas tabelas antes de cada arquivo (`truncate ... cascade`). É o primeiro padrão de limpeza do projeto, como o ADR 0002 previa.

**Interfaces:**

- `POST /api/auth/sign-in/email` `{ email, password }` → `200` com o cookie, `401` com credencial inválida ou `429` acima do limite. É endpoint do Better Auth.
- `POST /api/auth/sign-out` → `200` e o cookie limpo. É endpoint do Better Auth.
- `POST /api/auth/sign-up/email` → `400` `EMAIL_PASSWORD_SIGN_UP_DISABLED`.
- Funções:
  - `getAuth()`: a instância do Better Auth;
  - `getSession(headers)`: `{ user, session }` ou `null`;
  - `requireSession()`: `{ user, session }`, ou lança;
  - `createOrResetUser({ email, name?, password })`: `{ created: boolean }`.
- Comando: `make user-create EMAIL=<e-mail> [NAME=<nome>]`.

**Decisões:**

- **Biblioteca:** Better Auth com o adaptador Drizzle. Expiração e renovação de sessão, revogação, rate limit, hash de senha e o caminho para passkey vêm prontos e testados, num ponto sensível, e ele é compatível com Next 16, drizzle-orm 0.45 e drizzle-kit 0.31. Alternativa descartada: autenticação própria seguindo o guia do Next 16 (cookie assinado e sessão no banco), com menos dependências, mas com tudo isso escrito e testado à mão.
- **Método:** e-mail e senha. Cabe no tamanho G e não depende de envio de e-mail nem de HTTPS local. Alternativas descartadas:
  - link mágico, que exige um provedor de e-mail, uma integração a mais;
  - passkey, que exige HTTPS e mais UI, e pode virar plugin depois.
- **Login pelo endpoint HTTP:** o formulário chama `authClient.signIn.email`, porque a documentação avisa que as chamadas `auth.api.*` feitas no servidor ignoram o rate limit. Alternativa descartada: Server Action chamando `auth.api.signInEmail`, que exigiria um limitador próprio.
- **Checagem completa no proxy:** a sessão é conferida no banco em cada requisição. Com um único usuário, o custo é desprezível, e as páginas estáticas continuam protegidas sem ler a sessão (o que, com `cacheComponents`, exigiria `Suspense`). Alternativa descartada: checar só a presença do cookie (`getSessionCookie`) no proxy e conferir de verdade em cada página, que é mais rápido, mas tem um furo se alguma página esquecer a checagem. Server Actions e route handlers continuam obrigados a chamar `requireSession()`, como o guia de proxy do Next 16 recomenda.
- **Sessão de 30 dias, renovada a cada uso:** é um app de uso diário no celular, e pedir login toda semana atrapalha. Alternativa descartada: os 7 dias padrão do Better Auth.
- **Rate limit de 5 tentativas por minuto no login, em memória:** o app roda num container só. Alternativas descartadas:
  - o padrão de 100 requisições a cada 10 s, fraco para senha;
  - o armazenamento no banco, que traz uma tabela a mais sem ganho para uma instância.
- **Conta criada por comando, com o hash do próprio Better Auth:** sem tela de cadastro, o comando também serve para redefinir a senha. Alternativas descartadas:
  - o plugin `admin`, que acrescenta colunas de papel e banimento sem uso;
  - credenciais fixas em variável de ambiente, que deixam a senha em texto no `.env` do servidor.
- **Senha com no mínimo 12 caracteres:** o app vai ficar exposto na internet (#9) com um único usuário. Alternativa descartada: o mínimo padrão de 8.

**Fontes da documentação:**

- better-auth 1.7.14 (versão do registro npm em 2026-10-29): Context7 `/better-auth/better-auth`, versão não confirmada (o índice tem até 1.6.23). Foram consultados:
  - `emailAndPassword.disableSignUp`, que bloqueia só a rota de sign-up;
  - `session.expiresIn` e `updateAge`;
  - `rateLimit` com `customRules`, padrões e o aviso sobre `auth.api`;
  - `advanced.ipAddress`;
  - o adaptador Drizzle;
  - `toNextJsHandler`, `nextCookies` e a seção "Next.js 16+ (Proxy)";
  - a CLI `generate`;
  - `hashPassword` em `better-auth/crypto`;
  - a telemetria, desligada por padrão.
- next 16.4.3: doc local:
  - `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/proxy.md` (runtime Node por padrão, `matcher`, conferir a autenticação em cada Server Function);
  - `node_modules/next/dist/docs/01-app/02-guides/authentication.md`;
  - `node_modules/next/dist/docs/01-app/02-guides/authentication-with-cache-components.md` (ler a sessão exige `Suspense`).
- drizzle-orm 0.45.4 e drizzle-kit 0.31.11: versões instaladas, sem consulta nova (fluxo do ADR 0002).
- tsx 4.x: não verificada. Já está no lockfile como dependência transitiva do drizzle-kit e passa a ser declarada.

**ADR:** `docs/adr/0003-autenticacao.md` (Better Auth, e-mail e senha, checagem no proxy e `requireSession()` obrigatório em Server Actions e route handlers).

## Testes

- `src/lib/auth/index.test.ts` (unit, node): sem `BETTER_AUTH_SECRET`, importar o módulo não falha e `getAuth()` lança a mensagem do CA11.
- `src/proxy.test.ts` (unit, node), sobre `decide()` e a função `proxy` com `getSession` mockado:
  - página sem sessão → `307 /login`;
  - `/api/x` sem sessão → `401` JSON;
  - `/login` com sessão → `307 /`;
  - página com sessão → segue;
  - o `matcher` exclui `/api/auth`, `/api/health` e os estáticos (CA1, CA8).
- `src/app/login/login-form.test.tsx` (unit, jsdom), com `authClient` mockado:
  - `401` mostra "E-mail ou senha inválidos.";
  - `429` mostra a mensagem de excesso de tentativas;
  - sucesso chama `router.replace("/")` (CA3, CA4).
- `src/lib/auth/auth.db.test.ts` (db), que chama `getAuth().handler(new Request("http://localhost:3000/api/auth/...", ...))` com `Origin` igual ao `BETTER_AUTH_URL` e cria o usuário com `createOrResetUser`:
  - login certo → `200` e `set-cookie`, e `getSession` com o cookie devolve o usuário (CA2);
  - e-mail inexistente e senha errada → `401` sem cookie (CA3);
  - 6 logins errados com o mesmo `x-forwarded-for` → o 6º dá `429` (CA4);
  - sign-up → `400` `EMAIL_PASSWORD_SIGN_UP_DISABLED` e mesma contagem de `user` (CA5);
  - sessão com `expires_at` vencido → `getSession` devolve `null` (CA6);
  - sign-out → linha da sessão apagada e o cookie antigo dá `null` (CA7).
- `src/lib/auth/create-user.db.test.ts` (db):
  - cria o usuário;
  - redefine a senha com o mesmo e-mail e apaga as sessões;
  - rejeita outro e-mail com a mensagem do CA9;
  - rejeita senha com menos de 12 caracteres.
- `src/db/migrations.db.test.ts`: passa a esperar 2 migrações (CA10).
- Verificações manuais, registradas no PR:
  - `curl -i` em `/`, `/api/x` e `/api/health` sem sessão (CA1);
  - login, "Sair" e voltar em `/` no navegador (CA2, CA7);
  - `make user-create` nos três casos (CA9);
  - `make db-migrate` (CA10);
  - `env -u BETTER_AUTH_SECRET pnpm build` com o `.env` fora (CA11);
  - check do PR (CA12) e README (CA13).
- Comandos: `make lint`, `make test`. `make e2e` segue placeholder.

## Riscos e dúvidas

- **Instância preguiçosa:** o exemplo da documentação cria `betterAuth({ database: drizzleAdapter(db) })` na importação. Aqui ela precisa ficar dentro de `getAuth()`, senão o build sem `DATABASE_URL` quebra. Se `toNextJsHandler` ou `nextCookies` exigirem a instância na importação, envolva-os numa função. Registre no PR.
- **Formato da conta de credencial:** `createOrResetUser` grava `account` direto, com `providerId: "credential"` e `accountId` igual ao id do usuário. Se a 1.7 usar outro formato, o CA2 falha no teste de banco. Nesse caso, siga o formato que a própria biblioteca grava e registre no PR.
- **IP no rate limit:** sem `trustedProxies`, o Better Auth só aceita `x-forwarded-for` com um único IP, e sem IP o limite pode não ser aplicado. É preciso conferir no CA4 e manualmente com `next start` local. A configuração atrás do proxy reverso de produção fica para o #9, que precisa registrar isso.
- **Origem e CSRF:** o Better Auth confere o `Origin` contra o `baseURL`. Os testes de banco precisam mandar `Origin: http://localhost:3000`. Se o preview por PR (#9) usar outro domínio, `BETTER_AUTH_URL` e `trustedOrigins` mudam lá.
- **CLI do schema:** a documentação atual usa `npx auth@latest generate`. Se a CLI não estiver alinhada com a 1.7.14, escreva o schema à mão a partir das tabelas desta spec e registre no PR. Rode a CLI com `pnpm dlx`, sem adicioná-la ao `package.json`.
- **Limpeza entre testes de banco:** o `truncate` precisa rodar só no `kairo_test`. O global setup já garante `DATABASE_URL = TEST_DATABASE_URL`.
- **Mudança em `.github/`:** só o bloco `env`, e pede revisão linha por linha.

## Histórico

- 2026-10-29: criação, com o Better Auth recomendado a partir da 2ª rodada de triagem.
- 2026-10-29: aprovada.
