import { z } from "zod";

import {
  REPEAT_UNTIL_BEFORE_START,
  REPEAT_UNTIL_WITHOUT_REPEAT,
} from "@/lib/events/recurrence";
import { REPEAT_VALUES } from "@/lib/events/types";
import { reminderScheduleError, remindersInput } from "@/lib/reminders/schema";

import { TASK_PRIORITIES } from "./types";

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

// Também validado no cliente pela captura rápida (SPEC-71), com as mesmas mensagens.
export const taskTitle = z
  .string({ error: "Informe o título." })
  .trim()
  .min(1, { error: "Informe o título." })
  .max(TITLE_MAX, { error: `O título tem no máximo ${TITLE_MAX} caracteres.` });

// A string vazia vira null, para o formulário poder apagar a descrição.
const description = z
  .string({ error: "Descrição inválida." })
  .max(DESCRIPTION_MAX, {
    error: `A descrição tem no máximo ${DESCRIPTION_MAX} caracteres.`,
  })
  .transform((value) => (value === "" ? null : value))
  .nullable();

const dueDate = z.iso
  .date({ error: "Use uma data válida no formato AAAA-MM-DD." })
  .nullable();

const dueTime = z
  .string({ error: "Use uma hora válida no formato HH:MM." })
  .regex(TIME_PATTERN, { error: "Use uma hora válida no formato HH:MM." })
  .nullable();

// Lista da tarefa: null tira a tarefa da lista. A existência é conferida no serviço.
const listId = z
  .string({ error: "Lista não encontrada." })
  .min(1, { error: "Lista não encontrada." })
  .nullable();

export const taskId = z
  .string({ error: "Tarefa não encontrada." })
  .min(1, { error: "Tarefa não encontrada." });

// Repetição (F10, SPEC-51): as opções dos eventos, partindo do vencimento.
const repeat = z
  .enum(REPEAT_VALUES, { error: "Repetição inválida." })
  .nullable();

const repeatUntil = z.iso
  .date({ error: "Use uma data válida no formato AAAA-MM-DD." })
  .nullable();

const priority = z.enum(TASK_PRIORITIES, { error: "Prioridade inválida." });

export const taskStatus = z.enum(["open", "completed"], {
  error: "Status inválido.",
});

// Hora sem data não tem sentido: a coluna due_time só existe junto de due_date.
function timeRequiresDate(input: {
  dueDate?: string | null;
  dueTime?: string | null;
}) {
  return input.dueTime == null || input.dueDate != null;
}

const timeRequiresDateError = {
  error: "Informe a data para usar uma hora.",
  path: ["dueTime"],
};

export const REMINDERS_NEED_DUE =
  "Envie a data e a hora junto com os lembretes.";

// Lembretes compatíveis com o vencimento (SPEC-26): sem data, nenhum; com hora, antecedência;
// só com data, "no dia anterior". Na edição parcial, os lembretes vêm com a data e a hora,
// para a regra não depender do que está gravado.
function checkReminders(
  input: {
    dueDate?: string | null;
    dueTime?: string | null;
    reminders?: z.output<typeof remindersInput>;
  },
  ctx: z.RefinementCtx,
  partial: boolean,
) {
  if (input.reminders === undefined) return;
  const issue = (message: string) =>
    ctx.addIssue({ code: "custom", message, path: ["reminders"] });

  const dueMissing =
    input.dueDate === undefined ||
    (input.dueDate !== null && input.dueTime === undefined);
  if (partial && dueMissing) {
    if (input.reminders.length > 0) issue(REMINDERS_NEED_DUE);
    return;
  }
  const message = reminderScheduleError(input.reminders, {
    hasDate: input.dueDate != null,
    timed: input.dueTime != null,
  });
  if (message) issue(message);
}

export const REPEAT_NEEDS_DATE = "Informe a data para repetir a tarefa.";
export const REPEAT_NEEDS_DUE = "Envie a data junto com a repetição.";

// Regras da repetição (SPEC-51): a regra parte do vencimento, então precisa de data; o Até
// vem com uma repetição e não antes do vencimento. Na edição parcial, a repetição vem com a
// data, para a regra não depender do que está gravado (como os lembretes).
function checkRepeat(
  input: {
    dueDate?: string | null;
    repeat?: z.output<typeof repeat>;
    repeatUntil?: string | null;
  },
  ctx: z.RefinementCtx,
  partial: boolean,
) {
  const issue = (path: "repeat" | "repeatUntil", message: string) =>
    ctx.addIssue({ code: "custom", message, path: [path] });

  const hasRule = input.repeat != null || input.repeatUntil != null;
  if (!hasRule) return;
  if (partial && input.dueDate === undefined) {
    issue("repeat", REPEAT_NEEDS_DUE);
    return;
  }

  if (input.repeatUntil != null) {
    if (input.repeat == null) issue("repeatUntil", REPEAT_UNTIL_WITHOUT_REPEAT);
    else if (input.dueDate != null && input.repeatUntil < input.dueDate)
      issue("repeatUntil", REPEAT_UNTIL_BEFORE_START);
  }
  if (input.repeat != null && input.dueDate == null)
    issue("repeat", REPEAT_NEEDS_DATE);
}

// A repetição só é conferida com a data e os campos dela válidos.
const repeatIsValid = {
  when: (payload: z.core.ParsePayload) =>
    payload.issues.every(
      (issue) =>
        issue.path?.[0] !== "dueDate" &&
        issue.path?.[0] !== "repeat" &&
        issue.path?.[0] !== "repeatUntil",
    ),
};

const remindersAreValid = {
  when: (payload: z.core.ParsePayload) =>
    payload.issues.every((issue) => issue.path?.[0] !== "reminders"),
};

export const createTaskInput = z
  .object({
    title: taskTitle,
    description: description.optional(),
    dueDate: dueDate.optional(),
    dueTime: dueTime.optional(),
    listId: listId.optional(),
    reminders: remindersInput.optional(),
    // Ausente, a tarefa nasce com prioridade média.
    priority: priority.optional(),
    // Ausentes, a tarefa não repete.
    repeat: repeat.optional(),
    repeatUntil: repeatUntil.optional(),
  })
  .refine(timeRequiresDate, timeRequiresDateError)
  .superRefine(
    (input, ctx) => checkReminders(input, ctx, false),
    remindersAreValid,
  )
  .superRefine((input, ctx) => checkRepeat(input, ctx, false), repeatIsValid);

// Atualização parcial: só os campos enviados mudam. Uma hora enviada precisa vir com a data.
export const updateTaskInput = z
  .object({
    id: taskId,
    title: taskTitle.optional(),
    description: description.optional(),
    dueDate: dueDate.optional(),
    dueTime: dueTime.optional(),
    listId: listId.optional(),
    // Ausente, mantém os lembretes (as ações rápidas não os apagam); [] remove todos.
    reminders: remindersInput.optional(),
    // Ausente, mantém a prioridade gravada.
    priority: priority.optional(),
    // Ausentes, mantêm a regra gravada; null tira a repetição.
    repeat: repeat.optional(),
    repeatUntil: repeatUntil.optional(),
  })
  .refine(timeRequiresDate, timeRequiresDateError)
  .superRefine(
    (input, ctx) => checkReminders(input, ctx, true),
    remindersAreValid,
  )
  .superRefine((input, ctx) => checkRepeat(input, ctx, true), repeatIsValid);

// listId ausente traz todas as tarefas; null, só as sem lista; um id, só as daquela lista.
// inbox: true traz a caixa de entrada (sem lista e sem data, SPEC-71) e ignora o listId.
export const listTasksInput = z
  .object({
    status: taskStatus.default("open"),
    listId: listId.optional(),
    inbox: z.boolean({ error: "Filtro inválido." }).optional(),
  })
  .default({ status: "open" });

// Reordenação manual em /tarefas (SPEC-125): a tarefa `id` vai para antes ou depois de
// `targetId`, do mesmo grupo de vencimento. O grupo é conferido no serviço.
export const REORDER_ERROR = "Não foi possível salvar a nova ordem.";
export const SORT_ERROR = "Não foi possível ordenar as tarefas.";

// "Limpar concluídas" de uma lista (#141): o id da lista; a existência e o dono são
// conferidos no serviço.
export const CLEAR_COMPLETED_ERROR = "Não foi possível limpar as concluídas.";

export const clearCompletedListId = z
  .string({ error: "Lista não encontrada." })
  .min(1, { error: "Lista não encontrada." });

export const reorderTaskInput = z.object({
  id: taskId,
  targetId: taskId,
  placement: z.enum(["before", "after"], { error: "Posição inválida." }),
});

// Checklist da tarefa (#180). O texto é gravado sem os espaços das pontas.
export const CHECKLIST_ITEM_MAX = 200;
export const CHECKLIST_ITEM_NOT_FOUND = "Item não encontrado.";

export const checklistItemText = z
  .string({ error: "Informe o item." })
  .trim()
  .min(1, { error: "Informe o item." })
  .max(CHECKLIST_ITEM_MAX, {
    error: `O item tem no máximo ${CHECKLIST_ITEM_MAX} caracteres.`,
  });

export const addChecklistItemInput = z.object({
  taskId,
  text: checklistItemText,
});

export const checklistItemId = z
  .string({ error: CHECKLIST_ITEM_NOT_FOUND })
  .min(1, { error: CHECKLIST_ITEM_NOT_FOUND });

export const setChecklistItemDoneInput = z.object({
  id: checklistItemId,
  done: z.boolean({ error: "Valor inválido." }),
});

export type CreateTaskInput = z.output<typeof createTaskInput>;
export type UpdateTaskInput = z.output<typeof updateTaskInput>;
export type TaskStatus = z.output<typeof taskStatus>;
export type ListTasksInput = z.output<typeof listTasksInput>;
export type ReorderTaskInput = z.output<typeof reorderTaskInput>;

export function fieldErrors(error: z.ZodError): Record<string, string[]> {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}
