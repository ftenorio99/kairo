# ADR 0008: Log de erros em JSON, uma linha por erro, no stderr do container

**Status:** aceito · **Data:** 2026-11-05 · **Origem:** issue #45

## Contexto

O PRD quer que os erros da homologação voltem como issues (Mudanças de 2026-11-04). Na triagem da #38, o usuário escolheu ler o log por SSH, sobre os logs do container, com os erros em JSON numa linha. O ADR 0007 já fixa o driver `json-file` com rotação (10 MB × 3) em todos os containers. A produção (#9) vai seguir o mesmo caminho, então o formato da linha vale além da homologação.

## Decisão

- Todo erro do servidor sai com `logError(event, error, extra)` (`src/lib/log/log-error.ts`), que escreve no stderr uma linha JSON com `ts`, `level: "error"`, `event`, `name`, `message`, `stack` e campos de contexto.
- Os erros de requisição chegam pelo `onRequestError` do `src/instrumentation.ts`, com o evento `request.error`.
- A linha nunca traz cabeçalhos, cookies, query string nem corpo da requisição.
- A leitura é pelo `docker logs` do container, agrupada na máquina de quem consulta (`make homolog-logs`).

## Alternativas consideradas

| Alternativa                               | Por que não                                                                           |
| ----------------------------------------- | ------------------------------------------------------------------------------------- |
| Biblioteca de log (`pino`)                | Dependência e transporte próprio para um único nível e um único formato.              |
| Arquivo de log num volume                 | Pede rotação própria, e o Docker já guarda e gira o stdout e o stderr.                |
| Serviço de erros (GlitchTip, Sentry)      | Fora da escolha da #38 (opção _a_); seria mais um serviço num servidor com pouca RAM. |
| `try/catch` com log em cada action e rota | Esquece casos e repete código; o `onRequestError` cobre tudo num ponto.               |

## Consequências

- Erro novo tratado pelo código usa o `logError` com um `event` próprio, em vez de `console.error`.
- O histórico alcança só o que a rotação e o último deploy deixam no container.
- A produção (#9) reaproveita o formato e o agrupamento. Um serviço de erros, se vier depois, pode ler as mesmas linhas.
- Um campo novo de contexto não pode trazer dado de requisição sem passar por esta regra.

## Atualização (2026-11-05, #59)

**Exceção: os erros do `proxy`.** Com o `proxy` em Node, o Next 16.4.3 não repassa os erros dele ao `onRequestError`. O template do `proxy` chama o `edgeInstrumentationOnRequestError`, que só acha o módulo de instrumentação no runtime edge. Isso foi confirmado num build de produção, e a 16.4.5 tem o mesmo código. Por isso:

- o `proxy` (`src/proxy.ts`) grava o próprio erro como `request.error`, com `routePath: "/proxy"` e `routeType: "proxy"`, e relança o erro;
- o `onRequestError` ignora `routeType: "proxy"`, para a linha não sair em dobro se uma versão futura do Next passar a repassar esses erros;
- as duas linhas são montadas pelo `logRequestError` (`src/lib/log/log-request-error.ts`), que corta a query num lugar só.

**Quando revisitar:** se o Next passar a chamar o `onRequestError` para o `proxy` em Node, o `try/catch` do `proxy` e o filtro do `onRequestError` podem sair juntos.

## Atualização (2026-11-06, #60)

**Os valores das queries ficam fora do log.** O erro de query do Drizzle (`DrizzleQueryError`) põe a SQL e os valores na mensagem, numa linha `params: …`. Com o banco fora do ar, o token da sessão chegava ao log por três caminhos. Agora:

- **Na linha JSON do kairo:** o `logError` passa a `message` e a `stack` pelo `redactQueryParams` (`src/lib/log/redact.ts`), que troca o que vem depois do `params:` por `<omitidos>`, até a primeira linha de stack ou o fim do texto: um valor pode ter quebras de linha, como a descrição de uma tarefa. A SQL usa `$1`, `$2`… e continua no log.
- **No Better Auth:** os erros saem pelo `authLogger` (`src/lib/auth/logger.ts`) como a linha `auth.error`, com o campo `authMessage`. Os avisos (`warn`) continuam em texto, sem os argumentos extras.
- **Na impressão do próprio Next:** o Next imprime o erro que não foi tratado com o `console.error`, que usa o `util.inspect`. Um gancho `util.inspect.custom` no protótipo do `DrizzleQueryError` (`src/db/redact-query-error.ts`, importado pelo `src/db/index.ts`) mostra o erro sem os valores, também quando ele é a `cause` de outro erro.

**Quando revisitar:** se o Drizzle deixar de pôr os valores na mensagem, ou se o log passar a ter avisos em JSON.
