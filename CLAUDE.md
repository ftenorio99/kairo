# CLAUDE.md

Regras deste projeto para o Claude Code. O fluxo segue a Fábrica nativa do Claude Code (plugin `fabrica-cc`, repositório `fabrica-claude-code`); ajustes específicos do projeto ficam na seção "Projeto", no fim do arquivo.

## Fluxo da fábrica

Toda tarefa segue o mesmo loop. O ciclo completo tem duas aprovações humanas, a spec antes de qualquer código e o PR antes do merge; a trilha leve, para issue clara e não sensível, tem só a do PR. As etapas são as skills do plugin `fabrica-cc`; `/fabrica-cc:status <nº>` mostra em que ponto a issue está e o próximo passo.

1. Issue com a label `agente` → `/fabrica-cc:triagem <nº>`. Se faltar informação: perguntas na issue + `precisa-info`. Numa issue `P` ou `M` clara e não sensível, a triagem publica uma spec curta e aplica `trilha-leve`, e o fluxo segue direto para o passo 4.
2. `/fabrica-cc:spec <nº>`: a spec, com critérios de aceite, vai num comentário da issue que começa com `<!-- fabrica-cc:spec -->` → `spec-pronta`.
3. O usuário aplica `spec-aprovada`. Sem essa label, aplicada pelo usuário depois da última versão da spec, não escreva código para a issue. A exceção é a trilha leve: com `trilha-leve` aplicada pela triagem, a spec curta libera a implementação sem `spec-aprovada` (ADR 0018 da Fábrica).
4. `/fabrica-cc:implementar <nº>`: o subagente `implementador` trabalha numa worktree própria, escreve o teste de cada critério e roda `make lint` e os testes que o sandbox permite. Testes que precisam de Docker (`make test` com banco, `make e2e`) ficam com o CI do PR. Falhou duas vezes → pare e reporte na issue com `escalonado`.
5. `/fabrica-cc:revisar <nº>`: um revisor novo a cada rodada, contra a spec (na trilha leve, sem revisor) → PR com `Fixes #<nº>` e evidência por critério → CI verde → `pronto-revisao`.
6. O usuário revisa e aprova o merge.

O agente fala com o GitHub pela identidade do GitHub App da Fábrica: `fabrica-cc-gh` no lugar de `gh` e `fabrica-cc-git` para `push`, `fetch` e `pull`. Não use as skills `/fabrica:*` da Fábrica anterior neste repositório: as duas gerações usam as mesmas labels.

Documentos: `docs/prd.md` (produto) e `docs/adr/` (decisões de arquitetura). As specs ficam nos comentários das issues; `specs/` guarda as specs da Fábrica anterior.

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
