import {
  and,
  asc,
  between,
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
import { task } from "@/db/schema";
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

import type {
  CreateTaskInput,
  ListTasksInput,
  TaskStatus,
  UpdateTaskInput,
} from "./schema";
import { todayInSaoPaulo } from "./format";
import type { Task } from "./types";

// Camada de serviço das tarefas: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelas não excluídas; toda escrita renova updated_at.
// As funções que buscam uma tarefa devolvem null quando ela não existe, é de outro usuário ou foi excluída.
// Uma lista que não é do usuário, ou foi excluída, faz a criação e a edição lançarem ListNotFoundError.

type TaskRow = typeof task.$inferSelect;

function toTask(row: TaskRow, reminders: ReminderValue[] = []): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    // O Postgres devolve "HH:MM:SS"; as telas usam "HH:MM".
    dueTime: row.dueTime ? row.dueTime.slice(0, 5) : null,
    listId: row.listId,
    repeat: row.repeat,
    repeatUntil: row.repeatUntil,
    completedAt: row.completedAt,
    reminders,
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

// Junta os lembretes ativos às tarefas, em uma consulta só.
async function withReminders(db: Executor, rows: TaskRow[]): Promise<Task[]> {
  const reminders = await loadReminders(
    db,
    "task",
    rows.map((row) => row.id),
  );
  return rows.map((row) => toTask(row, reminders.get(row.id) ?? []));
}

// Mudanças que não mexem no vencimento nem nos lembretes (concluir, reabrir, excluir).
async function updateActive(
  userId: string,
  id: string,
  values: PgUpdateSetSource<typeof task>,
) {
  const db = getDb();
  const row = await updateRow(db, userId, id, values);
  if (!row) return null;
  const [updated] = await withReminders(db, [row]);
  return updated;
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
    const [row] = await tx
      .insert(task)
      .values({
        userId,
        title: input.title,
        description: input.description ?? null,
        dueDate: input.dueDate ?? null,
        dueTime: input.dueTime ?? null,
        listId: input.listId ?? null,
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

export async function listTasks(
  userId: string,
  { status, listId, inbox }: ListTasksInput,
): Promise<Task[]> {
  const owned = and(
    eq(task.userId, userId),
    isNull(task.deletedAt),
    // Caixa de entrada (SPEC-71): calculada pelos dados, sem lista e sem data.
    inbox
      ? and(isNull(task.listId), isNull(task.dueDate))
      : listId === undefined
        ? undefined
        : listId === null
          ? isNull(task.listId)
          : eq(task.listId, listId),
  );

  return selectTasks(owned, status);
}

// Tarefas abertas ou concluídas que atendem a `where`, nas ordens de /tarefas: as abertas
// por data, hora (sem hora antes) e criação; as concluídas pela conclusão mais recente.
async function selectTasks(
  where: SQL | undefined,
  status: TaskStatus,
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
            sql`${task.dueTime} asc nulls first`,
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
      sql`${task.dueTime} asc nulls first`,
      asc(task.createdAt),
    );
  return withReminders(getDb(), rows);
}

// Abertas que venceram antes de `today`: por vencimento, as sem hora antes, depois a criação.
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
    .orderBy(
      asc(task.dueDate),
      sql`${task.dueTime} asc nulls first`,
      asc(task.createdAt),
    );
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
  await assertOwnList(userId, input.listId);

  const values: PgUpdateSetSource<typeof task> = {};
  if (input.title !== undefined) values.title = input.title;
  if (input.description !== undefined) values.description = input.description;
  if (input.dueDate !== undefined) values.dueDate = input.dueDate;
  if (input.dueTime !== undefined) values.dueTime = input.dueTime;
  if (input.listId !== undefined) values.listId = input.listId;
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
    const row = await updateRow(tx, userId, id, values);
    if (!row) return null;
    const reminders = await saveReminders(tx, userId, row, input.reminders);
    return toTask(row, reminders);
  });
}

// Concluir de novo mantém a data da primeira conclusão. Numa tarefa recorrente (F10,
// SPEC-51, ADR 0014), a regra sai da concluída e vai para a próxima tarefa da série, criada
// com a próxima data e os mesmos campos e lembretes. `today` é "AAAA-MM-DD" em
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
    if (!row.repeat || !row.dueDate) {
      return { task: toTask(row, reminders), next: null };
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
          title: row.title,
          description: row.description,
          listId: row.listId,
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
      next = toTask(nextRow, nextReminders);
    }

    return { task: toTask(completed ?? row, reminders), next };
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

export function reopenTask(userId: string, id: string) {
  return updateActive(userId, id, { completedAt: null });
}

export function deleteTask(userId: string, id: string) {
  return updateActive(userId, id, { deletedAt: sql`now()` });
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
