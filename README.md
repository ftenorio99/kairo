# kairo

Agenda pessoal e lista de tarefas, projeto piloto da fábrica de software pessoal. Requisitos do produto em `docs/prd.md`.

## Como rodar

### Pré-requisitos

- Node.js 24 (a versão está em `.nvmrc`; com `fnm` ou `nvm`, rode `fnm use` ou `nvm use`)
- pnpm, habilitado pelo Corepack: `corepack enable` (a versão está no campo `packageManager` do `package.json`)
- `make`

### Instalação

```sh
make install
```

### Desenvolvimento

```sh
make dev
```

O app sobe em http://localhost:3000.

### Comandos

| Comando       | O que faz                                                                    |
| ------------- | ---------------------------------------------------------------------------- |
| `make lint`   | ESLint, checagem do Prettier e checagem de tipos (`tsc --noEmit`), em ordem. |
| `make format` | Aplica o Prettier em todo o projeto.                                         |
| `make test`   | Roda os testes unitários com o Vitest (uma vez, sem modo watch).             |
| `make e2e`    | Placeholder: falha até o Playwright ser configurado.                         |

O CI (GitHub Actions) roda `make lint` e `make test` em todo PR e em todo push na `main`.

### Interface

O estilo usa Tailwind CSS v4 e os componentes do [shadcn/ui](https://ui.shadcn.com). Para adicionar um componente:

```sh
pnpm dlx shadcn@latest add <componente>
```

Os componentes ficam em `src/components/ui/`.
