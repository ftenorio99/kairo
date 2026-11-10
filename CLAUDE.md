# CLAUDE.md

Regras deste projeto para o Claude Code. Base mantida no repositório `fabrica` (`templates/CLAUDE.md`); ajustes específicos do projeto ficam na seção "Projeto", no fim do arquivo.

## Fluxo da fábrica

Toda tarefa segue o mesmo loop, com duas aprovações humanas: a spec antes de qualquer código e o PR antes do merge.

1. Issue com a label `agente` → triagem (`/fabrica:triagem`). Se faltar informação: perguntas na issue + `precisa-info`.
2. Spec em `specs/SPEC-<nº>.md` com critérios de aceite (`/fabrica:spec`) → `spec-pronta`.
3. O usuário aplica `spec-aprovada`. Sem essa label, não escreva código para a issue.
4. Implementação (`/fabrica:implementar`) com `make test` e `make lint` verdes. Falhou duas vezes → pare e reporte na issue.
5. Revisão automática contra a spec (`/fabrica:revisar`) → PR com `Fixes #<nº>` → `pronto-revisao`.
6. O usuário revisa e aprova o merge.

Documentos: `docs/prd.md` (produto), `specs/` (uma spec por issue), `docs/adr/` (decisões de arquitetura).

## Idioma

- Código em **inglês**: nomes de variáveis, funções, classes, arquivos e pastas.
- Em **português**: comentários, documentação, issues, specs, PRs e descrições de commit.

## Git e GitHub

- A `main` nunca recebe commit ou push direto; toda mudança entra por PR a partir de uma branch da `main` atualizada.
- Branches: `<tipo>/<nº-da-issue>-<descricao-curta>`, em minúsculas e com hífens (ex.: `feat/12-tela-login`). Sem issue, omita o número.
- Todo `feat` e `fix` começa por uma issue. `chore`, `docs` e `style` pequenos podem ir sem issue.
- Commits no padrão Conventional Commits, prefixo em inglês e descrição em português, no imperativo, minúsculas e sem ponto final: `feat: adiciona tela de login`.
- Tipos: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`, `build`, `ci`, `perf`.
- O título do PR segue o mesmo padrão (vira a mensagem do squash). Merge com squash, apagando a branch, só depois da confirmação do usuário.

## Segredos

- Nunca commitar credenciais, tokens ou `.env`. Versione um `.env.example` sem valores reais.
- `.env`, `.env.local`, `.env.development` e `.env.test` só têm valores de dev ou de homologação: o agente os lê. Os segredos de produção ficam no provedor (os secrets do deploy, o `.env` do servidor), nunca na máquina.
- Os hosts e os literais de produção ficam listados em `.fabrica/producao.txt`. As etapas de agente não rodam comando que os cite, e o sandbox bloqueia os hosts na rede.
- Antes de cada commit, revise o que está em stage (`git diff --staged`).

## Projeto

kairo: agenda pessoal e lista de tarefas, projeto piloto da fábrica. Requisitos do produto em `docs/prd.md`.

### Stack

- Next.js 16 (App Router) + TypeScript. A API mudou em relação a versões anteriores: antes de escrever código de Next, siga o `AGENTS.md` e leia o guia correspondente em `node_modules/next/dist/docs/`.
- PostgreSQL + Drizzle
- Testes: Vitest (unitários) e Playwright (ponta a ponta e prints)
- Lint e formatação: ESLint + Prettier, rodando no CI
- Deploy: Docker no Hetzner, com preview por PR em subdomínio
- `Makefile` com `make test`, `make lint` e `make e2e`: é o jeito único de testar o projeto

### Critérios para o produto

O PRD deve respeitar estes critérios; avise quando uma escolha contrariar algum.

- Sem dados sensíveis reais (nada de saúde ou pagamento) durante o piloto.
- Funcionalidades pequenas e independentes, que virem issues de 1 a 2 dias de trabalho humano.
- Mistura de tarefas simples e complexas (UI, CRUD, autenticação, integrações), para exercitar o roteamento de modelos mais tarde.
- Algo que o usuário use de verdade, para a revisão de produto ter critério.
- MVP que caiba em 4 a 6 semanas.
