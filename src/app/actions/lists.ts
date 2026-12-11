"use server";

import { refresh } from "next/cache";
import type { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import { createListInput, listId, renameListInput } from "@/lib/lists/schema";
import * as service from "@/lib/lists/service";
import type { TaskList } from "@/lib/lists/types";
import { fieldErrors } from "@/lib/tasks/schema";
import type { ActionResult } from "@/lib/tasks/types";

// Server Actions das listas, no mesmo padrão das de tarefas (docs/adr/0004-padrao-de-dados-e-mutacoes.md):
// sessão antes de tudo (ADR 0003), validação com zod e refresh() só nas mutações bem-sucedidas.

const NOT_FOUND: ActionResult<never> = {
  ok: false,
  errors: { id: [service.LIST_NOT_FOUND] },
};

const NAME_TAKEN: ActionResult<never> = {
  ok: false,
  errors: { name: [service.LIST_NAME_TAKEN] },
};

async function saveName(
  write: () => Promise<TaskList | null>,
): Promise<ActionResult<TaskList>> {
  try {
    const result = await write();
    if (!result) return NOT_FOUND;
    refresh();
    return { ok: true, data: result };
  } catch (error) {
    if (error instanceof service.ListNameTakenError) return NAME_TAKEN;
    throw error;
  }
}

export async function createList(
  input: z.input<typeof createListInput>,
): Promise<ActionResult<TaskList>> {
  const session = await requireSession();
  const parsed = createListInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  return saveName(() => service.createList(session.user.id, parsed.data));
}

export async function renameList(
  input: z.input<typeof renameListInput>,
): Promise<ActionResult<TaskList>> {
  const session = await requireSession();
  const parsed = renameListInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  const { id, ...fields } = parsed.data;
  return saveName(() => service.renameList(session.user.id, id, fields));
}

export async function deleteList(id: string): Promise<ActionResult<TaskList>> {
  const session = await requireSession();
  const parsed = listId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  const deleted = await service.deleteList(session.user.id, parsed.data);
  if (!deleted) return NOT_FOUND;
  refresh();
  return { ok: true, data: deleted };
}

async function setArchived(
  id: string,
  write: (userId: string, id: string) => Promise<TaskList | null>,
): Promise<ActionResult<TaskList>> {
  const session = await requireSession();
  const parsed = listId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  const result = await write(session.user.id, parsed.data);
  if (!result) return NOT_FOUND;
  refresh();
  return { ok: true, data: result };
}

export async function archiveList(id: string): Promise<ActionResult<TaskList>> {
  return setArchived(id, service.archiveList);
}

export async function unarchiveList(
  id: string,
): Promise<ActionResult<TaskList>> {
  return setArchived(id, service.unarchiveList);
}

export async function listLists(): Promise<ActionResult<TaskList[]>> {
  const session = await requireSession();
  return { ok: true, data: await service.listLists(session.user.id) };
}

export async function countListTasks(
  id: string,
): Promise<ActionResult<number>> {
  const session = await requireSession();
  const parsed = listId.safeParse(id);
  if (!parsed.success) return NOT_FOUND;

  const total = await service.countListTasks(session.user.id, parsed.data);
  return total === null ? NOT_FOUND : { ok: true, data: total };
}
