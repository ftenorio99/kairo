"use server";

import { refresh } from "next/cache";
import type { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import { LIST_NOT_FOUND, ListNotFoundError } from "@/lib/lists/service";
import * as checklist from "@/lib/tasks/checklist";
import {
  addChecklistItemInput,
  CHECKLIST_ITEM_NOT_FOUND,
  checklistItemId,
  clearCompletedListId,
  createTaskInput,
  fieldErrors,
  listTasksInput,
  REORDER_ERROR,
  reorderTaskInput,
  setChecklistItemDoneInput,
  taskId,
  updateTaskInput,
} from "@/lib/tasks/schema";
import { todayInSaoPaulo } from "@/lib/tasks/format";
import * as service from "@/lib/tasks/service";
import type { ActionResult, ChecklistItem, Task } from "@/lib/tasks/types";

// Server Actions das tarefas (docs/adr/0004-padrao-de-dados-e-mutacoes.md): cada uma
// exige a sessão antes de tudo (ADR 0003), valida a entrada e delega ao serviço.
// Só as mutações bem-sucedidas chamam refresh().

const NOT_FOUND: ActionResult<never> = {
  ok: false,
  errors: { id: ["Tarefa não encontrada."] },
};

const LIST_MISSING: ActionResult<never> = {
  ok: false,
  errors: { listId: [LIST_NOT_FOUND] },
};

// A lista escolhida sumiu (excluída em outra aba) ou não é do usuário: vira erro do campo.
async function withList(
  write: () => Promise<ActionResult<Task>>,
): Promise<ActionResult<Task>> {
  try {
    return await write();
  } catch (error) {
    if (error instanceof ListNotFoundError) return LIST_MISSING;
    throw error;
  }
}

function found(result: Task | null): ActionResult<Task> {
  if (!result) return NOT_FOUND;
  refresh();
  return { ok: true, data: result };
}

export async function createTask(
  input: z.input<typeof createTaskInput>,
): Promise<ActionResult<Task>> {
  const session = await requireSession();
  const parsed = createTaskInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  return withList(async () => {
    const created = await service.createTask(session.user.id, parsed.data);
    refresh();
    return { ok: true, data: created };
  });
}

export async function updateTask(
  input: z.input<typeof updateTaskInput>,
): Promise<ActionResult<Task>> {
  const session = await requireSession();
  const parsed = updateTaskInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const { id, ...fields } = parsed.data;
  return withList(async () =>
    found(await service.updateTask(session.user.id, id, fields)),
  );
}

async function changeTask(
  id: string,
  operation: (userId: string, id: string) => Promise<Task | null>,
): Promise<ActionResult<Task>> {
  const session = await requireSession();
  const parsed = taskId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  return found(await operation(session.user.id, parsed.data));
}

// "Hoje" é calculado no servidor, no fuso America/Sao_Paulo (ADR 0004): a próxima tarefa
// de uma série não nasce antes dele (SPEC-51).
export async function completeTask(id: string) {
  return changeTask(id, (userId, taskId) =>
    service.completeTask(userId, taskId, todayInSaoPaulo()),
  );
}

export async function reopenTask(id: string) {
  return changeTask(id, service.reopenTask);
}

// Duplica a tarefa (#198): devolve a cópia, que a tela abre no painel.
export async function duplicateTask(id: string) {
  return changeTask(id, service.duplicateTask);
}

export async function deleteTask(id: string) {
  return changeTask(id, service.deleteTask);
}

// Checklist da tarefa (#180): cada action grava na hora e devolve os itens atualizados.
const ITEM_NOT_FOUND: ActionResult<never> = {
  ok: false,
  errors: { id: [CHECKLIST_ITEM_NOT_FOUND] },
};

function savedChecklist(
  items: ChecklistItem[] | null,
  missing: ActionResult<never>,
): ActionResult<ChecklistItem[]> {
  if (!items) return missing;
  refresh();
  return { ok: true, data: items };
}

export async function addChecklistItem(
  input: z.input<typeof addChecklistItemInput>,
): Promise<ActionResult<ChecklistItem[]>> {
  const session = await requireSession();
  const parsed = addChecklistItemInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const { taskId, text } = parsed.data;
  return savedChecklist(
    await checklist.addChecklistItem(session.user.id, taskId, text),
    { ok: false, errors: { taskId: ["Tarefa não encontrada."] } },
  );
}

export async function setChecklistItemDone(
  input: z.input<typeof setChecklistItemDoneInput>,
): Promise<ActionResult<ChecklistItem[]>> {
  const session = await requireSession();
  const parsed = setChecklistItemDoneInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const { id, done } = parsed.data;
  return savedChecklist(
    await checklist.setChecklistItemDone(session.user.id, id, done),
    ITEM_NOT_FOUND,
  );
}

export async function deleteChecklistItem(
  id: string,
): Promise<ActionResult<ChecklistItem[]>> {
  const session = await requireSession();
  const parsed = checklistItemId.safeParse(id);
  if (!parsed.success) return ITEM_NOT_FOUND;

  return savedChecklist(
    await checklist.deleteChecklistItem(session.user.id, parsed.data),
    ITEM_NOT_FOUND,
  );
}

// Ordem manual de /tarefas (SPEC-125). O serviço recusa um alvo fora do grupo da tarefa.
export async function reorderTask(
  input: z.input<typeof reorderTaskInput>,
): Promise<ActionResult<null>> {
  const session = await requireSession();
  const parsed = reorderTaskInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: { id: [REORDER_ERROR] } };

  const moved = await service.reorderTask(session.user.id, parsed.data);
  if (!moved) return { ok: false, errors: { id: [REORDER_ERROR] } };
  refresh();
  return { ok: true, data: null };
}

// Botão "Ordenar por data/hora" de /tarefas: renumera as abertas de cada vencimento pela hora.
export async function sortTasksByDueTime(): Promise<ActionResult<null>> {
  const session = await requireSession();
  await service.sortTasksByDueTime(session.user.id);
  refresh();
  return { ok: true, data: null };
}

// Botão "Limpar concluídas" de /tarefas (#141): exclui as concluídas da lista e devolve
// quantas. Uma lista vazia, inexistente ou de outro usuário vira o erro do campo listId.
export async function deleteCompletedTasks(
  listId: string,
): Promise<ActionResult<number>> {
  const session = await requireSession();
  const parsed = clearCompletedListId.safeParse(listId);
  if (!parsed.success) return LIST_MISSING;

  try {
    const deleted = await service.deleteCompletedInList(
      session.user.id,
      parsed.data,
    );
    refresh();
    return { ok: true, data: deleted };
  } catch (error) {
    if (error instanceof ListNotFoundError) return LIST_MISSING;
    throw error;
  }
}

export async function listTasks(
  input?: z.input<typeof listTasksInput>,
): Promise<ActionResult<Task[]>> {
  const session = await requireSession();
  const parsed = listTasksInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  return {
    ok: true,
    data: await service.listTasks(session.user.id, parsed.data),
  };
}

// Número ao lado de "Tarefas" no menu (#140): as tarefas abertas da caixa de entrada.
// É uma leitura, então não chama refresh().
export async function getInboxCount(): Promise<number> {
  const session = await requireSession();
  return service.countInboxTasks(session.user.id);
}

// Pendentes de cada lista no filtro de /tarefas (#147), por id da lista; as listas sem
// pendentes ficam de fora. É uma leitura, então não chama refresh().
export async function getOpenCountsByList(): Promise<Record<string, number>> {
  const session = await requireSession();
  return service.countOpenTasksByList(session.user.id);
}
