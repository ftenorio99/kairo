# ADR 0005: Testes de ponta a ponta com Playwright contra o build de produção e banco próprio

**Status:** aceito · **Data:** 2026-10-29 · **Origem:** issue #19

## Contexto

O PRD fixa o Playwright para os testes de ponta a ponta, e o `CLAUDE.md` exige que o `make e2e` seja o jeito único de rodá-los. A partir da #11, cada funcionalidade com tela vai ganhar testes desse tipo, então o jeito de subir o app, preparar o banco e organizar os arquivos vale para todas as issues seguintes. O app depende de um Postgres real e de um usuário único criado por comando (ADR 0003), e o projeto já tem o banco `kairo` (desenvolvimento) e o `kairo_test` (Vitest).

## Decisão

Os testes ficam em `e2e/` e rodam no Chromium de desktop, com um worker, contra `next build` + `next start` na porta 3100, sem reaproveitar servidor já de pé. O app testado usa um banco próprio, `kairo_e2e` (`E2E_DATABASE_URL`), que um projeto `setup` do Playwright cria se faltar, migra, limpa e povoa com o usuário de teste antes de cada execução. No CI, os testes rodam num job `e2e` separado.

## Alternativas consideradas

| Alternativa                                 | Por que não                                                                                               |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Usar o `kairo_test`                         | O Vitest limpa as tabelas a cada arquivo; rodar `make test` e `make e2e` juntos quebraria os dois.        |
| Usar o `kairo` de desenvolvimento           | Cada execução apagaria os dados de uso real do dev.                                                       |
| Criar o banco no script de init do Postgres | Só roda na criação do volume; quem já tem o volume precisaria apagar os dados.                            |
| `next dev` no `webServer`                   | Sobe mais rápido, mas compila as páginas na primeira visita (timeouts) e se comporta diferente do deploy. |
| `reuseExistingServer` fora do CI            | Poderia reaproveitar um `make dev` ligado ao banco de desenvolvimento.                                    |
| Chromium, Firefox e WebKit                  | Triplica o tempo de CI sem tela que dependa de outro motor.                                               |

## Consequências

- Todo teste novo de ponta a ponta vai em `e2e/*.spec.ts` e parte do usuário de teste (`e2e/test-user.ts`), com o banco limpo no início da execução.
- Os testes não podem depender de ordem entre arquivos para ter dados: quem precisa de dados cria no próprio teste (pela tela ou por um setup próprio).
- Com um worker, a suíte cresce em tempo linear; paralelizar exigirá isolar dados por teste e será outra decisão.
- Cada `make e2e` faz um `next build`, que custa de 30 s a 1 min.
- O `.env` local precisa da `E2E_DATABASE_URL`, que já vem no `.env.example`.

## Atualizações

- **2026-10-30 (issue #22, proposta):** os testes passam a começar logados. Um projeto `auth`, que depende do `setup`, faz login uma vez pela tela e salva a sessão em `playwright/.auth/user.json` (fora do git), e o projeto `chromium` a usa. Quem precisa começar sem sessão faz `test.use({ storageState: { cookies: [], origins: [] } })`, como o `e2e/login.spec.ts`. Viewport de celular continua fora da config: cada arquivo que precisar dela usa `test.use({ viewport })` num `describe`, em vez de um projeto que rodaria a suíte inteira de novo. O motor continua sendo só o Chromium.
