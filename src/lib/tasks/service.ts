import { and, asc, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import { task } from "@/db/schema";

import type { CreateTaskInput, TaskStatus, UpdateTaskInput } from "./schema";
import type { Task } from "./types";

// Camada de serviço das tarefas: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelas não excluídas; toda escrita renova updated_at.
// As funções que buscam uma tarefa devolvem null quando ela não existe, é de outro usuário ou foi excluída.

type TaskRow = typeof task.$inferSelect;

function toTask(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    dueDate: row.dueDate,
    // O Postgres devolve "HH:MM:SS"; as telas usam "HH:MM".
    dueTime: row.dueTime ? row.dueTime.slice(0, 5) : null,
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
  const [row] = await getDb()
    .insert(task)
    .values({
      userId,
      title: input.title,
      description: input.description ?? null,
      dueDate: input.dueDate ?? null,
      dueTime: input.dueTime ?? null,
    })
    .returning();
  return toTask(row);
}

export async function listTasks(
  userId: string,
  { status }: { status: TaskStatus },
): Promise<Task[]> {
  const owned = and(eq(task.userId, userId), isNull(task.deletedAt));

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

export async function getTask(userId: string, id: string) {
  const [row] = await getDb().select().from(task).where(activeTask(userId, id));
  return row ? toTask(row) : null;
}

export async function updateTask(
  userId: string,
  id: string,
  input: Omit<UpdateTaskInput, "id">,
) {
  const values: PgUpdateSetSource<typeof task> = {};
  if (input.title !== undefined) values.title = input.title;
  if (input.description !== undefined) values.description = input.description;
  if (input.dueDate !== undefined) values.dueDate = input.dueDate;
  if (input.dueTime !== undefined) values.dueTime = input.dueTime;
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
