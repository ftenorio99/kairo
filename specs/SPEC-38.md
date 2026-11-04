# SPEC-38: Ambiente de homologação no Hetzner em Docker, com acesso restrito e deploy manual

**Issue:** #38 · **PRD:** base (item 24 do fatiamento, M3) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-04

## Contexto

O PRD trouxe a homologação para o M3 (item 24) para fechar o loop da fábrica antes da produção (M8). A revisão de produto passa a rodar num ambiente real, e os erros voltam como issues. Na triagem, o item foi dividido em três partes, e esta issue fica com a primeira: o ambiente e o deploy manual. O deploy automático a cada merge (parte 2) e o log de erros (parte 3) viram itens próprios. A produção com HTTPS público e o backup ficam na #9.

O servidor é o `n8n` (Hetzner):

- Ubuntu 24.04, Docker 29, **arquitetura arm64** (`aarch64`);
- 2 vCPUs, 3,7 GB de RAM, dos quais uns 1,4 GB estão livres;
- acesso por `root@n8n` via Tailscale SSH;
- as portas 80 e 443 são do Nginx Proxy Manager (container `npm-app-1`, rede Docker `npm_default`), que já emite certificados Let's Encrypt para os outros serviços.

O registro DNS `kairo-homolog.blackboxinovacao.com.br` (A, `135.181.47.220`, sem o proxy do Cloudflare) já existe.

## Objetivo

`https://kairo-homolog.blackboxinovacao.com.br` serve o kairo da `main`, atrás de usuário e senha do proxy e do login do app, e um único `make homolog-deploy` publica uma versão nova, migrações antes do app.

## Comportamento esperado

**Acesso** (navegador, celular ou agente):

1. `http://` redireciona para `https://`, com certificado válido.
2. Sem as credenciais da Access List do Nginx Proxy Manager, toda rota responde `401`, inclusive `/login` e `/api/health`.
3. Com as credenciais, o app se comporta como no local: sem sessão, as páginas redirecionam para `/login` e as APIs respondem `401` (ADR 0003).
4. O login cria um cookie de sessão com `Secure` e `HttpOnly`.
5. O rate limit de login (5 por minuto) conta por cliente real, pelo IP que o Nginx Proxy Manager põe em `X-Real-IP`. Trocar o `X-Forwarded-For` não zera o limite.

**Deploy** (na sua máquina, a partir do commit atual, normalmente o da `main`):

| Situação                                 | O que acontece                                                                                                                                                         |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `make homolog-deploy` com a árvore limpa | Gera a imagem arm64 com a tag do commit, envia ao servidor por SSH, roda as migrações e só então troca o app. Termina quando o app novo está saudável (`/api/health`). |
| Árvore com mudanças não commitadas       | Recusa, sem mudar nada no servidor, e diz por quê.                                                                                                                     |
| Migração falha                           | Para com saída diferente de zero. O app anterior continua no ar, com a versão antiga.                                                                                  |
| App novo não fica saudável em 60 s       | Para com erro e mostra as últimas linhas do log do container. A volta para a tag anterior é manual e está documentada no README.                                       |
| Deploy repetido da mesma versão          | Funciona e não perde dados.                                                                                                                                            |

**Usuário:** `make homolog-user-create EMAIL=<e-mail>` cria o usuário ou redefine a senha no banco da homologação, pedindo a senha sem mostrá-la, como o `make user-create`.

**Dados:** o banco da homologação é próprio, só tem dados de teste e continua entre os deploys.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                         | Verificação    |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| CA1  | `make homolog-build` gera a imagem `kairo:<sha-curto>` para `linux/arm64` (`docker image inspect` mostra `Architecture: arm64`), sem rodar `next build` no servidor.                                                                                                                                             | manual         |
| CA2  | `curl -I http://kairo-homolog.blackboxinovacao.com.br` responde `301` para `https://`, e o certificado HTTPS é válido (`curl` sem `-k` não dá erro).                                                                                                                                                             | manual         |
| CA3  | Sem credenciais, `curl https://…/login` e `curl https://…/api/health` respondem `401`.                                                                                                                                                                                                                           | manual         |
| CA4  | Com as credenciais da Access List, `/` sem sessão redireciona para `/login`, e `/api/health` responde `200` com `{"status":"ok","database":"ok"}`.                                                                                                                                                               | manual         |
| CA5  | O login pelo navegador funciona, e o `Set-Cookie` da sessão traz `Secure` e `HttpOnly`.                                                                                                                                                                                                                          | manual         |
| CA6  | Com `AUTH_IP_HEADER=x-real-ip`, a configuração do Better Auth passa `advanced.ipAddress.ipAddressHeaders = ["x-real-ip"]`. Sem a variável, fica a configuração padrão de hoje.                                                                                                                                   | unitário       |
| CA7  | Na homologação, seis tentativas de login erradas seguidas, cada uma com um `X-Forwarded-For` diferente, terminam com a sexta respondendo `429`.                                                                                                                                                                  | manual         |
| CA8  | `make homolog-deploy` de um commit novo roda as migrações antes de trocar o app, termina com o app saudável, e uma tarefa criada antes do deploy continua lá.                                                                                                                                                    | manual         |
| CA9  | Com uma migração quebrada de propósito (numa branch descartável, nunca commitada na `main`), `make homolog-deploy` sai com erro, e o container do app continua com a tag anterior e com `/api/health` `200`.                                                                                                     | manual         |
| CA10 | `make homolog-deploy` com a árvore suja recusa antes de gerar a imagem.                                                                                                                                                                                                                                          | manual         |
| CA11 | `docker inspect` no servidor mostra o limite de memória de 384 MiB no app e de 256 MiB no Postgres, e logs `json-file` com `max-size` de 10 MB e `max-file` 3.                                                                                                                                                   | manual         |
| CA12 | O app não publica porta no host (`docker port kairo-homolog-app` vazio), e o Postgres não está na rede `npm_default`.                                                                                                                                                                                            | manual         |
| CA13 | `make homolog-user-create EMAIL=<e-mail>` cria o usuário na homologação, e o login com ele funciona.                                                                                                                                                                                                             | manual         |
| CA14 | `make lint`, `make test` e `make e2e` continuam verdes, e o build local (`pnpm build`) continua sem `output: "standalone"`.                                                                                                                                                                                      | unitário / e2e |
| CA15 | O README explica: o que instalar (`docker-buildx`), como criar `/opt/kairo-homolog/.env` no servidor, como configurar o proxy host e a Access List no Nginx Proxy Manager, como fazer deploy, criar o usuário, voltar para a versão anterior e ver o log do container. Nenhum segredo real entra no repositório. | manual         |

## Fora de escopo

- Deploy automático a cada merge na `main`, usuário próprio de deploy no servidor e chave SSH como secret (parte 2).
- `make homolog-logs`, erros em JSON e abertura de issues a partir de erros (parte 3).
- Acesso dos agentes da fábrica com as credenciais da Access List (prints e revisão de produto); a forma de entregar a senha a eles fica para quando um agente precisar.
- Produção, HTTPS público sem restrição e backup (#9).
- Preview por PR em subdomínio.
- Ligar o kairo ao Prometheus, Grafana ou Alertmanager do servidor.
- Configuração do Nginx Proxy Manager versionada ou feita por script: ela é feita à mão no painel, pelo passo a passo do README.

## Desenho técnico

**Arquivos e módulos:**

- `Dockerfile` (novo), em três estágios:
  - `builder`, com `FROM --platform=$BUILDPLATFORM node:26-alpine`: instala com `pnpm install --frozen-lockfile`, roda `next build` com `KAIRO_STANDALONE=1` e gera com o esbuild dois arquivos JS autossuficientes, `tools/migrate.mjs` e `tools/create-user.mjs`;
  - `runner`, com `FROM node:26-alpine` na plataforma de destino: só `COPY`, sem `RUN` de instalação, então o build para arm64 numa máquina x86 não precisa de emulação. Copia `.next/standalone`, `.next/static`, `drizzle/` e `tools/`. Roda como o usuário `node`, com `NODE_ENV=production`, `HOSTNAME=0.0.0.0`, `PORT=3000` e `CMD ["node", "server.js"]`;
  - `HEALTHCHECK` com `wget` em `http://127.0.0.1:3000/api/health`.
- `.dockerignore` (novo): `node_modules`, `.next`, `.env*` (menos `.env.example`), `test-results`, `playwright-report`, `playwright`, `.git`.
- `next.config.ts`: `output: "standalone"` só quando `KAIRO_STANDALONE=1`.
- `scripts/migrate.ts` (novo): aplica as migrações de `drizzle/` com `migrate` de `drizzle-orm/postgres-js/migrator`, lendo `DATABASE_URL`. Sai com código diferente de zero em caso de falha.
- `src/lib/auth/index.ts`: lê `AUTH_IP_HEADER` e, quando definida, passa `advanced: { ipAddress: { ipAddressHeaders: [valor] } }`.
- `deploy/homolog/compose.yaml` (novo), copiado para `/opt/kairo-homolog/` a cada deploy:
  - `app`: imagem `kairo:${KAIRO_TAG}`, `container_name: kairo-homolog-app`, redes `npm_default` (externa) e `internal`, sem `ports`, `mem_limit: 384m`, `restart: unless-stopped`, `depends_on` com o `db` saudável;
  - `migrate`: mesma imagem, `command: ["node", "tools/migrate.mjs"]`, só na rede `internal`, no `profiles: ["tools"]`, para não subir com `up`;
  - `db`: `postgres:18-alpine`, volume `kairo-homolog-pgdata` em `/var/lib/postgresql`, só na rede `internal`, `mem_limit: 256m`, com o healthcheck do `docker-compose.yml` local;
  - todos com `logging` `json-file`, `max-size: 10m` e `max-file: "3"`;
  - `DATABASE_URL` montada a partir de `POSTGRES_PASSWORD`; `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL` e `AUTH_IP_HEADER=x-real-ip` lidos do `.env` do servidor.
- `deploy/homolog/.env.example` (novo): as variáveis acima, sem valores reais, e `KAIRO_TAG`.
- `scripts/homolog-deploy.sh` (novo), chamado pelo `Makefile`: confere a árvore limpa, chama `make homolog-build`, envia a imagem com `docker save | gzip | ssh $(HOMOLOG_HOST) 'gunzip | docker load'`, copia o `compose.yaml`, roda `docker compose run --rm migrate` com a tag nova e, se passar, grava a tag nova no `.env` do servidor e roda `docker compose up -d --wait app`. Mantém no servidor as duas imagens `kairo` mais recentes e apaga as outras.
- `Makefile`: alvos `homolog-build`, `homolog-deploy` e `homolog-user-create`, com `HOMOLOG_HOST ?= root@n8n`.
- `package.json`: `esbuild` como devDependency, na versão que já está no lockfile (0.28).
- `README.md`: seção "Homologação" com o passo a passo do CA15.

**Dados:** nenhuma tabela ou migração nova. O banco `kairo` da homologação recebe as migrações de `drizzle/` pelo `tools/migrate.mjs`.

**Interfaces:**

- `make homolog-build`: gera `kairo:<sha-curto>` para `linux/arm64` e carrega a imagem no Docker local.
- `make homolog-deploy [HOMOLOG_HOST=root@n8n]`: o fluxo da tabela acima.
- `make homolog-user-create EMAIL=<e-mail> [NAME=<nome>]`: `ssh -t` no servidor e `docker compose run --rm -it app node tools/create-user.mjs`.
- Variável nova: `AUTH_IP_HEADER` (opcional; vazio mantém o padrão do Better Auth).

**Decisões:**

- **Imagem gerada na sua máquina, para arm64, com o `next build` rodando na plataforma da máquina** (`FROM --platform=$BUILDPLATFORM` no estágio `builder`) — o servidor tem pouca RAM livre, e o estágio final só copia arquivos, então não precisa de emulação. As dependências de produção são JS puro; o `sharp`, opcional do Next, não é usado, porque o app não usa `next/image`. Alternativas descartadas: build no servidor, que pode estourar a memória e afetar os outros 30 containers; e build com emulação QEMU, muito lento para o `next build`.
- **Imagem enviada por `docker save | ssh | docker load`** — não exige registry nem token novo. Alternativa descartada por agora: o GHCR, que pede login no servidor e um token; ele pode entrar na parte 2, quando o CI gerar a imagem.
- **Migrações e criação de usuário em JS empacotado pelo esbuild, dentro da imagem** — o `drizzle-kit` e o `tsx` são dependências de desenvolvimento, nativas em parte, e não entram na saída `standalone`. O `migrate` do `drizzle-orm` é o mesmo que os testes já usam (`src/db/migrations.db.test.ts`). Alternativa descartada: uma segunda imagem com o `node_modules` completo, que precisaria de instalação para arm64 com emulação.
- **`output: "standalone"` só com `KAIRO_STANDALONE=1`** — o `make e2e` roda `next build` e `next start` (ADR 0005), e o `next start` não é o servidor da saída `standalone`. Alternativa descartada: mudar o e2e para o `server.js` da `standalone`, que mexe no ADR 0005 sem ganho para esta issue.
- **IP do cliente por `X-Real-IP`** — o Nginx Proxy Manager define `X-Real-IP $remote_addr` e sobrescreve o que o cliente mandar, e o app só é alcançável por ele (sem porta no host). Alternativa descartada: `trustedProxies` com o IP do `npm-app-1` na rede `npm_default` (172.19.0.27 hoje), que muda se o container for recriado, e uma faixa da rede inteira também cobriria outros containers.
- **App na rede `npm_default`, Postgres numa rede interna** — o proxy host do Nginx Proxy Manager aponta para `kairo-homolog-app:3000` pelo nome, sem disputar as portas do host (3000 a 3010, 3013, 3014 e 3050 já usadas). Alternativa descartada: publicar uma porta no host, que expõe o app sem a Access List.
- **Postgres próprio (`postgres:18-alpine`)** — mesma versão do local e do CI (ADR 0002), isolado dos bancos dos outros apps. Alternativa descartada: um banco no container `postgres` que já existe, que está na versão 16 e é compartilhado.
- **Restrição pela Access List do Nginx Proxy Manager** — resposta da triagem; não exige código no app.

**Fontes da documentação:**

- Next.js 16.4.3 — `node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/output.md` (saída `standalone`, `server.js`, cópia de `.next/static`, `HOSTNAME` e `PORT`) e `node_modules/next/dist/docs/01-app/01-getting-started/17-deploying.md`.
- Better Auth 1.7.14 — `node_modules/@better-auth/core/dist/types/init-options.d.mts` (`advanced.ipAddress.ipAddressHeaders` e `trustedProxies`, e `useSecureCookies`, cujo padrão já liga `Secure` em produção).
- drizzle-orm 0.45.4 — uso de `drizzle-orm/postgres-js/migrator` em `src/db/migrations.db.test.ts`.
- Nginx Proxy Manager — `/etc/nginx/conf.d/include/proxy.conf` lido no container `npm-app-1` (cabeçalhos `X-Real-IP` e `X-Forwarded-For`).
- Docker Buildx (`--platform`, `$BUILDPLATFORM`) — não verificada.
- esbuild 0.28 — não verificada.

**ADR:** `docs/adr/0007-deploy-em-docker-no-hetzner.md`.

## Testes

- **Unitário (CA6):** em `src/lib/auth/index.test.ts`, conferir a configuração com e sem `AUTH_IP_HEADER`. Para isso, a montagem das opções do Better Auth sai de `createAuth` numa função pura e exportada.
- **Regressão (CA14):** `make lint`, `make test` e `make e2e`.
- **Manuais (CA1 a CA5 e CA7 a CA13):** rodar no servidor real, depois do primeiro deploy, e registrar no PR o comando e o resultado de cada um. No CA7, usar `curl -u` com as credenciais da Access List e uma senha errada. No CA9, criar a migração quebrada numa branch descartável, fazer o deploy dela e apagar a branch depois.
- **README (CA15):** seguir o passo a passo do zero, num servidor sem `/opt/kairo-homolog`.

## Riscos e dúvidas

- **Buildx local:** o Docker desta máquina não tem o `docker buildx`. É preciso instalar o pacote `docker-buildx` (`sudo apt install docker-buildx`) antes da implementação.
- **`sharp` na `standalone`:** o rastreamento pode copiar o `sharp` de x64 para a imagem. Sem `next/image`, ele não é carregado, mas se pesar na imagem, `outputFileTracingExcludes` o tira.
- **Empacotar o `create-user`:** o script importa `better-auth/crypto` e `@/db`. Se o esbuild não resolver algum import, a alternativa é empacotar só o `src/lib/auth/create-user.ts` com uma entrada própria.
- **Configuração manual do Nginx Proxy Manager:** o proxy host, o certificado e a Access List não ficam no repositório. Se o painel for refeito, o README é a única referência.
- **Deploy como `root`:** aceitável para o deploy manual, da sua máquina, pela Tailscale. O usuário próprio para o deploy fica para a parte 2.
- **Memória:** se 384 MiB não bastarem para o app, o container reinicia por falta de memória. O limite pode subir para 512 MiB se o CA8 mostrar isso.
- **Next 16 com `cacheComponents`:** a `standalone` com `cacheComponents` e `partialPrefetching` não foi testada neste projeto. O CA4 e o CA5 conferem que as páginas funcionam na imagem.

## Histórico

- 2026-11-04: criação.
- 2026-11-04: aprovada.
