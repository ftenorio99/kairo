import {
  and,
  asc,
  between,
  count,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import { task, taskList } from "@/db/schema";
import { addDays } from "@/lib/agenda/dates";
import type { DateRange } from "@/lib/api/params";
import type { ApiTask, ApiTaskOccurrence } from "@/lib/api/types";
import { nextRepeatDate, repeatDatesBetween } from "@/lib/events/recurrence";
import { assertOwnList } from "@/lib/lists/service";
import { reminderScheduleError } from "@/lib/reminders/schema";
import { matches } from "@/lib/search/normalize";
import {
  loadReminders,
  setItemReminders,
  type Executor,
} from "@/lib/reminders/service";
import type { ReminderValue } from "@/lib/reminders/types";

import {
  copyChecklist,
  deleteTaskChecklists,
  loadChecklists,
} from "./checklist";
import {
  TITLE_MAX,
  type CreateTaskInput,
  type ListTasksInput,
  type ReorderTaskInput,
  type TaskStatus,
  type UpdateTaskInput,
} from "./schema";
import type { TaskExportRow } from "./csv";
import { todayInSaoPaulo } from "./format";
import type { ChecklistItem, Task } from "./types";

// Camada de serviço das tarefas: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelas não excluídas; toda escrita renova updated_at,
// menos a reordenação manual (reorderTask).
// As funções que buscam uma tarefa devolvem null quando ela não existe, é de outro usuário ou foi excluída.
// Uma lista que não é do usuário, ou foi excluída, faz a criação e a edição lançarem ListNotFoundError.

type TaskRow = typeof task.$inferSelect;

function toTask(
  row: TaskRow,
  reminders: ReminderValue[] = [],
  checklist: ChecklistItem[] = [],
): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    // O Postgres devolve "HH:MM:SS"; as telas usam "HH:MM".
    dueTime: row.dueTime ? row.dueTime.slice(0, 5) : null,
    listId: row.listId,
    priority: row.priority,
    repeat: row.repeat,
    repeatUntil: row.repeatUntil,
    completedAt: row.completedAt,
    reminders,
    checklist,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function activeTask(userId: string, id: string) {
  return and(eq(task.id, id), eq(task.userId, userId), isNull(task.deletedAt));
}

async function updateRow(
  db: Executor,
  userId: string,
  id: string,
  values: PgUpdateSetSource<typeof task>,
) {
  const [row] = await db
    .update(task)
    .set({ ...values, updatedAt: sql`now()` })
    .where(activeTask(userId, id))
    .returning();
  return row ?? null;
}

// Junta os lembretes ativos e os itens de checklist às tarefas, em uma consulta para cada.
async function withReminders(db: Executor, rows: TaskRow[]): Promise<Task[]> {
  const ids = rows.map((row) => row.id);
  // Em sequência: dentro de uma transação há uma conexão só.
  const reminders = await loadReminders(db, "task", ids);
  const checklists = await loadChecklists(db, ids);
  return rows.map((row) =>
    toTask(row, reminders.get(row.id) ?? [], checklists.get(row.id) ?? []),
  );
}

// Abertas e não excluídas do usuário no grupo de vencimento `dueDate` (SPEC-125): a mesma
// data, ou todas as sem data quando `dueDate` é null.
function openInGroup(userId: string, dueDate: string | null) {
  return and(
    eq(task.userId, userId),
    isNull(task.deletedAt),
    isNull(task.completedAt),
    sql`${task.dueDate} is not distinct from ${dueDate}`,
  );
}

// Posição de quem entra no grupo (tarefa nova, data ou prioridade nova, reaberta): o fim
// do grupo.
async function endOfGroup(
  db: Executor,
  userId: string,
  dueDate: string | null,
): Promise<number> {
  const [{ next }] = await db
    .select({ next: sql<number>`coalesce(max(${task.position}), -1) + 1` })
    .from(task)
    .where(openInGroup(userId, dueDate));
  return Number(next);
}

// Grava os lembretes pedidos ou, sem pedido, mantém só os que ainda combinam com o
// vencimento: a tarefa que perde a data perde os lembretes (SPEC-26).
async function saveReminders(
  db: Executor,
  userId: string,
  row: TaskRow,
  requested: ReminderValue[] | undefined,
) {
  const schedule = {
    hasDate: row.dueDate !== null,
    timed: row.dueTime !== null,
  };
  const current =
    requested ??
    ((await loadReminders(db, "task", [row.id])).get(row.id) ?? []).filter(
      (value) => reminderScheduleError([value], schedule) === null,
    );
  const values = schedule.hasDate ? current : [];
  return setItemReminders(db, userId, { kind: "task", id: row.id }, values);
}

export async function createTask(
  userId: string,
  input: CreateTaskInput,
): Promise<Task> {
  await assertOwnList(userId, input.listId);

  return getDb().transaction(async (tx) => {
    const dueDate = input.dueDate ?? null;
    const [row] = await tx
      .insert(task)
      .values({
        userId,
        position: await endOfGroup(tx, userId, dueDate),
        title: input.title,
        description: input.description ?? null,
        dueDate,
        dueTime: input.dueTime ?? null,
        listId: input.listId ?? null,
        priority: input.priority ?? "medium",
        // A regra parte do vencimento (SPEC-51): o Até só existe com uma repetição.
        repeat: input.repeat ?? null,
        repeatUntil: input.repeat ? (input.repeatUntil ?? null) : null,
      })
      .returning();
    const reminders = await setItemReminders(
      tx,
      userId,
      { kind: "task", id: row.id },
      input.reminders ?? [],
    );
    return toTask(row, reminders);
  });
}

const COPY_SUFFIX = " (cópia)";

// Duplica uma tarefa (#198): uma tarefa nova e aberta, no fim do grupo do vencimento, com
// título, descrição, lista, prioridade, data e hora da original e o checklist desmarcado.
// Lembretes e repetição não vêm. A original não muda. Devolve null se ela não existe, é de
// outro usuário ou foi excluída.
export function duplicateTask(
  userId: string,
  id: string,
): Promise<Task | null> {
  return getDb().transaction(async (tx) => {
    const [original] = await tx
      .select()
      .from(task)
      .where(activeTask(userId, id));
    if (!original) return null;

    // Lista arquivada não recebe tarefa nova (#189): a cópia nasce sem lista (#201).
    let listId = original.listId;
    if (listId) {
      const [list] = await tx
        .select({ archivedAt: taskList.archivedAt })
        .from(taskList)
        .where(eq(taskList.id, listId));
      if (list?.archivedAt) listId = null;
    }

    // O título com o sufixo respeita o limite: é o original que perde o fim, não o sufixo.
    const title =
      original.title.slice(0, TITLE_MAX - COPY_SUFFIX.length) + COPY_SUFFIX;
    const [row] = await tx
      .insert(task)
      .values({
        userId,
        position: await endOfGroup(tx, userId, original.dueDate),
        title,
        description: original.description,
        dueDate: original.dueDate,
        dueTime: original.dueTime,
        listId,
        priority: original.priority,
      })
      .returning();
    const checklist = await copyChecklist(tx, userId, original.id, row.id);
    return toTask(row, [], checklist);
  });
}

// Caixa de entrada (SPEC-71): calculada pelos dados, sem lista e sem data. Usada pela
// listagem e pela contagem do menu (#140), para as duas não divergirem.
function inInbox() {
  return and(isNull(task.listId), isNull(task.dueDate));
}

export async function listTasks(
  userId: string,
  { status, listId, inbox }: ListTasksInput,
): Promise<Task[]> {
  const owned = and(
    eq(task.userId, userId),
    isNull(task.deletedAt),
    inbox
      ? inInbox()
      : listId === undefined
        ? undefined
        : listId === null
          ? isNull(task.listId)
          : eq(task.listId, listId),
  );

  return selectTasks(owned, status, { byPriority: true });
}

// Quantas tarefas abertas estão na caixa de entrada do usuário: o número ao lado de
// "Tarefas" no menu (#140). As concluídas não contam, porque não pedem organização.
export async function countInboxTasks(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ total: count() })
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        isNull(task.deletedAt),
        isNull(task.completedAt),
        inInbox(),
      ),
    );
  return row.total;
}

// Pendentes de cada lista do usuário no filtro de /tarefas (#147): tarefas abertas e não
// excluídas, numa única consulta agrupada por lista. Uma lista sem pendentes não aparece
// no resultado e vale 0.
export async function countOpenTasksByList(
  userId: string,
): Promise<Record<string, number>> {
  const rows = await getDb()
    .select({ listId: task.listId, total: count() })
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        isNull(task.deletedAt),
        isNull(task.completedAt),
        isNotNull(task.listId),
      ),
    )
    .groupBy(task.listId);
  const counts: Record<string, number> = {};
  for (const row of rows) {
    if (row.listId) counts[row.listId] = row.total;
  }
  return counts;
}

// Quantas tarefas não excluídas do usuário foram concluídas de `startDate` (inclusive) até
// `endDate` (exclusive), datas "AAAA-MM-DD" em America/Sao_Paulo, qualquer que seja o
// vencimento. O intervalo vai da 00:00 de `startDate` até antes da 00:00 de `endDate`, com o
// fuso calculado pelo Postgres, como em monthlySpend; a coluna fica comparável direto.
export async function countTasksCompletedBetween(
  userId: string,
  startDate: string,
  endDate: string,
): Promise<number> {
  const [row] = await getDb()
    .select({ total: count() })
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        isNull(task.deletedAt),
        sql`${task.completedAt} >= (${startDate}::date::timestamp at time zone 'America/Sao_Paulo')`,
        sql`${task.completedAt} < (${endDate}::date::timestamp at time zone 'America/Sao_Paulo')`,
      ),
    );
  return row.total;
}

// As concluídas no dia `date`: o "N concluídas hoje" da visão do dia (#158).
export async function countTasksCompletedOn(
  userId: string,
  date: string,
): Promise<number> {
  return countTasksCompletedBetween(userId, date, addDays(date, 1));
}

// Prioridade como número, para ordenar: alta antes de média, média antes de baixa.
const priorityRank = sql`case ${task.priority} when 'high' then 0 when 'medium' then 1 else 2 end`;

// Tarefas abertas ou concluídas que atendem a `where`. As concluídas saem pela conclusão
// mais recente. As abertas saem por data (sem data no fim) e, dentro dela, na ordem manual
// de /tarefas: posição e criação (SPEC-125; vale também na busca, SPEC-128). Com
// `byPriority` (só em /tarefas), a prioridade ordena dentro da data, antes da posição.
async function selectTasks(
  where: SQL | undefined,
  status: TaskStatus,
  { byPriority = false }: { byPriority?: boolean } = {},
): Promise<Task[]> {
  const rows =
    status === "completed"
      ? await getDb()
          .select()
          .from(task)
          .where(and(where, isNotNull(task.completedAt)))
          .orderBy(desc(task.completedAt))
      : await getDb()
          .select()
          .from(task)
          .where(and(where, isNull(task.completedAt)))
          .orderBy(
            sql`${task.dueDate} asc nulls last`,
            ...(byPriority ? [asc(priorityRank)] : []),
            asc(task.position),
            asc(task.createdAt),
          );

  return withReminders(getDb(), rows);
}

// Busca (SPEC-72): tarefas do usuário com o texto, já normalizado por normalizeSearch, no
// título ou na descrição, sem diferença de maiúsculas nem de acentos.
export async function searchTasks(
  userId: string,
  query: string,
): Promise<{ open: Task[]; completed: Task[] }> {
  const where = and(
    eq(task.userId, userId),
    isNull(task.deletedAt),
    or(matches(task.title, query), matches(task.description, query)),
  );
  const [open, completed] = await Promise.all([
    selectTasks(where, "open"),
    selectTasks(where, "completed"),
  ]);
  return { open, completed };
}

// Tarefas abertas e concluídas com vencimento entre `from` e `to`, inclusive (agenda, SPEC-17).
// Em cada dia, as abertas vêm pela ordem manual e depois as concluídas, a mais recente
// primeiro; a hora não ordena (SPEC-128).
export async function listTasksInRange(
  userId: string,
  from: string,
  to: string,
): Promise<Task[]> {
  const rows = await getDb()
    .select()
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        isNull(task.deletedAt),
        between(task.dueDate, from, to),
      ),
    )
    .orderBy(
      asc(task.dueDate),
      sql`${task.completedAt} is not null`,
      sql`case when ${task.completedAt} is null then ${task.position} end asc`,
      desc(task.completedAt),
      asc(task.createdAt),
    );
  return withReminders(getDb(), rows);
}

// Abertas que venceram antes de `today`: por vencimento e, no mesmo dia, pela ordem manual
// (SPEC-128).
export async function listOverdueTasks(
  userId: string,
  today: string,
): Promise<Task[]> {
  const rows = await getDb()
    .select()
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        isNull(task.deletedAt),
        isNull(task.completedAt),
        lt(task.dueDate, today),
      ),
    )
    .orderBy(asc(task.dueDate), asc(task.position), asc(task.createdAt));
  return withReminders(getDb(), rows);
}

export async function getTask(userId: string, id: string) {
  const db = getDb();
  const [row] = await db.select().from(task).where(activeTask(userId, id));
  if (!row) return null;
  const [found] = await withReminders(db, [row]);
  return found;
}

export async function updateTask(
  userId: string,
  id: string,
  input: Omit<UpdateTaskInput, "id">,
) {
  // Uma tarefa que já está numa lista arquivada pode ser salva mantendo o vínculo.
  const keepListId = input.listId
    ? (
        await getDb()
          .select({ listId: task.listId })
          .from(task)
          .where(activeTask(userId, id))
      )[0]?.listId
    : undefined;
  await assertOwnList(userId, input.listId, { keepListId });

  const values: PgUpdateSetSource<typeof task> = {};
  if (input.title !== undefined) values.title = input.title;
  if (input.description !== undefined) values.description = input.description;
  if (input.dueDate !== undefined) values.dueDate = input.dueDate;
  if (input.dueTime !== undefined) values.dueTime = input.dueTime;
  if (input.listId !== undefined) values.listId = input.listId;
  if (input.priority !== undefined) values.priority = input.priority;
  if (input.repeat !== undefined) values.repeat = input.repeat;
  if (input.repeatUntil !== undefined) values.repeatUntil = input.repeatUntil;
  // Sem repetição não há Até.
  if (input.repeat === null) values.repeatUntil = null;
  // Sem data não há hora nem repetição: tirar o vencimento tira os três (SPEC-51).
  if (input.dueDate === null) {
    values.dueTime = null;
    values.repeat = null;
    values.repeatUntil = null;
  }

  return getDb().transaction(async (tx) => {
    // Mudar a data leva a tarefa para o fim do grupo da nova data (SPEC-125), e mudar a
    // prioridade de uma aberta também a leva para o fim; os mesmos valores de antes mantêm
    // a posição. A trava evita que outra escrita mude a tarefa no meio.
    if (input.dueDate !== undefined || input.priority !== undefined) {
      const [current] = await tx
        .select({
          dueDate: task.dueDate,
          priority: task.priority,
          completedAt: task.completedAt,
        })
        .from(task)
        .where(activeTask(userId, id))
        .for("update");
      if (current) {
        const dueDate =
          input.dueDate === undefined ? current.dueDate : input.dueDate;
        const newPriority =
          input.priority !== undefined &&
          input.priority !== current.priority &&
          !current.completedAt;
        if (dueDate !== current.dueDate || newPriority) {
          values.position = await endOfGroup(tx, userId, dueDate);
        }
      }
    }
    const row = await updateRow(tx, userId, id, values);
    if (!row) return null;
    const reminders = await saveReminders(tx, userId, row, input.reminders);
    const checklists = await loadChecklists(tx, [row.id]);
    return toTask(row, reminders, checklists.get(row.id) ?? []);
  });
}

// Concluir de novo mantém a data da primeira conclusão. Numa tarefa recorrente (F10,
// SPEC-51, ADR 0014), a regra sai da concluída e vai para a próxima tarefa da série, criada
// com a próxima data, os mesmos campos e lembretes e o checklist desmarcado (#180).
// `today` é "AAAA-MM-DD" em
// America/Sao_Paulo. Com `dueDate` (SPEC-121), só conclui se o vencimento da tarefa for esse:
// a API usa isso para recusar as ocorrências virtuais, que têm o id da tarefa aberta.
// Devolve a tarefa e a próxima da série, ou next null quando não nasceu outra (tarefa
// simples, fim da regra ou conclusão repetida).
export function completeTaskWithNext(
  userId: string,
  id: string,
  today: string = todayInSaoPaulo(),
  dueDate?: string,
): Promise<{ task: Task; next: Task | null } | null> {
  const target =
    dueDate === undefined
      ? activeTask(userId, id)
      : and(activeTask(userId, id), eq(task.dueDate, dueDate));

  return getDb().transaction(async (tx) => {
    // O update trava a linha até o fim da transação: uma conclusão simultânea espera,
    // encontra completed_at preenchido e não cria outra tarefa (SPEC-51, CA4).
    const [row] = await tx
      .update(task)
      .set({ completedAt: sql`now()`, updatedAt: sql`now()` })
      .where(and(target, isNull(task.completedAt)))
      .returning();

    // Já concluída (ou inexistente): só renova updated_at, como antes, sem criar tarefa.
    if (!row) {
      const [current] = await tx
        .update(task)
        .set({ updatedAt: sql`now()` })
        .where(target)
        .returning();
      if (!current) return null;
      const [unchanged] = await withReminders(tx, [current]);
      return { task: unchanged, next: null };
    }

    const reminders =
      (await loadReminders(tx, "task", [row.id])).get(row.id) ?? [];
    const checklist = (await loadChecklists(tx, [row.id])).get(row.id) ?? [];
    if (!row.repeat || !row.dueDate) {
      return { task: toTask(row, reminders, checklist), next: null };
    }

    const completed = await updateRow(tx, userId, row.id, {
      repeat: null,
      repeatUntil: null,
    });

    const nextDue = nextRepeatDate(
      { repeat: row.repeat, repeatUntil: row.repeatUntil },
      row.dueDate,
      today,
    );
    let next: Task | null = null;
    if (nextDue) {
      const [nextRow] = await tx
        .insert(task)
        .values({
          userId,
          // A próxima da série entra no fim do grupo da nova data (SPEC-125).
          position: await endOfGroup(tx, userId, nextDue),
          title: row.title,
          description: row.description,
          listId: row.listId,
          priority: row.priority,
          dueDate: nextDue,
          dueTime: row.dueTime,
          repeat: row.repeat,
          repeatUntil: row.repeatUntil,
        })
        .returning();
      const nextReminders = await setItemReminders(
        tx,
        userId,
        { kind: "task", id: nextRow.id },
        reminders,
      );
      const nextChecklist = await copyChecklist(tx, userId, row.id, nextRow.id);
      next = toTask(nextRow, nextReminders, nextChecklist);
    }

    return { task: toTask(completed ?? row, reminders, checklist), next };
  });
}

// Conclusão pelas telas: o mesmo efeito, devolvendo só a tarefa concluída.
export async function completeTask(
  userId: string,
  id: string,
  today: string = todayInSaoPaulo(),
): Promise<Task | null> {
  const result = await completeTaskWithNext(userId, id, today);
  return result?.task ?? null;
}

// Reabrir uma concluída a põe no fim do grupo do seu vencimento (SPEC-125); reabrir uma
// tarefa já aberta só renova updated_at, como antes.
export function reopenTask(userId: string, id: string): Promise<Task | null> {
  return getDb().transaction(async (tx) => {
    const [current] = await tx
      .select({ dueDate: task.dueDate, completedAt: task.completedAt })
      .from(task)
      .where(activeTask(userId, id))
      .for("update");
    if (!current) return null;
    const values: PgUpdateSetSource<typeof task> = { completedAt: null };
    if (current.completedAt) {
      values.position = await endOfGroup(tx, userId, current.dueDate);
    }
    const row = await updateRow(tx, userId, id, values);
    if (!row) return null;
    const [reopened] = await withReminders(tx, [row]);
    return reopened;
  });
}

// Ordem manual de /tarefas (SPEC-125): põe a tarefa `id` antes ou depois de `targetId`,
// que precisa ser do mesmo grupo (abertas e não excluídas do usuário com o mesmo
// vencimento) e ter a mesma prioridade, e renumera o grupo de vencimento de 0 a n-1.
// Devolve false, sem escrever nada, se uma das duas não está no grupo (outro grupo,
// concluída, excluída, de outro usuário, inexistente), se as prioridades diferem ou se
// são a mesma. Não renova updated_at, uma exceção ao ADR 0004: a posição não sai na
// API, e renovar marcaria o grupo inteiro como alterado na sincronização (ADR 0016).
export function reorderTask(
  userId: string,
  { id, targetId, placement }: ReorderTaskInput,
): Promise<boolean> {
  if (id === targetId) return Promise.resolve(false);

  return getDb().transaction(async (tx) => {
    const [moving] = await tx
      .select({ dueDate: task.dueDate })
      .from(task)
      .where(and(activeTask(userId, id), isNull(task.completedAt)));
    if (!moving) return false;

    // Trava o grupo inteiro: dois arrastos simultâneos no mesmo dia são feitos um depois do outro.
    const group = await tx
      .select({
        id: task.id,
        position: task.position,
        priority: task.priority,
      })
      .from(task)
      .where(openInGroup(userId, moving.dueDate))
      .orderBy(asc(task.position), asc(task.createdAt))
      .for("update");

    const movingRow = group.find((row) => row.id === id);
    const targetRow = group.find((row) => row.id === targetId);
    if (!movingRow || !targetRow) return false;
    if (movingRow.priority !== targetRow.priority) return false;

    const ids = group.map((row) => row.id);

    const order = ids.filter((rowId) => rowId !== id);
    const at = order.indexOf(targetId) + (placement === "after" ? 1 : 0);
    order.splice(at, 0, id);

    const current = new Map(group.map((row) => [row.id, row.position]));
    for (const [position, rowId] of order.entries()) {
      if (current.get(rowId) === position) continue;
      await tx.update(task).set({ position }).where(eq(task.id, rowId));
    }
    return true;
  });
}

// Hora em "HH:MM:SS" (ou null): a mais cedo primeiro e a sem hora por último.
function compareDueTime(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return a < b ? -1 : 1;
}

// Botão "Ordenar por data/hora" de /tarefas: dentro de cada vencimento, as abertas
// vão da hora mais cedo para a mais tarde, e as sem hora ficam no fim, na ordem manual atual.
// Grava a posição de cada grupo de 0 a n-1, só nas tarefas que mudam, sem renovar updated_at
// (como a reordenação manual). Devolve quantas posições mudaram.
export function sortTasksByDueTime(userId: string): Promise<number> {
  return getDb().transaction(async (tx) => {
    const rows = await tx
      .select({
        id: task.id,
        dueDate: task.dueDate,
        dueTime: task.dueTime,
        position: task.position,
      })
      .from(task)
      .where(
        and(
          eq(task.userId, userId),
          isNull(task.deletedAt),
          isNull(task.completedAt),
          isNotNull(task.dueDate),
        ),
      )
      .orderBy(asc(task.dueDate), asc(task.position), asc(task.createdAt))
      .for("update");

    const groups = new Map<string, typeof rows>();
    for (const row of rows) {
      if (!row.dueDate) continue;
      const group = groups.get(row.dueDate) ?? [];
      group.push(row);
      groups.set(row.dueDate, group);
    }

    let changed = 0;
    for (const group of groups.values()) {
      // O sort é estável: entre horas iguais (ou ausentes), vale a ordem manual atual.
      const sorted = [...group].sort((a, b) =>
        compareDueTime(a.dueTime, b.dueTime),
      );
      for (const [position, row] of sorted.entries()) {
        if (row.position === position) continue;
        await tx.update(task).set({ position }).where(eq(task.id, row.id));
        changed += 1;
      }
    }
    return changed;
  });
}

// Exclui a tarefa e, na mesma transação, os itens do checklist dela (#180). A tarefa
// devolvida traz os itens que tinha.
export function deleteTask(userId: string, id: string): Promise<Task | null> {
  return getDb().transaction(async (tx) => {
    const row = await updateRow(tx, userId, id, { deletedAt: sql`now()` });
    if (!row) return null;
    const [deleted] = await withReminders(tx, [row]);
    await deleteTaskChecklists(tx, [row.id]);
    return deleted;
  });
}

// Botão "Limpar concluídas" de /tarefas (#141): exclui, num update só, as concluídas e não
// excluídas da lista `listId` do usuário, renovando updated_at para o "alterados desde"
// (ADR 0016). As abertas, inclusive a tarefa aberta de uma série recorrente, ficam. Como em
// deleteTask, os lembretes não são apagados e os itens de checklist são excluídos na mesma
// transação. Lança ListNotFoundError se a lista não for do usuário ou estiver excluída.
// Devolve quantas tarefas excluiu.
export async function deleteCompletedInList(
  userId: string,
  listId: string,
): Promise<number> {
  await assertOwnList(userId, listId, { keepListId: listId });

  return getDb().transaction(async (tx) => {
    const rows = await tx
      .update(task)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(
        and(
          eq(task.userId, userId),
          eq(task.listId, listId),
          isNotNull(task.completedAt),
          isNull(task.deletedAt),
        ),
      )
      .returning({ id: task.id });
    await deleteTaskChecklists(
      tx,
      rows.map((row) => row.id),
    );
    return rows.length;
  });
}

// Item da API (ADR 0016): os campos da tarefa, sem os lembretes, mais deletedAt.
function toApiTask(item: Task, deletedAt: Date | null): ApiTask {
  return {
    id: item.id,
    title: item.title,
    description: item.description,
    dueDate: item.dueDate,
    dueTime: item.dueTime,
    listId: item.listId,
    priority: item.priority,
    repeat: item.repeat,
    repeatUntil: item.repeatUntil,
    completedAt: item.completedAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    deletedAt,
  };
}

// Conclusão pela API (SPEC-121, ADR 0020): o efeito do checkbox do app, com a concluída e a
// próxima da série no formato da API. `dueDate` (o parâmetro vencimento) restringe a
// conclusão à tarefa com esse vencimento. null quando a tarefa não existe, é de outro
// usuário, foi excluída ou tem outro vencimento. Só tarefas não excluídas são concluídas,
// então o deletedAt é sempre null.
export async function completeTaskForApi(
  userId: string,
  id: string,
  dueDate: string | null,
  today: string = todayInSaoPaulo(),
): Promise<{ data: ApiTask; next: ApiTask | null } | null> {
  const result = await completeTaskWithNext(
    userId,
    id,
    today,
    dueDate ?? undefined,
  );
  if (!result) return null;
  return {
    data: toApiTask(result.task, null),
    next: result.next ? toApiTask(result.next, null) : null,
  };
}

// Tarefas para a API de leitura (SPEC-70, ADR 0016), abertas e concluídas, sem lembretes.
// Sem since, só as não excluídas. Com since, as alteradas depois dele, inclusive as
// excluídas, que vêm com deletedAt. Com range (SPEC-80), as mesmas linhas com virtual false,
// seguidas das ocorrências futuras das recorrentes abertas, com virtual true. Sem range, o
// formato é o da SPEC-70, sem o campo virtual.
export async function listTasksForApi(
  userId: string,
  since: Date | null,
): Promise<ApiTask[]>;
export async function listTasksForApi(
  userId: string,
  since: Date | null,
  range: DateRange | null,
): Promise<ApiTask[] | ApiTaskOccurrence[]>;
export async function listTasksForApi(
  userId: string,
  since: Date | null,
  range: DateRange | null = null,
): Promise<ApiTask[] | ApiTaskOccurrence[]> {
  const rows = await getDb()
    .select()
    .from(task)
    .where(
      and(
        eq(task.userId, userId),
        since ? gt(task.updatedAt, since) : isNull(task.deletedAt),
      ),
    )
    .orderBy(asc(task.updatedAt), asc(task.id));
  const items = rows.map((row) => toApiTask(toTask(row), row.deletedAt));
  if (!range) return items;
  return [
    ...items.map((item) => ({ ...item, virtual: false })),
    ...virtualOccurrences(items, range, todayInSaoPaulo()),
  ];
}

// Ocorrências futuras das tarefas recorrentes abertas e não excluídas dentro do intervalo
// (SPEC-80): uma por data de repeatDatesBetween, com o id e os campos da tarefa aberta,
// o dueDate da ocorrência e virtual true. Ordem: dueDate e id.
function virtualOccurrences(
  items: ApiTask[],
  { from, to }: DateRange,
  today: string,
): ApiTaskOccurrence[] {
  return items
    .flatMap((item) => {
      if (!item.repeat || !item.dueDate) return [];
      if (item.completedAt || item.deletedAt) return [];
      const rule = { repeat: item.repeat, repeatUntil: item.repeatUntil };
      return repeatDatesBetween(rule, item.dueDate, today, from, to).map(
        (dueDate) => ({ ...item, dueDate, virtual: true }),
      );
    })
    .sort(
      (a, b) =>
        a.dueDate!.localeCompare(b.dueDate!) || a.id.localeCompare(b.id),
    );
}

// Tarefas para a exportação em CSV (SPEC-185, ADR 0016): as ativas do usuário, abertas e
// concluídas, sem as ocorrências virtuais, na ordem da API (updated_at e id). A lista vem de
// um left join com as não excluídas; sem lista, listName é null.
export async function listTasksForExport(
  userId: string,
): Promise<TaskExportRow[]> {
  const rows = await getDb()
    .select({
      title: task.title,
      description: task.description,
      listName: taskList.name,
      dueDate: task.dueDate,
      completedAt: task.completedAt,
    })
    .from(task)
    .leftJoin(
      taskList,
      and(eq(taskList.id, task.listId), isNull(taskList.deletedAt)),
    )
    .where(and(eq(task.userId, userId), isNull(task.deletedAt)))
    .orderBy(asc(task.updatedAt), asc(task.id));
  return rows.map(({ completedAt, ...row }) => ({
    ...row,
    completed: completedAt !== null,
  }));
}
