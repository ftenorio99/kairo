# SPEC-45: Log de erros da homologação: erros do app em log estruturado e um comando que lista os recentes, agrupados

**Issue:** #45 · **PRD:** base (item 26, M3) · **Classe:** implementacao-complexa · **Tamanho:** M
**Status:** aprovada · **Atualizada em:** 2026-11-05

## Contexto

O PRD trouxe a homologação para o M3 para fechar o loop da fábrica: a revisão de produto roda num ambiente real, e os erros voltam como issues (Mudanças de 2026-11-04). A #38 pôs o ambiente no ar e a #44 automatizou o deploy. Esta issue é a parte 3 da divisão da #38. Na triagem da #38 (resposta 4), o usuário escolheu um `make homolog-logs` por SSH, sobre os logs do container, com os erros em JSON numa linha. Abrir issue sozinho a partir de um erro ficou para depois. Hoje o app só tem um `console.error` solto (`src/db/health.ts`), e os erros de requisição saem no formato de texto do próprio Next, difíceis de filtrar.

## Objetivo

Todo erro do servidor do kairo sai no log do container como uma linha JSON, e um `make homolog-logs` mostra, da máquina do usuário, os erros recentes da homologação agrupados, com contagem e última ocorrência.

## Comportamento esperado

1. Um erro numa página, numa rota de API, numa server action ou no `proxy` chega ao `onRequestError` do Next. O kairo escreve uma linha JSON com o evento `request.error` no stderr do processo.
2. Um erro tratado pelo próprio código, como a falha do banco no `checkDatabase`, também sai como linha JSON, com um evento próprio (`db.health`).
3. O usuário roda `make homolog-logs` (opcional `SINCE=6h`, padrão `24h`). O comando lê por SSH os logs do `kairo-homolog-app` nesse período e mostra uma tabela, com um grupo por linha, em ordem de contagem.
4. Cada grupo mostra a contagem, a última ocorrência, o evento, a rota e a mensagem. Logo abaixo do grupo, a primeira linha da stack da ocorrência mais recente ajuda a achar o código.
5. As linhas que não são JSON do kairo, como as do próprio Next, ficam fora do agrupamento.

| Situação                                             | Resultado                                                                                                    |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Nenhum erro no período                               | `Nenhum erro desde <período>.` e saída `0`                                                                   |
| Mesmo erro em `/events/<id-1>` e `/events/<id-2>`    | Um grupo só: a rota é o arquivo da rota (`/events/[id]`), e UUIDs e números na mensagem viram `<id>` e `<n>` |
| Linha de log que não é JSON ou JSON sem `event`      | Ignorada, sem erro                                                                                           |
| SSH ou container fora do ar                          | Mensagem de erro clara e saída diferente de zero                                                             |
| Erro com objeto que não é `Error` (ex.: `throw "x"`) | Registrado com `name: "NonError"` e a mensagem `String(valor)`                                               |

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                        | Verificação              |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| CA1  | `logError(event, error, extra?)` escreve no stderr uma única linha JSON com `ts` (ISO 8601 UTC), `level: "error"`, `event`, `name`, `message`, `stack` e os campos de `extra`. A linha não tem quebras internas.                                                | unitário                 |
| CA2  | A stack fica limitada a 20 linhas e a mensagem a 1.000 caracteres. Um valor que não é `Error` vira `name: "NonError"`, com `message: String(valor)` e sem `stack`.                                                                                              | unitário                 |
| CA3  | O `onRequestError` de `src/instrumentation.ts` registra `event: "request.error"` com `method`, `path` (sem a query string), `routePath`, `routeType` e `digest`, quando houver. Nunca grava cabeçalhos, cookies, query string nem corpo da requisição.          | unitário                 |
| CA4  | O `checkDatabase` passa a registrar a falha com `logError("db.health", …)`, e o `/api/health` continua respondendo como hoje.                                                                                                                                   | unitário (db)            |
| CA5  | `groupErrors(lines)` agrupa por `event` + `routePath` (ou `path`, sem `routePath`) + mensagem normalizada, com UUIDs trocados por `<id>` e sequências de dígitos por `<n>`, e ordena por contagem decrescente e depois pela última ocorrência.                  | unitário                 |
| CA6  | `groupErrors` ignora linhas que não são JSON, JSON sem `event` ou com `level` diferente de `error`, e aceita o prefixo de horário do `docker logs --timestamps`.                                                                                                | unitário                 |
| CA7  | `make homolog-logs [SINCE=<duração>]` mostra a tabela dos grupos da homologação ou `Nenhum erro desde <duração>.`. Com o SSH ou o container fora do ar, sai com erro e mensagem.                                                                                | manual                   |
| CA8  | Na homologação, com o `kairo-homolog-db` parado por alguns segundos, uma chamada a `/api/health` e uma página carregada geram erros que aparecem no `make homolog-logs` como grupos `db.health` e `request.error`. Com o banco de volta, o app segue `healthy`. | manual                   |
| CA9  | No `make dev`, um erro de página aparece no terminal como a mesma linha JSON (o Next continua mostrando a própria mensagem, além dela).                                                                                                                         | manual                   |
| CA10 | O README, na seção "Homologação", explica o `make homolog-logs`, o `SINCE`, o formato da linha e o limite do histórico (rotação de 30 MB e container recriado a cada deploy).                                                                                   | inspeção                 |
| CA11 | `make lint` e `make test` continuam verdes.                                                                                                                                                                                                                     | `make lint`, `make test` |

## Fora de escopo

- Abrir issue sozinho a partir de um erro: o comando só lista, e a issue é aberta por você ou por um agente.
- Erros do navegador (componentes cliente, `error.tsx`): só o servidor entra.
- Log de acesso ou de requisições que deram certo, e níveis `info` e `warn`.
- Serviço de erros externo (GlitchTip, Sentry) e o stack de monitoramento do servidor (Prometheus, Grafana).
- Mudanças no usuário `kairo-deploy`, no `server-deploy.sh` e no `compose.yaml`: o comando roda como `root` pela Tailscale.
- A produção (#9), que vai reaproveitar o mesmo formato.

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/log/log-error.ts` (novo): `logError(event: string, error: unknown, extra?: Record<string, string | number | undefined>)`. Monta o objeto do CA1 e do CA2 e escreve com `process.stderr.write(JSON.stringify(entry) + "\n")`. Os campos de `extra` com `undefined` ficam fora. Não importa nada do Node além do `process`, para rodar também no runtime do `proxy`.
- `src/lib/log/log-error.test.ts` (novo): CA1 e CA2, com `vi.spyOn(process.stderr, "write")` e `vi.useFakeTimers` para o `ts`.
- `src/instrumentation.ts` (novo): exporta só `onRequestError(error, request, context)`, que chama `logError("request.error", error, { method, path, routePath, routeType, digest })`. O `path` perde tudo a partir do `?`. Sem `register`, porque não há nada a inicializar.
- `src/instrumentation.test.ts` (novo): CA3, chamando o `onRequestError` com um `request` que traz cabeçalho `cookie` e query string e conferindo que eles não aparecem na linha.
- `src/db/health.ts`: troca o `console.error` por `logError("db.health", error)` (CA4). O `src/db/health.db.test.ts` ganha o caso de falha, com o logger espionado, e o `src/app/api/health/route.test.ts` continua passando sem mudança.
- `src/lib/log/group-errors.ts` (novo): `groupErrors(lines: string[]): ErrorGroup[]`, função pura do CA5 e do CA6, e `formatGroups(groups, since): string`, que monta a tabela de texto.
  - `ErrorGroup`: `{ event, route, message, count, lastTs, firstStackLine }`.
  - O prefixo do `docker logs --timestamps` (`2026-11-05T10:00:00.123456789Z `) é descartado antes do `JSON.parse`; o horário usado é o `ts` da linha.
- `src/lib/log/group-errors.test.ts` (novo): CA5 e CA6.
- `scripts/homolog-logs.ts` (novo), rodado na máquina do usuário com `tsx`: lê o stdin, chama `groupErrors` e `formatGroups` e imprime. Ele não roda no servidor, então não entra no esbuild do `Dockerfile`.
- `Makefile`: alvo `homolog-logs`, com `SINCE ?= 24h`. Ele roda `ssh $(HOMOLOG_HOST) 'docker logs --timestamps --since $(SINCE) kairo-homolog-app' 2>&1 | pnpm exec tsx scripts/homolog-logs.ts --since $(SINCE)`, com `set -o pipefail` para que uma falha do SSH vire erro (CA7). O `SINCE` é validado contra `^[0-9]+[smhd]$` antes do SSH.
- `README.md`: o alvo novo na tabela da seção "Homologação" e um parágrafo "Log de erros" (CA10).
- `docs/adr/0008-log-de-erros-em-json.md` (novo, proposto): o formato da linha e o caminho pelo stdout/stderr do container.

**Dados:** nenhum.

**Interfaces:**

- **Linha de log:**
  ```json
  {
    "ts": "2026-11-05T10:00:00.000Z",
    "level": "error",
    "event": "request.error",
    "name": "Error",
    "message": "…",
    "stack": "…",
    "method": "GET",
    "path": "/events/3f2…",
    "routePath": "/events/[id]",
    "routeType": "render",
    "digest": "123"
  }
  ```
- **Comando:** `make homolog-logs [SINCE=24h] [HOMOLOG_HOST=root@n8n]`.
- **Saída:**
  ```
  Erros desde 24h (3 grupos, 7 ocorrências)
  QTD  ÚLTIMA (UTC)          EVENTO         ROTA           MENSAGEM
    4  2026-11-05 10:02:11   request.error  /events/[id]   Evento <id> não encontrado
       at getEvent (src/lib/events/queries.ts:42:11)
  ```

**Decisões:**

- **Logger próprio de uma função, sem biblioteca.** Só há um nível e um formato, e o `JSON.stringify` basta. Alternativa descartada: `pino`, que traz dependência e transporte próprio para um problema de 30 linhas e complica o bundle do `proxy`.
- **Captura pelo `onRequestError` do `instrumentation.ts`.** É o gancho oficial do Next 16 para os erros de render, rota, action e proxy, num ponto só. Alternativa descartada: `try/catch` em cada action e rota, que esquece casos e repete código.
- **stderr do processo, lido com `docker logs`.** O Docker já guarda e gira o log (ADR 0007), sem arquivo nem volume novo. Alternativa descartada: arquivo de log num volume, que pede rotação própria.
- **Agrupamento na máquina do usuário, em TypeScript.** A lógica fica testável com o Vitest e não exige nada instalado no servidor. Alternativa descartada: `jq` no servidor, que não é testável no CI e não normaliza as mensagens.
- **`routePath` como rota do grupo.** É o arquivo da rota (`/events/[id]`), então URLs com IDs diferentes caem no mesmo grupo. Alternativa descartada: o `path` da URL, que separaria cada evento num grupo.
- **SSH como `root@n8n`, igual ao deploy manual.** Não mexe no comando forçado do `kairo-deploy`, que continua só com `deploy` e `version` (ADR 0007). Alternativa descartada: um comando `logs` no `server-deploy.sh`, que abriria leitura do log para a chave do CI sem necessidade.

**Fontes da documentação:**

- Next.js 16.4.3 (`instrumentation.ts`, `onRequestError`, pasta `src`) — `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md`.
- Docker `docker logs --since --timestamps` — não verificada.

**ADR:** `docs/adr/0008-log-de-erros-em-json.md` (proposto).

## Testes

- **Unitários (`make test`):**
  - `src/lib/log/log-error.test.ts`: CA1 e CA2;
  - `src/instrumentation.test.ts`: CA3;
  - `src/db/health.db.test.ts` e `src/app/api/health/route.test.ts`: CA4;
  - `src/lib/log/group-errors.test.ts`: CA5 e CA6, com um log de exemplo que mistura linhas do Next, JSON sem `event`, prefixos do `--timestamps` e dois erros da mesma rota com IDs diferentes.
- **Ponta a ponta:** nenhum novo. O e2e não lê o stderr do servidor.
- **Manuais:**
  1. Local: CA9, forçando um erro numa página e conferindo a linha no terminal do `make dev`. Descarte a mudança depois.
  2. Homologação, depois do deploy do PR: CA7, com e sem erros no período, e com `HOMOLOG_HOST` errado.
  3. Homologação: CA8, com `docker stop kairo-homolog-db`, `curl` em `/api/health` e uma página com a Access List, `docker start kairo-homolog-db` e `make homolog-logs SINCE=10m`.

## Riscos e dúvidas

- **Histórico curto:** a rotação de 10 MB × 3 e o container recriado a cada deploy limitam o que o `make homolog-logs` alcança. Para erros recentes isso basta, e o README deixa o limite claro.
- **Dados no log:** a mensagem e a stack podem citar conteúdo de tarefas e eventos. Na homologação há só dados de teste; o formato já evita cabeçalhos, cookies, query e corpo, para servir à produção (#9).
- **Linha duplicada no terminal:** o Next continua imprimindo o próprio erro, além da linha JSON. Isso é aceito, porque o agrupamento ignora as linhas do Next.
- **CA8 mexe no banco da homologação:** parar o `kairo-homolog-db` por alguns segundos derruba o app nesse intervalo. Só há dados de teste, e o `restart: unless-stopped` não interfere num `docker stop` manual.

## Histórico

- 2026-11-05: criação.
- 2026-11-05: aprovada.
