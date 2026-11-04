import {
  and,
  asc,
  between,
  desc,
  eq,
  isNotNull,
  isNull,
  lt,
  sql,
} from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import { task } from "@/db/schema";
import { assertOwnList } from "@/lib/lists/service";

import type {
  CreateTaskInput,
  ListTasksInput,
  UpdateTaskInput,
} from "./schema";
import type { Task } from "./types";

// Camada de serviço das tarefas: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelas não excluídas; toda escrita renova updated_at.
// As funções que buscam uma tarefa devolvem null quando ela não existe, é de outro usuário ou foi excluída.
// Uma lista que não é do usuário, ou foi excluída, faz a criação e a edição lançarem ListNotFoundError.

type TaskRow = typeof task.$inferSelect;

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    // O Postgres devolve "HH:MM:SS"; as telas usam "HH:MM".
    dueTime: row.dueTime ? row.dueTime.slice(0, 5) : null,
    listId: row.listId,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function activeTask(userId: string, id: string) {
  return and(eq(task.id, id), eq(task.userId, userId), isNull(task.deletedAt));
}

async function updateActive(
  userId: string,
  id: string,
  values: PgUpdateSetSource<typeof task>,
) {
  const [row] = await getDb()
    .update(task)
    .set({ ...values, updatedAt: sql`now()` })
    .where(activeTask(userId, id))
    .returning();
  return row ? toTask(row) : null;
}

export async function createTask(
  userId: string,
  input: CreateTaskInput,
): Promise<Task> {
  await assertOwnList(userId, input.listId);

  const [row] = await getDb()
    .insert(task)
    .values({
      userId,
      title: input.title,
      description: input.description ?? null,
      dueDate: input.dueDate ?? null,
      dueTime: input.dueTime ?? null,
      listId: input.listId ?? null,
    })
    .returning();
  return toTask(row);
}

export async function listTasks(
  userId: string,
  { status, listId }: ListTasksInput,
): Promise<Task[]> {
  const owned = and(
    eq(task.userId, userId),
    isNull(task.deletedAt),
    listId === undefined
      ? undefined
      : listId === null
        ? isNull(task.listId)
        : eq(task.listId, listId),
  );

  const rows =
    status === "completed"
      ? await getDb()
          .select()
          .from(task)
          .where(and(owned, isNotNull(task.completedAt)))
          .orderBy(desc(task.completedAt))
      : await getDb()
          .select()
          .from(task)
          .where(and(owned, isNull(task.completedAt)))
          .orderBy(
            sql`${task.dueDate} asc nulls last`,
            sql`${task.dueTime} asc nulls first`,
            asc(task.createdAt),
          );

  return rows.map(toTask);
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
  return rows.map(toTask);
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
  return rows.map(toTask);
}

export async function getTask(userId: string, id: string) {
  const [row] = await getDb().select().from(task).where(activeTask(userId, id));
  return row ? toTask(row) : null;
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
  // Sem data não há hora: tirar o vencimento tira os dois.
  if (input.dueDate === null) values.dueTime = null;

  return updateActive(userId, id, values);
}

// Concluir de novo mantém a data da primeira conclusão.
export function completeTask(userId: string, id: string) {
  return updateActive(userId, id, {
    completedAt: sql`coalesce(${task.completedAt}, now())`,
  });
}

export function reopenTask(userId: string, id: string) {
  return updateActive(userId, id, { completedAt: null });
}

export function deleteTask(userId: string, id: string) {
  return updateActive(userId, id, { deletedAt: sql`now()` });
}
