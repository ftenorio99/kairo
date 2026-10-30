import { z } from "zod";

export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const title = z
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

export const createTaskInput = z
  .object({
    title,
    description: description.optional(),
    dueDate: dueDate.optional(),
    dueTime: dueTime.optional(),
    listId: listId.optional(),
  })
  .refine(timeRequiresDate, timeRequiresDateError);

// Atualização parcial: só os campos enviados mudam. Uma hora enviada precisa vir com a data.
export const updateTaskInput = z
  .object({
    id: taskId,
    title: title.optional(),
    description: description.optional(),
    dueDate: dueDate.optional(),
    dueTime: dueTime.optional(),
    listId: listId.optional(),
  })
  .refine(timeRequiresDate, timeRequiresDateError);

// listId ausente traz todas as tarefas; null, só as sem lista; um id, só as daquela lista.
export const listTasksInput = z
  .object({ status: taskStatus.default("open"), listId: listId.optional() })
  .default({ status: "open" });

export type CreateTaskInput = z.output<typeof createTaskInput>;
export type UpdateTaskInput = z.output<typeof updateTaskInput>;
export type TaskStatus = z.output<typeof taskStatus>;
export type ListTasksInput = z.output<typeof listTasksInput>;

export function fieldErrors(error: z.ZodError): Record<string, string[]> {
  return z.flattenError(error).fieldErrors as Record<string, string[]>;
}
