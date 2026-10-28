.PHONY: install dev lint format test e2e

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

test:
	pnpm test

# Placeholder: falha de propósito até o Playwright entrar, para não dar falso verde.
e2e:
	@echo "Playwright ainda não configurado: veja o fatiamento em docs/prd.md"
	@exit 1
