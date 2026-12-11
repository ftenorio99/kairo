# ADR 0016: Formato da API de leitura (F20)

**Status:** aceito · **Data:** 2026-11-08 · **Origem:** issue #70 · **Atualizado em:** 2026-11-09 (issue #80, eventos e ocorrências); 2026-11-23 (issue #121, conclusão: ver ADR 0020); 2026-12-11 (issue #185, exportação em CSV)

## Contexto

A F20 do PRD é uma API REST só de leitura, em JSON, para outro aplicativo do usuário consultar tarefas, eventos e listas, com token de API (`Authorization: Bearer`) e filtro "alterados desde". O formato das respostas vira contrato com esse app: mudá-lo depois quebra o consumidor. O PRD deixou em aberto qual app consome a API e de quais campos ele precisa. O usuário respondeu na #70 que não há necessidade específica, então vale entregar os campos que as telas já usam. O ADR 0003 bloqueia toda `/api/*` sem sessão, o ADR 0004 guarda datas e horas locais e prevê o "alterados desde" por `updated_at`, incluindo os excluídos, e o ADR 0015 guarda os tokens só como hash. A #70 entrega listas e tarefas. Os eventos, com as ocorrências expandidas, vêm numa issue seguinte, que segue este ADR.

## Decisão

- **Caminho e versão:** as rotas ficam em `/api/v1/<recurso>`, com o recurso em português como as telas (`/api/v1/listas`, `/api/v1/tarefas`). Uma mudança incompatível vira `/api/v2`, sem tirar a `v1` do ar no mesmo PR.
- **Autenticação:** o proxy deixa `/api/v1/*` fora do matcher, como já faz com `/api/auth` e `/api/health`. Cada route handler exige um Bearer válido e não aceita sessão por cookie. O token é procurado por `hashApiToken` entre os não revogados.
- **Métodos:** só `GET`, com uma exceção: `POST /api/v1/tarefas/{id}/concluir`, para tokens com escopo `read_complete` ([ADR 0020](0020-conclusao-de-tarefa-pela-api-e-escopo-do-token.md)). Os outros métodos recebem o `405` do Next.
- **Exportação em CSV (#185):** `GET /api/v1/tarefas/exportar` é a exceção ao envelope JSON: devolve `text/csv; charset=utf-8` com `Content-Disposition: attachment; filename="tarefas.csv"`, em UTF-8 com BOM, vírgula e CRLF, uma linha por tarefa ativa (`titulo,descricao,lista,vencimento,concluida`). Ignora `desde`, `inicio` e `fim`, aceita os dois escopos e usa a mesma autenticação, o mesmo limite e os mesmos erros JSON. Campos de texto que começam com `=`, `+`, `-`, `@`, tabulação ou CR levam um apóstrofo na frente (CSV injection).
- **Resposta de sucesso:** `200` com `{ "data": [...], "syncedAt": "<instante>" }` e `Cache-Control: no-store`. O `syncedAt` é o instante do servidor tirado antes da consulta. O outro app o usa como `desde` da próxima chamada, sem depender do relógio dele.
- **Campos:** os mesmos nomes, em camelCase, dos tipos das telas (`Task`, `TaskList`), sem os lembretes, mais `deletedAt`. Datas e horas locais (America/Sao_Paulo) saem como texto, `AAAA-MM-DD` e `HH:MM`, como no ADR 0004. Instantes saem em ISO 8601 UTC com milissegundos (`2026-11-08T13:44:50.123Z`). Campo sem valor sai como `null` e nunca é omitido.
- **"Alterados desde":** o parâmetro `desde` recebe um instante ISO 8601 com fuso (`Z` ou `±HH:MM`). Com ele, a resposta traz os itens com `updated_at > desde`, inclusive os excluídos, que vêm com `deletedAt` preenchido. Sem ele, traz só os itens ativos.
- **Erros:** JSON `{ "error": "<código>", "message": "<texto em português>" }`. Os códigos são `unauthorized` (`401`, com `WWW-Authenticate: Bearer`), `invalid_request` (`400`) e `rate_limited` (`429`, com `Retry-After` em segundos).
- **Limite:** 60 requisições por minuto por token, numa janela fixa guardada em memória.
- **Intervalo de datas (#80):** os parâmetros `inicio` e `fim` recebem datas locais `AAAA-MM-DD`, inclusivas, com `fim` a partir de `inicio` e no máximo 366 dias depois. Fora disso, `400 invalid_request`. O `desde` é validado antes do intervalo.
- **Eventos (#80):** `GET /api/v1/eventos` exige `inicio` e `fim` e devolve uma entrada por ocorrência que ocupa algum dia do intervalo (sobreposição do ADR 0006), com as exceções aplicadas (ADR 0013). A ocorrência traz os campos do `CalendarEvent` sem os lembretes, mais `deletedAt`, e é identificada por (`id` da série, `occurrenceDate`), como no ADR 0012. O envelope ganha `changedEventIds`, entre `data` e `syncedAt`: `null` sem `desde` e, com ele, os ids de todo evento com `updated_at > desde`, inclusive os excluídos e os sem ocorrência no intervalo. Com `desde`, `data` traz só as ocorrências desses eventos: as canceladas com o `updatedAt` da exceção em `deletedAt` e as de um evento excluído com o `deletedAt` dele. Para cada id em `changedEventIds`, o consumidor troca as ocorrências que tinha daquele id no intervalo pelas que vieram ativas.
- **Ocorrências futuras das tarefas (#80):** `GET /api/v1/tarefas` aceita `inicio` e `fim` opcionais. Sem eles, a resposta não muda. Com eles, toda entrada ganha `virtual`: as linhas reais com `false`, seguidas das datas futuras de cada tarefa recorrente aberta, com `true`, o `id` e os campos da tarefa aberta, o `dueDate` da ocorrência e `completedAt` nulo. As datas são as da regra depois do vencimento e não antes de hoje (America/Sao_Paulo), pela conta do `nextRepeatDate` (ADR 0014). Sempre que uma tarefa volta numa resposta com intervalo, as virtuais dela são a lista completa daquele id.

## Alternativas consideradas

| Alternativa                                         | Por que não                                                                                                                                             |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checar o token no próprio proxy                     | O proxy teria de ir ao banco e repassar o usuário ao handler por cabeçalho. O padrão do projeto já é o handler checar a autenticação (ADR 0003).        |
| Lista pura (`[...]`) em vez de `{ data, syncedAt }` | Sem lugar para o instante do servidor nem para campos futuros (paginação) sem quebrar o contrato.                                                       |
| Campos renomeados ou em snake_case                  | Duas convenções para manter. Os tipos das telas já são o modelo do produto.                                                                             |
| Excluídos numa lista separada, só com os ids        | O outro app teria dois formatos para tratar. Com `deletedAt` no próprio item, uma consulta basta.                                                       |
| Contador do limite no banco                         | Uma escrita por requisição. O deploy roda um processo só (ADR 0007), e o login já usa limite em memória (ADR 0003).                                     |
| Versão por cabeçalho (`Accept`)                     | Menos visível e mais difícil de testar à mão com `curl`.                                                                                                |
| Ocorrências "fantasmas" para as datas removidas     | Exigiria saber as datas que existiam antes da mudança. O `changedEventIds` cobre a série que saiu do intervalo e o evento excluído sem ocorrência nele. |
| Endpoint à parte para as tarefas virtuais           | Duas chamadas para montar a lista de tarefas. Com `virtual`, uma resposta separa as reais das calculadas.                                               |

## Consequências

- O proxy deixa de cobrir `/api/v1/*`. Toda rota nova nesse prefixo precisa usar o helper de autenticação por token, sem exceção.
- O limite em memória vale por processo e zera a cada deploy. Se o app passar a ter mais de um processo, o contador fica dividido entre eles e precisa ir para o banco ou para um cache compartilhado.
- A issue dos eventos segue este formato: `/api/v1/eventos`, o mesmo envelope, os mesmos erros e o mesmo `desde`.
- O `changedEventIds` e o campo `virtual` entram no contrato da `v1`. Tirá-los ou mudar o sentido deles exige `/api/v2`.
- As ocorrências virtuais dependem do dia de hoje: na virada do dia, a lista de uma tarefa muda sem que ela mude, e o `desde` não pega essa diferença. O consumidor que quer as virtuais atualizadas pede sem `desde` de vez em quando.
- A exportação em CSV é a única resposta da `v1` fora do envelope `{ data, syncedAt }`: o consumidor dela é uma planilha, não o outro app. Ela não entra no "alterados desde" e não tem paginação.
- Tirar ou renomear um campo da `v1` quebra o consumidor. Acrescentar um campo não quebra.
