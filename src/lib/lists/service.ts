import { and, asc, count, eq, gt, isNotNull, isNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { task, taskList } from "@/db/schema";
import type { ApiTaskList } from "@/lib/api/types";

import type { CreateListInput, RenameListInput } from "./schema";
import type { TaskList } from "./types";

// Camada de serviço das listas: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelas não excluídas; toda escrita renova updated_at.
// As funções que buscam uma lista devolvem null quando ela não existe, é de outro usuário ou foi excluída.

export const LIST_NAME_TAKEN = "Já existe uma lista com esse nome.";
export const LIST_NOT_FOUND = "Lista não encontrada.";

// Nome repetido, sem diferença de maiúsculas, entre as listas não excluídas do usuário.
// Vem do índice único do banco, para valer também com duas abas ao mesmo tempo.
export class ListNameTakenError extends Error {
  constructor() {
    super(LIST_NAME_TAKEN);
    this.name = "ListNameTakenError";
  }
}

// Uma tarefa apontou para uma lista que não existe, foi excluída ou é de outro usuário.
export class ListNotFoundError extends Error {
  constructor() {
    super(LIST_NOT_FOUND);
    this.name = "ListNotFoundError";
  }
}

type TaskListRow = typeof taskList.$inferSelect;

function toTaskList(row: TaskListRow): TaskList {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    archivedAt: row.archivedAt,
  };
}

function activeList(userId: string, id: string) {
  return and(
    eq(taskList.id, id),
    eq(taskList.userId, userId),
    isNull(taskList.deletedAt),
  );
}

function isNameTaken(error: unknown) {
  return (
    error instanceof Error &&
    (error.cause as { constraint_name?: string } | undefined)
      ?.constraint_name === "task_list_user_name_unique"
  );
}

async function withNameCheck<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    if (isNameTaken(error)) throw new ListNameTakenError();
    throw error;
  }
}

// Ativas e arquivadas: as telas separam pelo archivedAt. As arquivadas entram para as
// tarefas delas continuarem mostrando o nome da lista.
export async function listLists(userId: string): Promise<TaskList[]> {
  const rows = await getDb()
    .select()
    .from(taskList)
    .where(and(eq(taskList.userId, userId), isNull(taskList.deletedAt)))
    .orderBy(sql`lower(${taskList.name})`, asc(taskList.createdAt));
  return rows.map(toTaskList);
}

export async function getList(userId: string, id: string) {
  const [row] = await getDb()
    .select()
    .from(taskList)
    .where(activeList(userId, id));
  return row ? toTaskList(row) : null;
}

// Lança ListNotFoundError se a lista não for do usuário, estiver excluída ou arquivada
// (lista arquivada não recebe tarefa nova), salvo se for a keepListId, a lista que a
// tarefa já tem. Um listId null ou ausente (tarefa sem lista) passa direto.
export async function assertOwnList(
  userId: string,
  listId: string | null | undefined,
  { keepListId }: { keepListId?: string | null } = {},
) {
  if (listId == null) return;
  const found = await getList(userId, listId);
  if (!found || (found.archivedAt && listId !== keepListId)) {
    throw new ListNotFoundError();
  }
}

export async function createList(
  userId: string,
  input: CreateListInput,
): Promise<TaskList> {
  const [row] = await withNameCheck(() =>
    getDb().insert(taskList).values({ userId, name: input.name }).returning(),
  );
  return toTaskList(row);
}

export async function renameList(
  userId: string,
  id: string,
  input: Omit<RenameListInput, "id">,
) {
  const [row] = await withNameCheck(() =>
    getDb()
      .update(taskList)
      .set({ name: input.name, updatedAt: sql`now()` })
      .where(activeList(userId, id))
      .returning(),
  );
  return row ? toTaskList(row) : null;
}

// Arquiva a lista ativa, sem mexer nas tarefas dela. Devolve null se ela não existe, não é
// do usuário, foi excluída ou já está arquivada.
export async function archiveList(userId: string, id: string) {
  const [row] = await getDb()
    .update(taskList)
    .set({ archivedAt: sql`now()`, updatedAt: sql`now()` })
    .where(and(activeList(userId, id), isNull(taskList.archivedAt)))
    .returning();
  return row ? toTaskList(row) : null;
}

// Devolve a lista arquivada às ativas. Devolve null se ela não está arquivada.
export async function unarchiveList(userId: string, id: string) {
  const [row] = await getDb()
    .update(taskList)
    .set({ archivedAt: null, updatedAt: sql`now()` })
    .where(and(activeList(userId, id), isNotNull(taskList.archivedAt)))
    .returning();
  return row ? toTaskList(row) : null;
}

// Exclui a lista e, na mesma transação, solta as tarefas dela (abertas e concluídas),
// renovando o updated_at delas para o "alterados desde" da F20.
export async function deleteList(userId: string, id: string) {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .update(taskList)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(activeList(userId, id))
      .returning();
    if (!row) return null;

    await tx
      .update(task)
      .set({ listId: null, updatedAt: sql`now()` })
      .where(
        and(
          eq(task.listId, id),
          eq(task.userId, userId),
          isNull(task.deletedAt),
        ),
      );

    return toTaskList(row);
  });
}

// Quantas tarefas não excluídas, abertas e concluídas, ficariam sem lista ao excluí-la.
export async function countListTasks(userId: string, id: string) {
  if (!(await getList(userId, id))) return null;

  const [row] = await getDb()
    .select({ total: count() })
    .from(task)
    .where(
      and(eq(task.listId, id), eq(task.userId, userId), isNull(task.deletedAt)),
    );
  return row.total;
}

// Listas para a API de leitura (SPEC-70, ADR 0016). Sem since, só as não excluídas. Com
// since, as alteradas depois dele, inclusive as excluídas, que vêm com deletedAt. As
// arquivadas ficam de fora nos dois casos.
export async function listListsForApi(
  userId: string,
  since: Date | null,
): Promise<ApiTaskList[]> {
  const rows = await getDb()
    .select()
    .from(taskList)
    .where(
      and(
        eq(taskList.userId, userId),
        isNull(taskList.archivedAt),
        since ? gt(taskList.updatedAt, since) : isNull(taskList.deletedAt),
      ),
    )
    .orderBy(asc(taskList.updatedAt), asc(taskList.id));
  return rows.map((row) => {
    return {
      id: row.id,
      name: row.name,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      deletedAt: row.deletedAt,
    };
  });
}
