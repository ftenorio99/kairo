# ADR 0020: Conclusão de tarefa pela API e escopo do token

**Status:** aceito · **Data:** 2026-11-23 · **Origem:** issue #121

## Contexto

O ADR 0016 fez da API `/api/v1` uma API só de leitura ("só `GET`") e o ADR 0015 criou tokens sem distinção de permissão. O PRD mudou em 2026-11-23: a F20 passa a concluir tarefas, e a conclusão é a única escrita. Cada token tem um escopo escolhido na criação, "leitura" ou "leitura e conclusão", e os tokens que já existem ficam só de leitura (requisitos não funcionais, "API (F20)"). Numa tarefa recorrente, a conclusão cria a próxima ocorrência, como no app (F10, ADR 0014). As ocorrências futuras que a API expande (`virtual: true`, ADR 0016) não têm linha no banco e não podem ser concluídas.

## Decisão

- **Rota:** `POST /api/v1/tarefas/{id}/concluir`, sem corpo. É a única rota de escrita da `v1`. Os outros métodos dessa rota recebem o `405` do Next.
- **Escopo:** coluna `scope` em `api_token`, com os valores `read` e `read_complete`, `not null` e `default 'read'`. Os tokens existentes ficam `read` pela própria migração. O escopo é escolhido na criação e não muda: para mudar, gera-se outro token.
- **Autenticação:** a escrita passa pelo mesmo `authenticateApiRequest` da leitura (Bearer, token ativo, limite de 60 por minuto, último uso). Depois disso, um token sem `read_complete` recebe `403`. O limite e o último uso contam também as chamadas recusadas por escopo.
- **Ocorrência:** o parâmetro opcional `vencimento=AAAA-MM-DD` diz qual ocorrência o consumidor quer concluir. Sem ele, conclui a tarefa do `id`, que é sempre a ocorrência atual. Com ele, a tarefa só é concluída se o `dueDate` dela for essa data; senão a resposta é `404`. Assim, quem tenta concluir uma ocorrência virtual (mesmo `id` da tarefa aberta, outra data) recebe um erro, e não a conclusão da ocorrência atual.
- **Novos códigos de erro:** `forbidden` (`403`) e `not_found` (`404`), no formato `{ error, message }` do ADR 0016. Tarefa inexistente, de outro usuário, excluída ou com outro vencimento são todas `404`, sem dizer o motivo.
- **Idempotência:** concluir uma tarefa já concluída responde `200` com a tarefa como está e `next: null`, sem criar outra ocorrência.
- **Resposta de sucesso:** `200` com `{ "data": <tarefa>, "next": <tarefa ou null>, "syncedAt": "<instante>" }` e `Cache-Control: no-store`. `data` e `next` são objetos no formato de `GET /api/v1/tarefas` sem intervalo (sem `virtual`). O `syncedAt` é o instante do banco tirado antes da conclusão, como na leitura.

## Alternativas consideradas

| Alternativa                                                   | Por que não                                                                                                                  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `PATCH /api/v1/tarefas/{id}` com `{ "completed": true }`      | Abre a porta para outras edições, e o PRD limita a escrita a concluir.                                                       |
| `401` para o token sem escopo                                 | O token é válido; falta só a permissão. O `401` levaria o consumidor a achar que o token foi revogado.                       |
| `409` para a ocorrência virtual ou para a tarefa já concluída | Um código a mais sem ganho para o consumidor, e a chamada deixaria de ser idempotente.                                       |
| Escopo como lista de permissões (`text[]`)                    | Só há duas combinações possíveis no MVP. Uma coluna com dois valores é mais simples de validar e de mostrar.                 |
| Escopo editável depois da criação                             | Um token vazado poderia ganhar a escrita sem que o outro app trocasse de token. Gerar outro token deixa a mudança explícita. |
| Identificar a ocorrência virtual por um id próprio            | As virtuais não têm linha no banco, e o ADR 0016 já as identifica pelo `id` da tarefa mais o `dueDate`.                      |

## Consequências

- O ADR 0016 deixa de valer no item "Métodos: só `GET`": a `v1` passa a ter esta única rota de escrita. Os demais itens dele continuam valendo, inclusive o envelope e os erros, agora com `forbidden` e `not_found`.
- Toda rota nova de escrita em `/api/v1` precisa checar o escopo do token, além da autenticação. Outra escrita (criar, editar, reabrir) exige mudar o PRD, um escopo novo e outro ADR.
- `next`, `forbidden`, `not_found` e o parâmetro `vencimento` entram no contrato da `v1`.
- Se o consumidor repetir a chamada depois de perder a primeira resposta, recebe `next: null` e precisa consultar `GET /api/v1/tarefas` para achar a próxima ocorrência.
