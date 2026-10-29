.PHONY: install dev lint format test e2e db-up db-down db-migrate db-generate user-create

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

# Placeholder: falha de propósito até o Playwright entrar, para não dar falso verde.
e2e:
	@echo "Playwright ainda não configurado: veja o fatiamento em docs/prd.md"
	@exit 1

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
