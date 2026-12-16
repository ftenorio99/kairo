.PHONY: install dev lint format test e2e screenshots db-up db-down db-migrate db-generate user-create vapid-keys release-images prod-stack-check prod-user-create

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


# Produção no servidor n8n, em /opt/kairo-prod, no padrão do stoa (ADR 0021). Instalar, publicar
# e voltar são feitos pelo `app-publish kairo-prod install|deploy|rollback|version`, do repositório
# stoa; a troca para o padrão está em docs/producao-stoa.md. Daqui só saem a imagem, a checagem da
# pilha e a operação do dia a dia.
PROD_HOST ?= root@n8n
export PROD_HOST

# Gera kairo-prod:<TAG> para linux/arm64, a imagem que o app-publish envia (IMAGES do app.conf).
# Sem emulação: o next build roda na plataforma desta máquina. Precisa do docker buildx.
release-images:
	@echo "$(TAG)" | grep -Eq '^[0-9a-f]{7,40}$$' || { echo "TAG inválida: use o SHA do commit (make release-images TAG=<sha>)."; exit 1; }
	docker buildx build --platform linux/arm64 -t kairo-prod:$(TAG) --load .

# Confere deploy/prod/ contra as regras do stoa, com valores falsos e o perfil deploy (CI).
prod-stack-check:
	COMPOSE_PROJECT_NAME=kairo-prod APP_TAG=0123456789ab POSTGRES_PASSWORD=x BETTER_AUTH_SECRET=x \
		BETTER_AUTH_URL=https://exemplo.invalid VAPID_PUBLIC_KEY= VAPID_PRIVATE_KEY= VAPID_SUBJECT= \
		OPENROUTER_API_KEY= OPENROUTER_MODEL= \
		docker compose -f deploy/prod/compose.yaml --env-file /dev/null --profile deploy config --format json \
		| pnpm exec tsx scripts/check-prod-stack.ts

# Cria o usuário único da produção ou redefine a senha dele (pede a senha sem mostrar).
# Pelo app-deploy, que põe a versão registrada no compose.yaml.
prod-user-create:
	@test -n "$(EMAIL)" || { echo "Informe o e-mail: make prod-user-create EMAIL=<e-mail>"; exit 1; }
	ssh -t $(PROD_HOST) 'app-deploy kairo-prod compose run --rm -it -e EMAIL="$(EMAIL)" -e NAME="$(NAME)" app node tools/create-user.mjs'
