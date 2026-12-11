import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { task, taskChecklistItem } from "@/db/schema";
import type { Executor } from "@/lib/reminders/service";

import type { ChecklistItem } from "./types";

// Itens do checklist das tarefas (#180). Toda escrita do usuário renova o updated_at da tarefa,
// para ela sair no "alterados desde" da API (ADR 0016), e devolve a lista atualizada de itens,
// ou null quando a tarefa ou o item não existe, é de outro usuário ou foi excluído.

const inOrder = [
  asc(taskChecklistItem.position),
  asc(taskChecklistItem.createdAt),
  asc(taskChecklistItem.id),
];

// Itens não excluídos de várias tarefas, em uma consulta. Tarefas sem itens ficam fora do mapa.
export async function loadChecklists(
  db: Executor,
  taskIds: string[],
): Promise<Map<string, ChecklistItem[]>> {
  const result = new Map<string, ChecklistItem[]>();
  if (taskIds.length === 0) return result;

  const rows = await db
    .select()
    .from(taskChecklistItem)
    .where(
      and(
        inArray(taskChecklistItem.taskId, taskIds),
        isNull(taskChecklistItem.deletedAt),
      ),
    )
    .orderBy(...inOrder);

  for (const { taskId, id, text, done } of rows) {
    result.set(taskId, [...(result.get(taskId) ?? []), { id, text, done }]);
  }
  return result;
}

// O update trava a linha da tarefa até o fim da transação (uma exclusão simultânea espera) e
// confirma que ela existe, é do usuário e não foi excluída.
async function touchTask(db: Executor, userId: string, taskId: string) {
  const rows = await db
    .update(task)
    .set({ updatedAt: sql`now()` })
    .where(
      and(eq(task.id, taskId), eq(task.userId, userId), isNull(task.deletedAt)),
    )
    .returning({ id: task.id });
  return rows.length > 0;
}

async function checklistOf(db: Executor, taskId: string) {
  return (await loadChecklists(db, [taskId])).get(taskId) ?? [];
}

export function addChecklistItem(
  userId: string,
  taskId: string,
  text: string,
): Promise<ChecklistItem[] | null> {
  return getDb().transaction(async (tx) => {
    if (!(await touchTask(tx, userId, taskId))) return null;
    // Com a tarefa travada, duas adições não pegam a mesma posição.
    const [{ next }] = await tx
      .select({
        next: sql<number>`coalesce(max(${taskChecklistItem.position}), -1) + 1`,
      })
      .from(taskChecklistItem)
      .where(eq(taskChecklistItem.taskId, taskId));
    await tx
      .insert(taskChecklistItem)
      .values({ userId, taskId, text, position: Number(next) });
    return checklistOf(tx, taskId);
  });
}

function activeItem(userId: string, id: string) {
  return and(
    eq(taskChecklistItem.id, id),
    eq(taskChecklistItem.userId, userId),
    isNull(taskChecklistItem.deletedAt),
  );
}

function changeItem(
  userId: string,
  id: string,
  values: { done: boolean } | { deletedAt: ReturnType<typeof sql> },
): Promise<ChecklistItem[] | null> {
  return getDb().transaction(async (tx) => {
    const [item] = await tx
      .select({ taskId: taskChecklistItem.taskId })
      .from(taskChecklistItem)
      .where(activeItem(userId, id));
    if (!item || !(await touchTask(tx, userId, item.taskId))) return null;
    // O item pode ter sido excluído enquanto a transação esperava a trava da tarefa.
    const changed = await tx
      .update(taskChecklistItem)
      .set({ ...values, updatedAt: sql`now()` })
      .where(activeItem(userId, id))
      .returning({ id: taskChecklistItem.id });
    if (changed.length === 0) return null;
    return checklistOf(tx, item.taskId);
  });
}

export function setChecklistItemDone(
  userId: string,
  id: string,
  done: boolean,
) {
  return changeItem(userId, id, { done });
}

export function deleteChecklistItem(userId: string, id: string) {
  return changeItem(userId, id, { deletedAt: sql`now()` });
}

// Exclusão lógica dos itens das tarefas excluídas, na transação da exclusão delas.
export async function deleteTaskChecklists(db: Executor, taskIds: string[]) {
  if (taskIds.length === 0) return;
  await db
    .update(taskChecklistItem)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(
      and(
        inArray(taskChecklistItem.taskId, taskIds),
        isNull(taskChecklistItem.deletedAt),
      ),
    );
}

// Copia o checklist para a próxima tarefa de uma série (ADR 0014): os mesmos textos, na mesma
// ordem, todos desmarcados.
export async function copyChecklist(
  db: Executor,
  userId: string,
  fromTaskId: string,
  toTaskId: string,
): Promise<ChecklistItem[]> {
  const items = await checklistOf(db, fromTaskId);
  if (items.length === 0) return [];
  await db.insert(taskChecklistItem).values(
    items.map((item, position) => ({
      userId,
      taskId: toTaskId,
      text: item.text,
      position,
    })),
  );
  return checklistOf(db, toTaskId);
}
