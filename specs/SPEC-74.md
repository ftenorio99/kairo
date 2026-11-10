# SPEC-74: Linguagem natural na captura rápida

**Issue:** #74 · **PRD:** F14 (item 23 do fatiamento, M7) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-10

## Contexto

A F14 do PRD pede: "Na captura rápida, interpretar frases como 'dentista amanhã 15h' e preencher título, data, hora e tipo (evento ou tarefa) usando IA via API. O usuário confirma antes de salvar." As restrições do PRD dizem que "só o texto digitado na captura rápida é enviado, com teto de custo mensal", e os riscos pedem a "volta para o formulário normal se a IA falhar". A captura rápida da F13 (SPEC-71, `src/components/quick-capture.tsx`) já cria uma tarefa só com o título, na caixa de entrada. Na triagem, o usuário fixou o teto em US$ 1 por mês.

## Objetivo

Uma frase digitada na captura rápida vira uma tarefa ou um evento com título, data e hora, que o usuário confere e confirma antes de salvar. Sem a IA, por qualquer motivo, a captura continua salvando a frase como tarefa na caixa de entrada.

## Comportamento esperado

**Fluxo com a IA disponível:**

1. O usuário digita "dentista amanhã 15h" e aperta Enter (ou "Adicionar"). A validação do título da F13 vale antes de tudo: vazio ou com mais de 200 caracteres mostra o erro de hoje, sem chamar a IA.
2. O botão vira "Interpretando…", desabilitado, e um segundo Enter não manda outro pedido.
3. O servidor manda ao modelo só a frase e a data de hoje em America/Sao_Paulo (com o dia da semana). Nenhum outro dado da conta vai junto.
4. Com uma resposta válida, abaixo do campo aparece um painel de confirmação (`role="group"`, nome "Confirmar captura") com o tipo, o título e o quando, e os botões "Salvar" e "Cancelar". Nada foi gravado ainda.
5. "Salvar" grava pela action de sempre (`createTask` ou `createEvent`), limpa o campo, fecha o painel e mostra "Tarefa adicionada." ou "Evento adicionado." no `role="status"`.
6. "Cancelar", ou Esc com o foco no painel, fecha o painel sem gravar e devolve o foco ao campo, com a frase intacta para editar.
7. Editar a frase com o painel aberto fecha o painel: a interpretação era da frase anterior.

**Do que o modelo devolve para o que é gravado:**

| Resposta do modelo                | Gravado                                                                    | O painel mostra                                |
| --------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------- |
| tarefa sem data                   | tarefa com o título, sem lista e sem data (caixa de entrada)               | "Tarefa · Título · sem data"                   |
| tarefa com data, sem hora         | tarefa com `dueDate`                                                       | "Tarefa · Título · ter., 10 nov."              |
| tarefa com data e hora            | tarefa com `dueDate` e `dueTime`                                           | "Tarefa · Título · ter., 10 nov., 15:00"       |
| evento com data, sem hora         | evento de dia inteiro, início e fim na data (ADR 0006)                     | "Evento · Título · ter., 10 nov., dia inteiro" |
| evento com data e hora            | evento de `startTime` a `startTime` + 1 hora, como no formulário de evento | "Evento · Título · ter., 10 nov., 15:00–16:00" |
| evento com hora a partir de 23:00 | o fim passa para o dia seguinte (ex.: 23:30 → 00:30 de `date` + 1)         | "… 23:30–00:30 (dia seguinte)"                 |
| evento sem data                   | resposta inválida: segue a tabela de falhas                                | —                                              |
| hora sem data, em qualquer tipo   | resposta inválida: segue a tabela de falhas                                | —                                              |
| data no passado (ex.: "ontem")    | aceita como veio; o usuário vê a data no painel antes de salvar            | a data                                         |

- O título é o que o modelo devolveu, aparado, e segue as regras de `taskTitle` (1 a 200 caracteres). Fora disso, a resposta é inválida.
- A data é `AAAA-MM-DD` válida (`z.iso.date`), e a hora é `HH:MM` de 00:00 a 23:59. Qualquer outro formato torna a resposta inválida.
- Nada de lista, descrição, local, lembrete ou repetição vem do modelo: a gravação manda só os campos da tabela.

**Falhas: a captura volta à F13.** Em todos estes casos, a frase é gravada na hora como título de uma tarefa na caixa de entrada (`createTask({ title })`), sem painel de confirmação, e o `role="status"` mostra "Não deu para interpretar a frase: ela foi salva como tarefa na caixa de entrada.":

| Situação                                                          | Chama o modelo? | Registra gasto? | Log                  |
| ----------------------------------------------------------------- | --------------- | --------------- | -------------------- |
| `OPENROUTER_API_KEY` ausente ou vazia                             | não             | não             | nenhum               |
| Teto do mês atingido (gasto do mês ≥ US$ 1,00)                    | não             | não             | nenhum               |
| Resposta HTTP fora de 2xx, ou erro de rede                        | sim             | não             | `capture.ai_failed`  |
| Sem resposta em 8 segundos (o pedido é abortado)                  | sim             | não             | `capture.ai_failed`  |
| Resposta 2xx, mas o conteúdo não é JSON ou não passa na validação | sim             | sim             | `capture.ai_invalid` |

- Se a gravação da tarefa de volta também falhar, vale o erro da F13 ("Não foi possível adicionar a tarefa."), no `role="alert"`, com a frase mantida no campo.
- O log nunca inclui a frase digitada nem a resposta do modelo: só o evento, o status HTTP ou o nome do erro de validação.

**Teto de custo:**

- Cada resposta 2xx registra o custo numa linha nova da tabela `ai_usage`. O custo é o `usage.cost` da resposta, em dólares. Sem `usage.cost` numérico e não negativo, registra US$ 0,01, uma estimativa acima do custo real de uma frase curta.
- O gasto do mês é a soma das linhas com `created_at` a partir da 00:00 do dia 1 do mês corrente em America/Sao_Paulo. O mês anterior não conta.
- O limite é inclusivo: com o gasto em exatamente US$ 1,00, o teto já está atingido. Abaixo disso, a chamada acontece, mesmo que o custo dela passe do teto. A partir daí as chamadas param até o mês seguinte.
- O teto é do servidor, não do usuário: a chave da API é uma só.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                                                                                | Verificação                                                                                 |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| CA1  | `buildCaptureRequest(text, now)` monta o corpo do `POST /chat/completions` com o modelo de `OPENROUTER_MODEL` (padrão `deepseek/deepseek-v4.1-flash-1017`), `response_format` `json_schema` estrito e duas mensagens: o prompt fixo do sistema e uma do usuário que contém só a frase e a data de hoje em America/Sao_Paulo com o dia da semana. Para `now` = 2026-11-10T02:30Z, a data é `2026-11-09` (segunda-feira). | unitário (`src/lib/capture/openrouter.test.ts`)                                             |
| CA2  | `parseInterpretation` aceita as respostas válidas da tabela e rejeita: evento sem data, hora sem data, data inválida (`2026-02-30`), hora inválida (`24:00`, `9h`), título vazio ou com mais de 200 caracteres, tipo diferente de `task` e `event`, e conteúdo que não é JSON.                                                                                                                                          | unitário (`src/lib/capture/interpretation.test.ts`)                                         |
| CA3  | `toEventInput` grava o evento com hora de início como início + 1 hora; com início às 23:30 em 2026-11-10, o fim é 00:30 de 2026-11-11; sem hora, é de dia inteiro com início e fim na data. `toTaskInput` grava só título, `dueDate` e `dueTime`. Os dois resultados passam em `createEventInput` e `createTaskInput`.                                                                                                  | unitário (`src/lib/capture/interpretation.test.ts`)                                         |
| CA4  | `interpretCapture` devolve a falha sem chamar o `fetch` quando `OPENROUTER_API_KEY` está ausente ou vazia, e devolve a falha com o log `capture.ai_failed` em resposta 500, em erro de rede e quando o pedido passa de 8 segundos (timers simulados). O log não contém a frase.                                                                                                                                         | unitário (`src/lib/capture/interpret.test.ts`, com `fetch` simulado)                        |
| CA5  | Com uma resposta 2xx, `interpretCapture` grava uma linha em `ai_usage` com o `usage.cost` da resposta; sem `usage.cost`, grava 0,01. Uma resposta 2xx inválida também grava o custo e devolve a falha com o log `capture.ai_invalid`.                                                                                                                                                                                   | unitário com banco (`src/lib/capture/usage.db.test.ts`)                                     |
| CA6  | `monthlySpend(now)` soma só as linhas do mês corrente em America/Sao_Paulo: uma linha em 2026-11-01T02:59Z (31/10, 23:59 em São Paulo) fica fora do gasto de novembro, e uma em 2026-11-01T03:00Z entra. Com o gasto em 0,99, `interpretCapture` chama o modelo; em 1,00 ou mais, devolve a falha sem chamar o `fetch`.                                                                                                 | unitário com banco (`src/lib/capture/usage.db.test.ts`)                                     |
| CA7  | A action `interpretCapture` exige sessão, como as outras actions, e devolve só `{ ok: true, data }` com a interpretação ou `{ ok: false }`, sem detalhe do erro.                                                                                                                                                                                                                                                        | unitário (`src/app/actions/capture.test.ts`)                                                |
| CA8  | No componente, com a action simulada: Enter mostra "Interpretando…" com o botão desabilitado e um segundo Enter não chama a action de novo; a resposta abre o painel "Confirmar captura" sem chamar `createTask` nem `createEvent`; "Salvar" chama a action certa com os campos da tabela; "Cancelar" e Esc fecham o painel sem gravar e mantêm a frase; editar a frase fecha o painel.                                 | unitário (`src/components/quick-capture.test.tsx`)                                          |
| CA9  | No componente, com `interpretCapture` devolvendo `{ ok: false }` ou lançando erro, a frase é gravada com `createTask({ title })` e o aviso de falha aparece no `role="status"`; se essa gravação também falhar, o erro da F13 aparece no `role="alert"` com a frase no campo.                                                                                                                                           | unitário (`src/components/quick-capture.test.tsx`)                                          |
| CA10 | Ponta a ponta, com o OpenRouter simulado: "dentista amanhã 15h" abre o painel com "Evento", "Dentista" e "15:00–16:00"; "Salvar" mostra "Evento adicionado." e o evento aparece na agenda do dia seguinte. "comprar pão" abre o painel com "Tarefa" e "sem data"; "Cancelar" não grava nada e a frase fica no campo.                                                                                                    | e2e (`e2e/natural-language.spec.ts`)                                                        |
| CA11 | Ponta a ponta: uma frase para a qual o servidor simulado responde 500 é salva como tarefa na caixa de entrada, com o aviso de falha, sem painel.                                                                                                                                                                                                                                                                        | e2e (`e2e/natural-language.spec.ts`)                                                        |
| CA12 | Os testes da F13 (`e2e/quick-capture.spec.ts`) continuam passando, ajustados para o painel de confirmação quando o simulado interpreta a frase.                                                                                                                                                                                                                                                                         | e2e (`e2e/quick-capture.spec.ts`)                                                           |
| CA13 | A migração `0012` cria a tabela `ai_usage` e passa no teste de migrações (`src/db/migrations.db.test.ts`). O `.env.example` traz `OPENROUTER_API_KEY` vazia e `OPENROUTER_MODEL` comentada, com uma linha explicando que sem a chave a captura salva só a tarefa.                                                                                                                                                       | unitário com banco e revisão do diff                                                        |
| CA14 | Com uma chave real no ambiente de homologação, "dentista amanhã 15h" vira um evento no dia seguinte às 15:00 e uma linha em `ai_usage` com custo maior que zero.                                                                                                                                                                                                                                                        | depois do merge — precisa da chave real do OpenRouter, que fica fora do repositório e do CI |

## Fora de escopo

- **Editar os campos no painel de confirmação.** Para corrigir, o usuário cancela e reescreve a frase, ou edita a tarefa ou o evento depois de salvo.
- **Sugerir lista, local, lembrete, repetição ou duração** a partir da frase. O modelo devolve só tipo, título, data e hora (recomendação 2 da triagem: nada da conta vai junto).
- **Tela de gasto da IA** ou aviso de que o teto está perto. O gasto fica só na tabela.
- **Teto configurável** por variável de ambiente ou em Ajustes. O valor de US$ 1 é uma constante.
- **Linguagem natural fora da captura rápida** (busca, formulários de tarefa e de evento).

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/capture/config.ts` (novo): `getOpenRouterConfig()`, no padrão de `src/lib/push/config.ts`, lido em tempo de execução. Lê `OPENROUTER_API_KEY`, `OPENROUTER_MODEL` (padrão `deepseek/deepseek-v4.1-flash-1017`) e `OPENROUTER_BASE_URL` (padrão `https://openrouter.ai/api/v1`, trocada só no e2e). Sem a chave, devolve `null`.
- `src/lib/capture/openrouter.ts` (novo): `buildCaptureRequest(text, now)` e `callOpenRouter(config, body, signal)`, que faz o `fetch` com `Authorization: Bearer`, `AbortSignal.timeout(8000)` e devolve o conteúdo da primeira escolha e o `usage.cost`.
- `src/lib/capture/interpretation.ts` (novo): o schema zod da resposta, `parseInterpretation(content)`, `toTaskInput` e `toEventInput`, e o tipo `Interpretation`. Reusa `taskTitle` de `src/lib/tasks/schema.ts`.
- `src/lib/capture/usage.ts` (novo): `recordUsage(cost)`, `monthlySpend(now)` e a constante `MONTHLY_CAP_USD = 1`.
- `src/lib/capture/interpret.ts` (novo): `interpretCapture(text, now)`, que encadeia configuração, teto, chamada, registro do gasto e validação, e devolve `Interpretation | null`. Usa `logError` de `src/lib/log/log-error.ts`.
- `src/app/actions/capture.ts` (novo): a action `interpretCapture(text)`, com `requireSession()` e a validação de `taskTitle` antes de chamar o módulo.
- `src/components/quick-capture.tsx`: o fluxo de interpretação, o painel de confirmação e a volta à F13. As mensagens novas ficam exportadas, como `CAPTURE_SUCCESS` hoje.
- `src/db/ai-usage-schema.ts` (novo), reexportado em `src/db/schema.ts`, e a migração `drizzle/0012_<nome>.sql` gerada por `make db-generate`.
- `e2e/mocks/openrouter-server.ts` (novo): servidor HTTP do Node que imita o `POST /api/v1/chat/completions` com respostas fixas por frase.
- `playwright.config.ts`: `webServer` vira uma lista, com o servidor simulado na porta 3101 antes do app, e o `env` do app ganha `OPENROUTER_API_KEY: "e2e"` e `OPENROUTER_BASE_URL: "http://localhost:3101/api/v1"`.
- `.env.example`, `docs/adr/0017-interpretacao-de-frases-com-openrouter.md` e os testes dos CAs.

**Dados:** tabela `ai_usage`, com `id` (text, UUID), `cost_usd` (`numeric(12, 8)`, não nulo) e `created_at` (`timestamptz`, padrão `now()`), mais o índice em `created_at`. Sem `user_id`: o teto é do servidor. Sem `updated_at` nem `deleted_at`: a linha nunca muda nem sai, e a tabela não entra na API de leitura (ADR 0016).

**Interfaces:**

```ts
type Interpretation =
  | { kind: "task"; title: string; date: string | null; time: string | null }
  | { kind: "event"; title: string; date: string; time: string | null };

// src/app/actions/capture.ts
function interpretCapture(
  text: string,
): Promise<{ ok: true; data: Interpretation } | { ok: false }>;
```

Esquema JSON pedido ao modelo (`response_format.json_schema`, `strict: true`): objeto com `kind` (`"task"` ou `"event"`), `title` (string), `date` (string ou null) e `time` (string ou null), todos obrigatórios e sem campos extras. O zod revalida tudo: o `strict` do provedor não substitui a validação.

**Decisões:**

- **OpenRouter, com o modelo trocável por `OPENROUTER_MODEL`** (recomendação da triagem) — o PRD registra a preferência pelo OpenRouter, e uma API só dá acesso a vários modelos e devolve o custo de cada chamada (`usage.cost`), que o teto usa. Alternativa descartada: chamar a API de um provedor só, direto, que prende o app a um modelo e não traz o custo pronto.
- **Modelo padrão `deepseek/deepseek-v4.1-flash-1017`** — escolhido pelo usuário no ajuste da spec. No catálogo do OpenRouter (`GET /api/v1/models`, consultado em 2026-11-10), ele aceita `response_format` e `structured_outputs` e custa US$ 0,006 por milhão de tokens de entrada e US$ 0,50 por milhão de saída, o que deixa uma frase curta muito abaixo de um centavo. Alternativa descartada: `google/gemini-2.5-flash-lite`, a proposta da primeira versão da spec.
- **Só a frase e a data de hoje vão para o modelo** (recomendação da triagem) — é o que o PRD permite ("só o texto digitado na captura rápida é enviado"). Alternativa descartada: mandar também as listas, para o modelo sugerir uma.
- **Confirmação com "Salvar" e "Cancelar" antes de gravar** (recomendação da triagem) — o PRD pede "o usuário confirma antes de salvar". Alternativa descartada: salvar direto quando o modelo tiver certeza.
- **Falha da IA volta à F13** (recomendação da triagem) — a frase vira tarefa na caixa de entrada, com o aviso, porque a captura simples da SPEC-71 é o "formulário normal" que já está ali. Alternativa descartada: abrir o formulário completo de tarefa.
- **Evento com só a hora de início dura 1 hora; sem hora, é de dia inteiro** (recomendação da triagem) — repete a regra do formulário de evento (`src/app/(app)/eventos/event-form.tsx`) e o ADR 0006. Alternativa descartada: perguntar a duração.
- **ADR para o provedor** (recomendação da triagem) — a escolha do provedor, do modelo, da chave e do teto vale além desta issue. Alternativa descartada: registrar só na spec.
- **Teto de US$ 1 por mês do calendário, em America/Sao_Paulo, com volta à F13 ao atingir** (recomendação da triagem) — valor escolhido pelo usuário na triagem. Alternativa descartada: um teto maior.
- **Gasto contado pelo `usage.cost` da resposta, numa tabela própria** — o custo real vem pronto do OpenRouter, sem tabela de preços no código. Alternativa descartada: estimar pelos tokens com um preço fixo, que fica errado quando o modelo muda.
- **A interpretação é uma action separada, e a gravação usa `createTask` e `createEvent`** — a validação e as regras de gravação de hoje continuam valendo, e nada é gravado antes do "Salvar". Alternativa descartada: uma action que interpreta e grava junto, que pularia a confirmação.
- **Servidor simulado no e2e por `OPENROUTER_BASE_URL`** — o app roda em processo separado (`pnpm start`), então só um servidor HTTP de verdade troca a resposta do provedor. O e2e não chama a API real nem gasta. Alternativa descartada: `page.route` do Playwright, que só intercepta pedidos do navegador, e não os do servidor.
- **Timeout de 8 segundos** — a captura é rápida, e uma espera maior faz o usuário desistir. Passado o tempo, a frase já vira tarefa. Alternativa descartada: sem timeout, que deixa o botão travado se o provedor não responder.

**Fontes da documentação:**

- Catálogo de modelos do OpenRouter — `GET https://openrouter.ai/api/v1/models`, consultado em 2026-11-10: `deepseek/deepseek-v4.1-flash-1017` lista `response_format` e `structured_outputs` em `supported_parameters`.
- OpenRouter (API de chat completions, `response_format` com `json_schema` estrito, `usage.cost` em dólares) — Context7 `/websites/openrouter_ai`. Sem versão: a API é a `v1` pública.
- zod 4.6.7 (`z.iso.date`, `safeParse`, `discriminatedUnion`) — conhecimento do modelo e uso atual em `src/lib/events/schema.ts`; não verificada no Context7.
- Drizzle ORM 0.45.4 (`numeric`, `pgTable`, `index`) — uso atual em `src/db/*-schema.ts`; não verificada.
- Playwright 1.64.1 (`webServer` como lista) — `node_modules/.pnpm/playwright@1.64.1/node_modules/playwright/types/test.d.ts`, linha 1091 (`webServer?: TestConfigWebServer | TestConfigWebServer[]`).
- Next.js 16.4.3 (Server Actions) — sem API nova: segue o padrão das actions de `src/app/actions/`.

**ADR:** `docs/adr/0017-interpretacao-de-frases-com-openrouter.md` (proposto).

## Testes

- `make test`: os unitários de CA1 a CA9 e CA13. O `fetch` é simulado com `vi.stubGlobal`, e os timers com `vi.useFakeTimers` no caso do timeout. Os testes `*.db.test.ts` usam o banco de teste, como os outros.
- `make e2e`: CA10 a CA12, com o servidor simulado do `e2e/mocks/openrouter-server.ts`. Ele responde por frase: "dentista amanhã 15h" → evento no dia seguinte às 15:00, com `usage.cost` 0; "comprar pão" → tarefa sem data; uma frase com "falha-simulada" → HTTP 500; qualquer outra → tarefa sem data com o próprio texto como título, para os testes da F13. O custo do simulado é sempre 0, para os testes não chegarem ao teto.
- `make lint`.
- CA14 é conferido depois do merge, em homologação.

## Riscos e dúvidas

- **Modelo padrão indisponível ou sem saída estruturada no OpenRouter:** a resposta vira erro HTTP e a captura cai na F13. Trocar `OPENROUTER_MODEL` resolve sem mudar o código. O CA14 confere o padrão com a chave real.
- **Interpretação errada:** é o risco "erro de interpretação" do PRD. A confirmação mostra tudo antes de gravar, e o usuário cancela.
- **Migração:** tabela nova, sem mexer nas existentes. A revisão humana do arquivo é obrigatória.
- **E2e mais lento:** um segundo servidor sobe antes do app, mas é um servidor HTTP mínimo, sem build.

## Histórico

- 2026-11-10: criação.
- 2026-11-10: ajuste pedido pelo usuário: o modelo padrão passa a ser `deepseek/deepseek-v4.1-flash-1017`. CAs alterados: CA1 (modelo padrão).
- 2026-11-10: aprovada.
