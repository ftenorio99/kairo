# SPEC-148: pendentes ao lado de cada lista no seletor

**Issue:** #148 · **PRD:** F11 · **Fonte do escopo:** — · **Classe:** implementacao-simples · **Tamanho:** P
**Status:** rascunho · **Atualizada em:** 2026-12-10

## Contexto

O PRD (F11) agrupa as tarefas em listas e permite filtrar por lista. Hoje o seletor de `/tarefas` mostra só os nomes, e é preciso abrir cada lista para saber se há trabalho nela.

## Objetivo

No seletor de listas de `/tarefas`, cada lista com tarefas pendentes mostra quantas são, ao lado do nome.

## Comportamento esperado

Tarefa **pendente** é a tarefa do usuário que não foi concluída nem excluída, com qualquer vencimento (atrasada, de hoje, futura ou sem data).

| Situação                                                      | O que acontece                                                                                   |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| Lista com 1 ou mais pendentes                                 | O chip mostra o nome seguido do número exato.                                                    |
| Lista sem pendentes (vazia ou só com concluídas)              | O chip mostra só o nome, sem `0`.                                                                |
| `Todas`, `Caixa de entrada` e `Sem lista`                     | Nunca mostram número.                                                                            |
| Outro filtro selecionado                                      | Os números não mudam: cada um é o total da própria lista.                                        |
| Tarefa criada, concluída, reaberta, movida ou excluída no app | Os números mudam sem recarregar a página.                                                        |
| Tarefa recorrente concluída que gera a próxima                | O número da lista não muda: sai uma pendente e entra outra.                                      |
| Lista excluída                                                | O chip some; as tarefas dela ficam sem lista e os outros números não mudam.                      |
| Mudança feita pela API ou em outro aparelho                   | Aparece na próxima carga da tela.                                                                |
| `?lista=` de uma lista que não é do usuário                   | Aparece "Lista não encontrada", e o seletor mostra só as listas e os números do próprio usuário. |

## Telas

### tarefas-pendentes

**Rota:** /tarefas

**O que aparece:**

- O seletor "Filtrar por lista", com os chips de sempre, na mesma ordem.
- Em cada lista com pendentes, o número depois do nome, dentro do chip, em `font-mono` com `tabular-nums`, na cor do texto do chip (inclusive no selecionado).
- Nome longo quebra linha dentro do chip, sem rolagem horizontal da página.

**Ações:**

- Tocar num chip → filtra pela lista, como hoje.
- Criar, concluir, reabrir, mover ou excluir uma tarefa → os números se atualizam.

**Estados:**

| Estado | Como chegar                                                                           | Captura |
| ------ | ------------------------------------------------------------------------------------- | ------- |
| padrao | três listas: uma com 3 pendentes, uma com 12 (selecionada) e uma sem pendentes        | sim     |
| vazio  | nenhuma lista do usuário tem pendentes (o teste conclui ou exclui as pendentes antes) | sim     |

**Referência:** nenhuma

## Critérios de aceite

| ID   | Critério                                                                                                                                                                             | Verificação                                                      |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| CA1  | A contagem de cada lista inclui só as tarefas do usuário naquela lista, não concluídas e não excluídas, com qualquer vencimento. Tarefas sem lista não entram em nenhuma.            | unitário (banco): `service.db.test.ts`                           |
| CA2  | O chip de uma lista com N ≥ 1 pendentes mostra N exato (inclusive 100 ou mais), e o nome acessível do link é "Nome, 1 pendente" ou "Nome, N pendentes".                              | unitário: `list-filter.test.tsx` com N = 1, 2 e 100              |
| CA3  | Lista com 0 pendentes (vazia ou só com concluídas) não mostra número, e o nome acessível é só o nome.                                                                                | unitário: `list-filter.test.tsx`                                 |
| CA4  | `Todas`, `Caixa de entrada` e `Sem lista` não mostram número, mesmo com tarefas pendentes.                                                                                           | unitário: `list-filter.test.tsx`                                 |
| CA5  | Sem recarregar a página, o número acompanha, nesta ordem: criar uma tarefa na lista (+1), concluir (−1), reabrir (+1) e excluir (−1, e o número some ao chegar a zero).              | e2e: `lists.spec.ts`                                             |
| CA6  | Mover uma tarefa pendente da lista A para a B diminui 1 em A e aumenta 1 em B; movê-la para "Sem lista" só diminui o da lista de origem.                                             | e2e: `lists.spec.ts`                                             |
| CA7  | Concluir uma tarefa recorrente que gera a próxima mantém o número da lista.                                                                                                          | unitário (banco): `service.db.test.ts`                           |
| CA8  | Com um filtro selecionado (outra lista ou `Caixa de entrada`), todas as listas continuam mostrando o próprio total.                                                                  | e2e: `lists.spec.ts`                                             |
| CA9  | Listas e tarefas de outro usuário não aparecem nem entram nas contagens; abrir `/tarefas?lista=<id de lista alheia>` mostra "Lista não encontrada" e não exibe nome nem número dela. | e2e: `lists.spec.ts`, com o outro usuário criado direto no banco |
| CA10 | Uma lista chamada `<img src=x onerror=alert(1)>` aparece como texto, com o número ao lado, e salvar uma tarefa sem título não muda o número.                                         | e2e: `lists.spec.ts`                                             |
| CA11 | Sem sessão, abrir `/tarefas` leva ao login e nenhum nome de lista nem número é exibido.                                                                                              | e2e: `lists.spec.ts`, sem `storageState`                         |
| CA12 | Um duplo clique em "Adicionar" ao criar uma tarefa na lista cria uma tarefa só, e o número sobe 1.                                                                                   | e2e: `lists.spec.ts`                                             |
| CA13 | Em 360 px de largura, com uma lista de nome longo e número, a página não tem rolagem horizontal.                                                                                     | e2e: `lists.spec.ts`                                             |

**Casos adversariais não aplicáveis:** abuso de limite — a contagem não tem limite: o número aparece exato.

## Fora de escopo

- Número em `Todas`, `Caixa de entrada` e `Sem lista`.
- Número no painel "Gerenciar listas" e nos seletores de lista dos formulários.
- Atualização em tempo real de mudanças vindas da API ou de outro aparelho.
- Expor a contagem na API.
- Mudar o contador do menu (#140).

## Desenho técnico

**Arquivos e módulos:**

- `src/lib/tasks/service.ts`: nova função de contagem; teste em `service.db.test.ts`.
- `src/app/actions/tasks.ts`: nova leitura, com sessão.
- `src/app/(app)/tarefas/page.tsx`: busca as contagens nos dois caminhos que desenham o seletor (normal e "Lista não encontrada").
- `src/app/(app)/tarefas/task-list.tsx`: repassa as contagens ao seletor.
- `src/app/(app)/tarefas/list-filter.tsx`: mostra o número; testes em `list-filter.test.tsx`.
- `e2e/helpers.ts`: `listFilterLink` hoje busca o nome exato do link; passa a aceitar o sufixo ", N pendente(s)". `createList` e os testes que usam o helper dependem dele.
- `e2e/lists.spec.ts`: CA5, CA6 e CA8 a CA13.
- `e2e/telas/pendentes.spec.ts` (novo): capturas de `tarefas-pendentes`, geradas por `make screenshots`.
- `docs/design.md`: um item em "Chips e filtros" descrevendo o contador, e uma linha no histórico.

**Dados:** nenhuma migração.

**Interfaces:**

- `countOpenTasksByList(userId: string): Promise<Record<string, number>>`: uma consulta agrupada por `list_id`; filtra por dono, `deleted_at` nulo, `completed_at` nulo e `list_id` não nulo. Lista sem pendentes não tem chave.
- `getOpenCountsByList(): Promise<Record<string, number>>` (Server Action): exige sessão; é leitura, não chama `refresh()`.
- `ListFilter` e `TaskList` ganham a prop opcional `openCounts?: Record<string, number>`.

**Decisões:**

- Só as listas criadas pelo usuário mostram número (recomendação da triagem) — a issue pede o número ao lado de cada lista, e os outros três chips são filtros. Alternativa descartada: contar também neles.
- Número em `font-mono` com `tabular-nums` dentro do chip, depois do nome (recomendação da triagem) — é como o `docs/design.md` trata contadores. Alternativa descartada: selo colorido, que compete com o chip selecionado.
- Contagem no servidor, atualizada pelo `refresh()` que as mutações já chamam (recomendação da triagem) — não cria estado no cliente. Alternativa descartada: manter a contagem no cliente.
- Número exato, sem teto `99+` — o chip tem largura livre, ao contrário do menu. Alternativa descartada: repetir o `99+` do contador da caixa de entrada.
- Número visível com `aria-hidden` e texto `sr-only` com "pendente(s)" — segue o contador do menu e evita o leitor de tela ler "Casa 3". Alternativa descartada: só o número, sem contexto.

**Fontes da documentação:** nenhuma decisão de biblioteca nova; usa o `count` do Drizzle e o `refresh()` já presentes no código.

**ADR:** nenhum

## Testes

- `make test`: CA1 e CA7 no banco; CA2 a CA4 no componente.
- `make e2e`: CA5, CA6 e CA8 a CA13, com listas de nome único, porque os testes dividem o banco e o usuário.
- `make screenshots`: estados `padrao` e `vazio` de `tarefas-pendentes`.

## Passos de produção

nenhum

## Riscos e dúvidas

- Mudar o nome acessível dos links quebra os testes que buscam o nome exato; o helper precisa mudar junto.
- Testes de banco e e2e precisam de Docker; se o sandbox não permitir, ficam com o CI do PR.

## Histórico

- 2026-12-10: criação.
- 2026-12-10: mudança (alterar) — formatação com o Prettier, exigida pelo `make lint`, e nome correto do botão que cria a tarefa. CAs: incluídos nenhum; removidos nenhum; alterados CA12.
