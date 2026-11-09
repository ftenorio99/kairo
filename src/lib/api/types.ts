import type { TaskList } from "@/lib/lists/types";
import type { Task } from "@/lib/tasks/types";

// Itens da API de leitura (F20, ADR 0016): os campos dos tipos das telas, sem os lembretes,
// mais deletedAt, que só vem preenchido nas consultas com "desde". As datas viram ISO 8601
// UTC com milissegundos na serialização (Date.toJSON).
export type ApiTask = Omit<Task, "reminders"> & { deletedAt: Date | null };

export type ApiTaskList = TaskList & { deletedAt: Date | null };
