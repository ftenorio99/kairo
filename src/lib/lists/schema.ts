import { z } from "zod";

export const LIST_NAME_MAX = 50;

const name = z
  .string({ error: "Informe o nome da lista." })
  .trim()
  .min(1, { error: "Informe o nome da lista." })
  .max(LIST_NAME_MAX, {
    error: `O nome tem no máximo ${LIST_NAME_MAX} caracteres.`,
  });

export const listId = z
  .string({ error: "Lista não encontrada." })
  .min(1, { error: "Lista não encontrada." });

export const createListInput = z.object({ name });

export const renameListInput = z.object({ id: listId, name });

export type CreateListInput = z.output<typeof createListInput>;
export type RenameListInput = z.output<typeof renameListInput>;
