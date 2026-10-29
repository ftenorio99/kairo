# ADR 0004: Padrão de dados e mutações (Server Actions sobre serviço, exclusão lógica e datas locais)

**Status:** proposto · **Data:** 2026-10-29 · **Origem:** issue #10

## Contexto

As tarefas (#10) são a primeira funcionalidade com dados do usuário. Depois delas vêm eventos (#16), listas e prioridade (#12), recorrência, caixa de entrada, busca e a API de leitura da F20. A F20 é feita para outro app e exige o filtro "alterados desde", inclusive para itens excluídos. O PRD fixa um usuário só e um fuso só (America/Sao_Paulo). O ADR 0003 exige `requireSession()` em toda Server Action, e o Next 16 recomenda Server Functions para mutações, com `refresh()` para atualizar a tela.

## Decisão

As funcionalidades com dados seguem quatro regras:

1. **Mutações:** as telas chamam Server Actions em `src/app/actions/<recurso>.ts`. Cada action faz `requireSession()`, valida a entrada com zod e chama uma camada de serviço em `src/lib/<recurso>/service.ts`, que recebe o `userId` e não conhece sessão.
2. **Rastro das mudanças:** toda tabela de dados do usuário tem `user_id`, `created_at`, `updated_at` (renovado em toda escrita) e `deleted_at` (exclusão lógica).
3. **Datas:** datas e horas "de calendário" ficam em colunas `date` e `time` locais, sem fuso. Instantes (conclusão, criação, alteração) ficam em `timestamptz`.
4. **Erros:** as actions devolvem `{ ok: true, data }` ou `{ ok: false, errors }`, com os erros por campo.

## Alternativas consideradas

| Alternativa                       | Por que não                                                                                                  |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Route handlers REST para as telas | Duplicam autenticação e parsing, e não ganham nada num app de um usuário. A F20 terá API própria, com token. |
| Lógica direto nas Server Actions  | Não dá para testar sem simular sessão e Next, e não dá para reaproveitar na F20.                             |
| `delete` físico                   | A F20 não teria como informar exclusões no "alterados desde" sem uma tabela de rastros.                      |
| `timestamptz` para vencimentos    | Exige converter fuso e inventar uma hora para itens "só com data".                                           |

## Consequências

- **Estrutura de cada recurso novo:** schema Drizzle, schema zod, serviço testado em `*.db.test.ts` e actions testadas com a sessão mockada.
- **Excluídos:** toda consulta filtra `deleted_at is null`, e esquecer isso é um bug de revisão. Itens excluídos ficam no banco. Uma limpeza física, se um dia for preciso, é uma decisão à parte.
- **"Alterados desde":** a F20 pode responder com `updated_at > :desde`, incluindo os excluídos.
- **"Hoje":** o cálculo de "hoje" e de intervalos de dias usa o fuso America/Sao_Paulo no servidor.
- **Dependência:** o zod passa a ser dependência declarada do projeto.
