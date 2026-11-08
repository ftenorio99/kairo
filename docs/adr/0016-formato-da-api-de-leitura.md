# ADR 0016: Formato da API de leitura (F20)

**Status:** proposto · **Data:** 2026-11-08 · **Origem:** issue #70

## Contexto

A F20 do PRD é uma API REST só de leitura, em JSON, para outro aplicativo do usuário consultar tarefas, eventos e listas, com token de API (`Authorization: Bearer`) e filtro "alterados desde". O formato das respostas vira contrato com esse app: mudá-lo depois quebra o consumidor. O PRD deixou em aberto qual app consome a API e de quais campos ele precisa. O usuário respondeu na #70 que não há necessidade específica, então vale entregar os campos que as telas já usam. O ADR 0003 bloqueia toda `/api/*` sem sessão, o ADR 0004 guarda datas e horas locais e prevê o "alterados desde" por `updated_at`, incluindo os excluídos, e o ADR 0015 guarda os tokens só como hash. A #70 entrega listas e tarefas. Os eventos, com as ocorrências expandidas, vêm numa issue seguinte, que segue este ADR.

## Decisão

- **Caminho e versão:** as rotas ficam em `/api/v1/<recurso>`, com o recurso em português como as telas (`/api/v1/listas`, `/api/v1/tarefas`). Uma mudança incompatível vira `/api/v2`, sem tirar a `v1` do ar no mesmo PR.
- **Autenticação:** o proxy deixa `/api/v1/*` fora do matcher, como já faz com `/api/auth` e `/api/health`. Cada route handler exige um Bearer válido e não aceita sessão por cookie. O token é procurado por `hashApiToken` entre os não revogados.
- **Métodos:** só `GET`. Os outros métodos recebem o `405` do Next.
- **Resposta de sucesso:** `200` com `{ "data": [...], "syncedAt": "<instante>" }` e `Cache-Control: no-store`. O `syncedAt` é o instante do servidor tirado antes da consulta. O outro app o usa como `desde` da próxima chamada, sem depender do relógio dele.
- **Campos:** os mesmos nomes, em camelCase, dos tipos das telas (`Task`, `TaskList`), sem os lembretes, mais `deletedAt`. Datas e horas locais (America/Sao_Paulo) saem como texto, `AAAA-MM-DD` e `HH:MM`, como no ADR 0004. Instantes saem em ISO 8601 UTC com milissegundos (`2026-11-08T13:44:50.123Z`). Campo sem valor sai como `null` e nunca é omitido.
- **"Alterados desde":** o parâmetro `desde` recebe um instante ISO 8601 com fuso (`Z` ou `±HH:MM`). Com ele, a resposta traz os itens com `updated_at > desde`, inclusive os excluídos, que vêm com `deletedAt` preenchido. Sem ele, traz só os itens ativos.
- **Erros:** JSON `{ "error": "<código>", "message": "<texto em português>" }`. Os códigos são `unauthorized` (`401`, com `WWW-Authenticate: Bearer`), `invalid_request` (`400`) e `rate_limited` (`429`, com `Retry-After` em segundos).
- **Limite:** 60 requisições por minuto por token, numa janela fixa guardada em memória.

## Alternativas consideradas

| Alternativa                                         | Por que não                                                                                                                                      |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Checar o token no próprio proxy                     | O proxy teria de ir ao banco e repassar o usuário ao handler por cabeçalho. O padrão do projeto já é o handler checar a autenticação (ADR 0003). |
| Lista pura (`[...]`) em vez de `{ data, syncedAt }` | Sem lugar para o instante do servidor nem para campos futuros (paginação) sem quebrar o contrato.                                                |
| Campos renomeados ou em snake_case                  | Duas convenções para manter. Os tipos das telas já são o modelo do produto.                                                                      |
| Excluídos numa lista separada, só com os ids        | O outro app teria dois formatos para tratar. Com `deletedAt` no próprio item, uma consulta basta.                                                |
| Contador do limite no banco                         | Uma escrita por requisição. O deploy roda um processo só (ADR 0007), e o login já usa limite em memória (ADR 0003).                              |
| Versão por cabeçalho (`Accept`)                     | Menos visível e mais difícil de testar à mão com `curl`.                                                                                         |

## Consequências

- O proxy deixa de cobrir `/api/v1/*`. Toda rota nova nesse prefixo precisa usar o helper de autenticação por token, sem exceção.
- O limite em memória vale por processo e zera a cada deploy. Se o app passar a ter mais de um processo, o contador fica dividido entre eles e precisa ir para o banco ou para um cache compartilhado.
- A issue dos eventos segue este formato: `/api/v1/eventos`, o mesmo envelope, os mesmos erros e o mesmo `desde`.
- Tirar ou renomear um campo da `v1` quebra o consumidor. Acrescentar um campo não quebra.
