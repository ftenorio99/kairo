# SPEC-26: Agendador de lembretes com log de envio

**Issue:** #26 · **PRD:** F5 (item 12 do fatiamento, M4) · **Classe:** implementacao-complexa · **Tamanho:** G
**Status:** aprovada · **Atualizada em:** 2026-11-06

## Contexto

A F5 do PRD pede "notificação no celular e no navegador no horário do lembrete de um evento ou tarefa", e os requisitos não funcionais pedem lembretes "entregues com atraso de no máximo 1 minuto", com cada envio registrado em log (horário previsto, horário enviado, resultado). A #25 entregou o canal: a inscrição de cada aparelho e o `sendPushToUser` (ADR 0010). Esta issue é a outra metade da F5: o lembrete em eventos e tarefas, o agendador que o dispara e o log de envio que mede a meta de ≥ 99% do PRD. Os vários lembretes por item são da #27, que vai reaproveitar o modelo daqui.

## Objetivo

Cada evento e cada tarefa com data pode ter um lembrete, e o servidor manda a notificação push no horário dele, com atraso de no máximo 1 minuto, registrando cada envio num log no banco.

## Comportamento esperado

### Escolher o lembrete

Os formulários de criar e editar evento e tarefa ganham o campo **Lembrete**, um seletor. Item novo vem com "Sem lembrete" (resposta 3 da triagem). As opções dependem do horário do item:

| Item                                                                       | Opções do campo Lembrete                                                                                                                                    |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evento com hora, tarefa com data e hora                                    | Sem lembrete · Na hora · 5 minutos antes · 15 minutos antes · 30 minutos antes · 1 hora antes · 2 horas antes · 1 dia antes · 2 dias antes · 1 semana antes |
| Evento de dia inteiro, tarefa só com data, horário dos Ajustes configurado | Sem lembrete · No dia anterior, às HH:MM (o horário dos Ajustes)                                                                                            |
| Evento de dia inteiro, tarefa só com data, sem horário nos Ajustes         | Campo desabilitado em "Sem lembrete", com o texto "Para lembrar itens sem hora, escolha o horário em Ajustes." e o link para `/ajustes`                     |
| Tarefa sem data                                                            | O campo não aparece.                                                                                                                                        |

- A antecedência conta a partir do início do evento ou do vencimento da tarefa.
- Mudar o item de "com hora" para "sem hora" (ou o contrário) no formulário volta o campo para "Sem lembrete", porque as opções mudam.
- Uma tarefa que perde a data perde o lembrete.

### Horário dos itens sem hora (Ajustes)

A tela **Ajustes** ganha a seção **Lembretes**, com o campo "Horário do aviso, no dia anterior, de eventos de dia inteiro e tarefas só com data" (hora `HH:MM`, vazio de início) e o botão **Salvar**. Salvo, mostra "Horário salvo.". Apagar o campo e salvar desliga o horário: os lembretes "no dia anterior" já criados deixam de disparar enquanto o horário estiver vazio, e voltam a valer quando ele for preenchido de novo. Para evento de vários dias, o dia anterior é o da data de início.

### Disparo

O agendador roda dentro do servidor e, a cada 30 segundos, procura os lembretes cujo horário já chegou e que ainda não têm registro no log. O horário de cada lembrete é sempre calculado a partir do item e dos Ajustes atuais, em America/Sao_Paulo (ADR 0006):

| Situação no momento da verificação                                                                   | O que acontece                                                                 |
| ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Horário chegou há menos de 1 hora                                                                    | Envia a notificação para todos os aparelhos do usuário e registra o resultado. |
| Horário passou há 1 hora ou mais (servidor fora do ar ou em deploy)                                  | Não envia e registra como `missed` (resposta 2 da triagem).                    |
| Horário já tinha passado quando o lembrete foi salvo ou o item foi alterado pela última vez          | Não envia nem registra: o lembrete nunca foi agendado para o futuro.           |
| Item excluído, tarefa concluída, lembrete removido, ou item sem hora com o horário dos Ajustes vazio | Não envia nem registra.                                                        |
| O item mudou de horário depois de um envio                                                           | O novo horário é outro disparo: envia de novo no novo horário.                 |

Cada disparo (lembrete + horário previsto) é enviado no máximo uma vez, mesmo com duas instâncias do servidor rodando ao mesmo tempo.

### Notificação

| Campo   | Evento                                                                                                                              | Tarefa                                     |
| ------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| `title` | título do evento                                                                                                                    | título da tarefa                           |
| `body`  | "Hoje às 14:00", "Amanhã às 14:00" ou "sex., 7/11 às 14:00", seguido de " · <local>" se houver; dia inteiro: "Amanhã · dia inteiro" | "Vence hoje às 18:00", "Vence amanhã" etc. |
| `url`   | `/?dia=<data de início>`                                                                                                            | `/?dia=<data de vencimento>`               |

O dia relativo ("Hoje", "Amanhã", ou dia da semana e data) é calculado em relação ao dia do envio.

### Log de envio

Cada disparo vira uma linha na tabela `reminder_delivery`, com o horário previsto, o horário de envio e o resultado:

| Status      | Quando                                                                                                |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| `pending`   | Gravado no início do envio, como trava. Uma linha que fica `pending` é um envio interrompido no meio. |
| `sent`      | Pelo menos um aparelho recebeu (`SendResult.sent > 0`).                                               |
| `failed`    | Nenhum aparelho recebeu e houve falha (`sent = 0` e `failed > 0`).                                    |
| `no_device` | O usuário não tinha nenhuma inscrição válida (`sent = 0` e `failed = 0`, inclusive todas `removed`).  |
| `missed`    | O horário passou há 1 hora ou mais; não houve envio.                                                  |

Os resultados `failed`, `no_device` e `missed` também geram uma linha `reminder.error` no log de erros (ADR 0008), que aparece no comando de erros recentes da #45. É o "alerta quando um envio falhar" da mitigação de risco do PRD.

## Critérios de aceite

| ID   | Critério                                                                                                                                                                                                                                                                                                                                                        | Verificação                                                           |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| CA1  | Uma migração gerada pelo `make db-generate` cria as tabelas `reminder`, `reminder_delivery` e `user_preference` com as colunas, chaves e restrições da seção Dados.                                                                                                                                                                                             | unitário (`src/db/migrations.db.test.ts`)                             |
| CA2  | Criar e editar evento e tarefa grava o lembrete escolhido junto do item, na mesma transação, e a edição devolve o item com `reminders`. Escolher "Sem lembrete" remove o lembrete (exclusão lógica). Salvar o item sem mudar a antecedência mantém a mesma linha de `reminder` (mesmo `id`).                                                                    | unitário (serviços `*.db.test.ts`)                                    |
| CA3  | A validação recusa, com erro no campo `reminders`: uma antecedência fora da lista de opções; antecedência num item sem hora; "no dia anterior" num item com hora; lembrete em tarefa sem data; mais de 1 lembrete por item.                                                                                                                                     | unitário (schemas zod)                                                |
| CA4  | `computeDueAt` calcula o instante de disparo em America/Sao_Paulo: evento às 10:00 com 15 min → 09:45 do mesmo dia; tarefa com vencimento em 2026-11-10 18:00 e "1 dia antes" → 2026-11-09 18:00; evento de dia inteiro de 2026-11-10 a 2026-11-12 com horário dos Ajustes 20:00 → 2026-11-09 20:00; item sem hora com horário dos Ajustes vazio → sem disparo. | unitário                                                              |
| CA5  | `runReminderTick(now, send)` envia, com o `send` falso, os lembretes vencidos há menos de 1 hora e grava `reminder_delivery` com `scheduled_for`, `sent_at`, o status e os contadores `sent`, `removed` e `failed`; uma segunda chamada no mesmo instante não envia de novo.                                                                                    | unitário (`*.db.test.ts`)                                             |
| CA6  | `runReminderTick` não envia nem grava para: item excluído, tarefa concluída, lembrete excluído, item sem hora com o horário dos Ajustes vazio, e lembrete cujo horário já tinha passado no `greatest(reminder.updated_at, item.updated_at)`.                                                                                                                    | unitário (`*.db.test.ts`)                                             |
| CA7  | Lembrete vencido há 1 hora ou mais é gravado como `missed`, com `sent_at` nulo, sem chamar o `send`; mudar o horário do item depois de um envio gera um novo disparo no novo horário.                                                                                                                                                                           | unitário (`*.db.test.ts`)                                             |
| CA8  | Duas chamadas concorrentes de `runReminderTick` (`Promise.all`) para o mesmo lembrete vencido chamam o `send` uma vez só.                                                                                                                                                                                                                                       | unitário (`*.db.test.ts`)                                             |
| CA9  | Os status `sent`, `failed` e `no_device` saem do `SendResult` como na tabela do log; `failed`, `no_device` e `missed` geram uma linha `reminder.error` no stderr com `status`, `reminderId` e `scheduledFor`, sem o título do item.                                                                                                                             | unitário                                                              |
| CA10 | O payload da notificação segue a tabela de Notificação para evento com hora e local, evento de dia inteiro e tarefa com e sem hora, e o `url` começa com `/?dia=`.                                                                                                                                                                                              | unitário                                                              |
| CA11 | O `register` do `src/instrumentation.ts` inicia o laço do agendador só com `NEXT_RUNTIME === "nodejs"`, com as chaves VAPID configuradas e sem `REMINDER_SCHEDULER=off`; o laço roda a cada 30 s, não roda duas verificações ao mesmo tempo no mesmo processo e um erro numa verificação vai para o log (`reminder.tick_error`) sem parar o laço.               | unitário                                                              |
| CA12 | A seção Lembretes dos Ajustes salva e apaga o horário dos itens sem hora; os formulários de evento e de tarefa mostram as opções da tabela "Escolher o lembrete", inclusive o campo desabilitado com o link para os Ajustes, e o lembrete escolhido continua selecionado ao reabrir o item.                                                                     | unitário (componentes) + e2e (`e2e/reminders.spec.ts`)                |
| CA13 | Toda Server Action nova ou alterada chama `requireSession()` antes de tudo (ADR 0003), e o lembrete e o horário dos Ajustes de um usuário não são lidos nem gravados por outro.                                                                                                                                                                                 | unitário                                                              |
| CA14 | Com as chaves VAPID no `.env` e o app rodando local (`make dev`), um evento criado para daqui a 3 minutos com o lembrete "Na hora" chega como notificação no Chrome do computador no horário (atraso ≤ 1 minuto), e a linha `sent` aparece em `reminder_delivery`.                                                                                              | manual — local, na branch, com o aparelho inscrito na tela de Ajustes |

## Fora de escopo

- **Vários lembretes por item:** #27. Aqui a validação aceita no máximo 1 por item, mas o modelo já é 1 para N.
- **Tela do log de envio e cálculo da meta de ≥ 99%:** o log fica no banco, consultável por SQL; uma tela ou um comando de relatório viram issue à parte se o uso pedir.
- **Lembretes em itens recorrentes:** a recorrência (F7, F10) ainda não existe; as issues dela (#49 a #51) decidem como o lembrete vale para cada ocorrência.
- **Ações na notificação** (adiar, concluir tarefa) e som ou vibração próprios.
- **Lembrete com data e hora absolutas** (fora da antecedência): não está no PRD.
- **Evento `pushsubscriptionchange`** no service worker: a SPEC-25 deixou para cá só se a perda de inscrições aparecer; o status `no_device` do log é o que vai mostrar isso.

## Desenho técnico

**Arquivos e módulos:**

- `src/db/reminders-schema.ts` (novo) e `src/db/schema.ts` (exporta): tabelas `reminder`, `reminder_delivery` e `user_preference`. Migração nova em `drizzle/` via `make db-generate`.
- `src/lib/reminders/` (novo):
  - `options.ts`: `REMINDER_OFFSETS = [0, 5, 15, 30, 60, 120, 1440, 2880, 10080]` (minutos), os rótulos de cada opção e `MAX_REMINDERS_PER_ITEM = 1`.
  - `schema.ts`: `reminderValue` zod (`number` da lista ou `"day-before"`) e `remindersInput = z.array(reminderValue).max(MAX_REMINDERS_PER_ITEM)`, mais a regra de compatibilidade com o horário do item, usada pelos schemas de evento e de tarefa.
  - `due.ts`: `computeDueAt(item, allDayTime): Date | null`, puro, convertendo data e hora locais em instante de America/Sao_Paulo.
  - `payload.ts`: `buildReminderPayload(item, sentAt): PushPayload`, puro.
  - `service.ts`: `setItemReminders(tx, userId, target, values)` (diferença: mantém as linhas com a mesma antecedência, faz exclusão lógica das outras e insere as novas), `listItemReminders(userId, target)` e as funções de preferência `getAllDayReminderTime(userId)` e `setAllDayReminderTime(userId, time | null)` (upsert).
  - `scheduler.ts`: `runReminderTick(now = new Date(), send = defaultSend): Promise<TickResult>` e `startReminderScheduler({ intervalMs = 30_000 })`, que devolve uma função de parada para os testes.
- `src/lib/events/` e `src/lib/tasks/`: os schemas de criar e editar ganham `reminders` (opcional na edição parcial de tarefa: ausente não mexe no lembrete); os serviços gravam o item e chamam `setItemReminders` na mesma transação (`getDb().transaction`), e os tipos `CalendarEvent` e `Task` ganham `reminders: ReminderValue[]`. Ao tirar a data de uma tarefa, o serviço remove o lembrete dela.
- `src/app/actions/events.ts` e `src/app/actions/tasks.ts`: repassam `reminders`. `src/app/actions/reminders.ts` (novo): `getReminderSettings()` e `saveReminderSettings({ allDayTime })`.
- `src/app/(app)/eventos/event-form.tsx` e `src/app/(app)/tarefas/task-form.tsx`: campo Lembrete; o horário dos Ajustes chega por prop, lido pela página (Server Component).
- `src/app/(app)/ajustes/page.tsx` e `src/app/(app)/ajustes/reminder-settings.tsx` (novo): seção Lembretes.
- `src/instrumentation.ts`: `register()` que, em `nodejs`, importa dinamicamente `src/lib/reminders/scheduler.ts` e chama `startReminderScheduler()` nas condições do CA11.
- `playwright.config.ts`: `REMINDER_SCHEDULER=off` no `env` do `webServer`, para o laço não mandar push para as inscrições simuladas do e2e.
- `src/test/db.ts`: a limpeza inclui `reminder_delivery`, `reminder` e `user_preference`.
- `.env.example` e `README.md`: a variável `REMINDER_SCHEDULER` (opcional; `off` desliga o laço) e uma consulta SQL de exemplo para ler o log de envio.

**Dados:**

```
reminder
  id              text  pk (crypto.randomUUID)
  user_id         text  not null → user.id on delete cascade
  event_id        text  null → event.id on delete cascade
  task_id         text  null → task.id on delete cascade
  offset_minutes  integer null   -- null = "no dia anterior", no horário dos Ajustes
  created_at, updated_at, deleted_at  timestamptz (ADR 0004)
  check: exatamente um entre event_id e task_id
  check: offset_minutes is null or offset_minutes >= 0
  index (event_id), index (task_id)

reminder_delivery
  id              text  pk
  reminder_id     text  not null → reminder.id on delete cascade
  user_id         text  not null → user.id on delete cascade
  scheduled_for   timestamptz not null   -- horário previsto
  sent_at         timestamptz null       -- horário em que o envio terminou; null em missed
  status          text not null, check in ('pending','sent','failed','no_device','missed')
  sent, removed, failed  integer not null default 0   -- do SendResult
  created_at      timestamptz not null default now()
  unique (reminder_id, scheduled_for)    -- trava contra envio em dobro

user_preference
  user_id             text  pk → user.id on delete cascade
  all_day_reminder_time  time null
  created_at, updated_at  timestamptz
```

A consulta do agendador calcula o instante no SQL, com `(<data> + <hora>) at time zone 'America/Sao_Paulo'` e o `offset_minutes`, juntando `reminder` com `event` ou `task` (não excluídos; tarefa não concluída) e `user_preference`, e filtrando `due_at <= now`, `due_at >= greatest(reminder.updated_at, item.updated_at)` e a ausência de linha em `reminder_delivery` para o par (lembrete, `due_at`). Para cada lembrete achado, um `insert ... on conflict do nothing returning` com `pending` (ou `missed`) decide quem envia; só quem inseriu chama `sendPushToUser` e depois atualiza a linha com o resultado.

**Interfaces:**

- `type ReminderValue = number | "day-before"`.
- Server Actions de evento e tarefa: `reminders?: ReminderValue[]` na entrada e `reminders: ReminderValue[]` na saída.
- `getReminderSettings()` → `ActionResult<{ allDayTime: string | null }>`; `saveReminderSettings({ allDayTime: string | null })` → `ActionResult<{ allDayTime: string | null }>`.
- `runReminderTick(now?: Date, send?: SendFn): Promise<{ sent: number; missed: number; failed: number; noDevice: number }>`.
- `sendPushToUser` da #25, sem mudança.

**Decisões:**

- **Antecedência em minutos, escolhida numa lista** (recomendação da triagem) — o exemplo da F9 no PRD é "1 dia antes e 15 minutos antes", e a antecedência acompanha o item quando ele muda de horário. Alternativa descartada: data e hora absolutas do lembrete, que se perdem quando o item muda de horário.
- **Itens sem hora: um só tipo de lembrete, "no dia anterior", no horário da seção Lembretes dos Ajustes, indisponível enquanto o horário estiver vazio; para evento de vários dias, vale a data de início** (recomendação da triagem) — foi a resposta 1 da triagem, que pediu um horário configurado e não fixo. Alternativa descartada: um horário inicial pré-preenchido, que seria um valor fixo escolhido pelo agente.
- **Mudar o horário dos Ajustes vale para os lembretes de itens sem hora ainda não enviados** (recomendação da triagem) — o horário de disparo é recalculado a cada verificação a partir do item e dos Ajustes atuais.
- **Horário recalculado a partir do item atual; itens excluídos e tarefas concluídas não disparam** (recomendação da triagem) — o objetivo do PRD é "não perder compromissos", e um item excluído ou concluído não é mais compromisso pendente. Alternativa descartada: guardar o instante calculado na criação, que dispararia lembretes de horários antigos.
- **Tabela de lembretes 1 para N, com a tela limitada a 1 por item; preferência do usuário numa tabela própria** (recomendação da triagem) — a #27 só sobe o limite e a tela, sem migração. Alternativa descartada: uma coluna no evento e na tarefa, que a #27 teria de migrar para tabela.
- **Agendador num laço do próprio servidor, iniciado pelo `register` do `instrumentation.ts`, a cada 30 s** (recomendação da triagem) — o deploy é um único contêiner do app (ADR 0007), o `register` roda uma vez por instância do servidor, e 30 s deixa folga para o atraso ≤ 1 minuto do PRD. Alternativa descartada: um contêiner ou cron à parte, que é mais uma peça para implantar.
- **Envio com até 1 hora de atraso; mais que isso vira `missed`, sem envio** (recomendação da triagem) — foi a resposta 2 da triagem.
- **Log de envio no banco, com a linha como trava e as falhas também no log de erros** (recomendação da triagem) — o PRD pede o log com horário previsto, enviado e resultado para medir a meta de ≥ 99%, e o ADR 0008 já é o canal de alerta. Alternativa descartada: só o log em stdout, que não dá para medir a meta.
- **Sem lembrete por padrão** (recomendação da triagem) — foi a resposta 3 da triagem.
- **Conteúdo da notificação: título, horário e local, e `url` da visão do dia do item** (recomendação da triagem) — segue o payload `{ title, body, url }` do ADR 0010, e o app não tem tela por item; a visão do dia (`/?dia=`, SPEC-17) é onde o item aparece. Alternativa descartada: `/eventos` e `/tarefas`, que abrem a lista inteira.
- **Lembrete cujo horário já tinha passado quando foi salvo não dispara** — sem isso, criar às 9:50 um evento das 10:00 com "15 minutos antes" mandaria na hora um aviso "atrasado" que o usuário acabou de ver. Alternativa descartada: enviar na hora, dentro da janela de 1 hora.
- **`setItemReminders` por diferença, mantendo a linha com a mesma antecedência** — a trava é o par (lembrete, horário previsto); recriar a linha a cada edição do item faria um lembrete já enviado parecer novo e ser enviado de novo. Alternativa descartada: apagar e recriar os lembretes a cada gravação.
- **`user_preference` sem `deleted_at`** — é uma linha por usuário, sempre atualizada por upsert, e "apagar" o horário é gravar `null`; não há o que excluir. Registrado no ADR 0011 como mais uma exceção ao ADR 0004, como a inscrição de push do ADR 0010. Alternativa descartada: `deleted_at`, que nunca seria usado.
- **`REMINDER_SCHEDULER=off` desliga o laço** — o e2e roda o app com chaves VAPID reais e inscrições simuladas (SPEC-25), e o laço tentaria mandar push para elas. Alternativa descartada: desligar o laço com `NODE_ENV`, que também desligaria no `make dev` do CA14.

**Fontes da documentação:**

- Next.js 16.4.3 — doc local: `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/instrumentation.md` (`register` chamado uma vez por instância do servidor, antes de atender requisições; `NEXT_RUNTIME`) e `node_modules/next/dist/docs/01-app/02-guides/instrumentation.md` (import dinâmico do código só de Node).
- drizzle-orm 0.45.4 — não verificada nesta spec (`transaction`, `onConflictDoNothing().returning()`, `check`); conhecimento do modelo, com os padrões já usados no repositório (`onConflictDoUpdate` em `src/lib/push/service.ts`, `check` em `src/db/events-schema.ts`).
- PostgreSQL 18 — `timestamp at time zone 'America/Sao_Paulo'` para converter data e hora locais em `timestamptz`; não verificada nesta spec, conhecimento do modelo.

**ADR:** [docs/adr/0011-lembretes-e-agendador-no-servidor.md](../docs/adr/0011-lembretes-e-agendador-no-servidor.md) (aceito).

## Testes

- `src/lib/reminders/schema.test.ts` (unit): valores da lista, fora da lista, `"day-before"` x item com hora, tarefa sem data, mais de 1 lembrete. (CA3)
- `src/lib/reminders/due.test.ts` (unit): os casos do CA4, inclusive evento de vários dias e horário dos Ajustes vazio. (CA4)
- `src/lib/reminders/payload.test.ts` (unit): os quatro tipos de item do CA10, com "Hoje", "Amanhã" e data. (CA10)
- `src/lib/reminders/scheduler.db.test.ts` (banco de teste, `send` falso, `now` fixo): envio e gravação; segunda chamada sem reenvio; exclusões do CA6; `missed`; novo horário depois de envio; concorrência com `Promise.all`; status a partir do `SendResult`; linha `reminder.error` capturando o `process.stderr.write`. (CA5–CA9)
- `src/lib/reminders/scheduler.test.ts` (unit, timers falsos do Vitest): intervalo de 30 s, sem sobreposição de verificações, erro de uma verificação logado sem parar o laço. `src/instrumentation.test.ts`: condições de início do CA11.
- `src/lib/events/service.db.test.ts` e `src/lib/tasks/service.db.test.ts`: lembrete gravado com o item, removido com "Sem lembrete", mesmo `id` ao salvar de novo, removido ao tirar a data da tarefa, isolamento entre usuários. (CA2, CA13)
- `src/app/actions/*.test.ts` (sessão mockada): `requireSession()` antes de tudo nas actions novas e alteradas. (CA13)
- `src/db/migrations.db.test.ts`: as três tabelas e as restrições. (CA1)
- Componentes (`event-form.test.tsx`, `task-form.test.tsx`, `reminder-settings.test.tsx`): opções por tipo de item, campo desabilitado com o link, volta para "Sem lembrete" ao trocar o tipo de horário. (CA12)
- `e2e/reminders.spec.ts`: salvar o horário nos Ajustes, criar um evento com "15 minutos antes" e uma tarefa só com data com "No dia anterior", reabrir e conferir a seleção. (CA12)
- CA14 manual, local.
- Comandos: `make test`, `make lint` e `make e2e`.

## Riscos e dúvidas

- **Reinício do contêiner:** o laço para durante o deploy; o que vencer nesse intervalo sai na volta (até 1 hora) ou vira `missed`. O log mostra quantos.
- **`pending` órfão:** se o processo morrer entre a trava e o resultado, a linha fica `pending` e o lembrete não é reenviado. É raro, aparece no log, e reenviar arriscaria aviso em dobro.
- **Conversão de fuso:** a conversão fica no SQL, com `America/Sao_Paulo` explícito; os testes do CA4 rodam com `TZ` diferente do de São Paulo para pegar conversões pelo fuso da máquina.
- **Formulário de tarefa com edição parcial:** `reminders` ausente não mexe no lembrete, para as ações rápidas (concluir, mover de lista) não o apagarem.

## Histórico

- 2026-11-06: criação.
- 2026-11-06: aprovada.
