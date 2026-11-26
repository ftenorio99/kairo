.PHONY: install dev lint format test e2e screenshots db-up db-down db-migrate db-generate user-create vapid-keys homolog-build homolog-deploy homolog-install homolog-user-create homolog-logs prod-install prod-deploy prod-user-create prod-backup-status prod-backup-verify backup-test

# Variáveis locais do .env (se existir) ficam visíveis para os alvos e os comandos que eles rodam.
-include .env
export

install:
	pnpm install --frozen-lockfile

dev:
	pnpm dev

# ESLint, checagem do Prettier e checagem de tipos, nesta ordem.
lint:
	pnpm lint
	pnpm format:check
	pnpm typecheck

format:
	pnpm format

# Sobe o banco antes, porque os testes do projeto `db` rodam contra um Postgres real.
test: db-up
	pnpm test

# Testes de ponta a ponta (Playwright) contra o build de produção e o banco kairo_e2e
# (ADR 0005). O install do Chromium não baixa de novo se ele já estiver instalado.
e2e: db-up
	pnpm exec playwright install chromium
	pnpm e2e

# Captura as telas descritas nas specs para o PR (ADR 0020).
screenshots: db-up
	pnpm exec playwright install chromium
	pnpm exec playwright test -c playwright.telas.config.ts

# Sobe o Postgres e só sai quando o healthcheck passar. Repetir com o banco de pé não dá erro.
db-up:
	docker compose up -d --wait

# Para e remove o container; o volume com os dados continua.
db-down:
	docker compose down

db-migrate:
	pnpm db:migrate

# Gera em drizzle/ uma migração nova a partir de src/db/schema.ts.
db-generate:
	pnpm db:generate

# Cria o usuário único ou redefine a senha dele (pede a senha sem mostrar).
user-create:
	pnpm exec tsx scripts/create-user.ts

# Gera um par de chaves VAPID para as notificações e só o imprime: copie para o .env
# (ADR 0010). Não grava nada em arquivo.
vapid-keys:
	pnpm exec web-push generate-vapid-keys

# Homologação no servidor n8n (Hetzner), atrás do Nginx Proxy Manager (ADR 0007).
HOMOLOG_HOST ?= root@n8n
HOMOLOG_DIR ?= /opt/kairo-homolog
export HOMOLOG_HOST HOMOLOG_DIR

# Gera a imagem kairo:<sha-curto> para o servidor (arm64), sem emulação: o next build
# roda na plataforma desta máquina. Precisa do docker buildx.
homolog-build:
	docker buildx build --platform linux/arm64 -t kairo:$$(git rev-parse --short HEAD) --load .

# Publica o commit atual: imagem, migrações e troca do app (scripts/deploy.sh).
homolog-deploy:
	bash scripts/deploy.sh homolog

# Instala no servidor, como root, o script de deploy, o compose.yaml e o usuário kairo-deploy
# (deploy/install.sh). Com HOMOLOG_DEPLOY_PUBKEY=<arquivo .pub>, grava a chave do deploy
# automático. Rode de novo sempre que server-deploy.sh ou compose.yaml mudarem.
homolog-install:
	ssh $(HOMOLOG_HOST) 'rm -rf /root/kairo-homolog-install && mkdir -m 700 /root/kairo-homolog-install'
	scp -q deploy/install.sh deploy/server-deploy.sh deploy/homolog/compose.yaml $(HOMOLOG_HOST):/root/kairo-homolog-install/
	$(if $(HOMOLOG_DEPLOY_PUBKEY),scp -q $(HOMOLOG_DEPLOY_PUBKEY) $(HOMOLOG_HOST):/root/kairo-homolog-install/deploy.pub)
	ssh $(HOMOLOG_HOST) 'bash /root/kairo-homolog-install/install.sh homolog $(if $(HOMOLOG_DEPLOY_PUBKEY),/root/kairo-homolog-install/deploy.pub); status=$$?; rm -rf /root/kairo-homolog-install; exit $$status'

# Cria o usuário único da homologação ou redefine a senha dele (pede a senha sem mostrar).
homolog-user-create:
	@test -n "$(EMAIL)" || { echo "Informe o e-mail: make homolog-user-create EMAIL=<e-mail>"; exit 1; }
	ssh -t $(HOMOLOG_HOST) 'cd $(HOMOLOG_DIR) && docker compose run --rm -it -e EMAIL="$(EMAIL)" -e NAME="$(NAME)" app node tools/create-user.mjs'

# Erros recentes da homologação, agrupados (ADR 0008). Lê por SSH, como root, o log do
# container e agrupa nesta máquina. O log é lido inteiro antes de agrupar, para uma falha
# do SSH ou do container sair como erro, e não como "nenhum erro".
# O `docker logs --since` não aceita dias: `SINCE=2d` vira `48h` antes do SSH.
SINCE ?= 24h
homolog-logs:
	@echo "$(SINCE)" | grep -Eq '^[1-9][0-9]*[smhd]$$' || { echo "SINCE inválido: use um número sem zero à esquerda seguido de s, m, h ou d (ex.: SINCE=6h)."; exit 1; }
	@since="$(SINCE)"; case "$$since" in *d) since="$$(( $${since%d} * 24 ))h";; esac; \
	log=$$(ssh $(HOMOLOG_HOST) "docker inspect kairo-homolog-app >/dev/null && docker logs --timestamps --since $$since kairo-homolog-app 2>&1") \
		|| { [ -z "$$log" ] || printf '%s\n' "$$log" | tail -n 5; echo "Não foi possível ler o log do kairo-homolog-app em $(HOMOLOG_HOST)."; exit 1; }; \
	printf '%s\n' "$$log" | pnpm exec tsx scripts/homolog-logs.ts --since $(SINCE)

# Produção no mesmo servidor, em /opt/kairo-prod, com o mesmo desenho da homologação (ADR 0019).
# Só sai da máquina do usuário: `make prod-deploy` publica origin/main depois de uma confirmação.
# Não existe deploy automático nem usuário de deploy para ela.
PROD_HOST ?= root@n8n
PROD_DIR ?= /opt/kairo-prod
export PROD_HOST PROD_DIR

# Instala no servidor, como root, o script de deploy, o compose.yaml de produção, o backup
# diário e o timer do systemd (deploy/install.sh prod). Idempotente: rode de novo quando
# deploy/server-deploy.sh, deploy/prod/compose.yaml ou deploy/prod/backup.sh mudarem.
prod-install:
	ssh $(PROD_HOST) 'rm -rf /root/kairo-prod-install && mkdir -m 700 /root/kairo-prod-install'
	scp -q deploy/install.sh deploy/server-deploy.sh deploy/prod/compose.yaml deploy/prod/backup.sh deploy/prod/kairo-prod-backup.service deploy/prod/kairo-prod-backup.timer $(PROD_HOST):/root/kairo-prod-install/
	ssh $(PROD_HOST) 'bash /root/kairo-prod-install/install.sh prod; status=$$?; rm -rf /root/kairo-prod-install; exit $$status'

# Publica o commit de origin/main em produção, com confirmação (scripts/deploy.sh prod).
prod-deploy:
	bash scripts/deploy.sh prod

# Cria o usuário único da produção ou redefine a senha dele (pede a senha sem mostrar).
prod-user-create:
	@test -n "$(EMAIL)" || { echo "Informe o e-mail: make prod-user-create EMAIL=<e-mail>"; exit 1; }
	ssh -t $(PROD_HOST) 'cd $(PROD_DIR) && docker compose run --rm -it -e EMAIL="$(EMAIL)" -e NAME="$(NAME)" app node tools/create-user.mjs'

# Status e teste de restauração do backup da produção, rodados no servidor (scripts em deploy/prod/backup.sh).
prod-backup-status:
	ssh $(PROD_HOST) '/usr/local/lib/kairo-prod/backup.sh status'

prod-backup-verify:
	ssh $(PROD_HOST) '/usr/local/lib/kairo-prod/backup.sh verify'

# Testa o backup.sh contra um Postgres 18 descartável, na máquina local (precisa do Docker).
backup-test:
	bash scripts/test-backup.sh
