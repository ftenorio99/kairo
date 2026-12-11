import type { CalendarEvent } from "@/lib/events/types";
import type { TaskList } from "@/lib/lists/types";
import type { Task } from "@/lib/tasks/types";

// Itens da API de leitura (F20, ADR 0016): os campos dos tipos das telas, sem os lembretes,
// mais deletedAt, que só vem preenchido nas consultas com "desde". As datas viram ISO 8601
// UTC com milissegundos na serialização (Date.toJSON).
// A prioridade (#175) não sai na API: o formato continua o do ADR 0016.
export type ApiTask = Omit<Task, "reminders" | "priority"> & {
  deletedAt: Date | null;
};

export type ApiTaskList = TaskList & { deletedAt: Date | null };

// Tarefa numa resposta com intervalo (SPEC-80): as reais com virtual false e as ocorrências
// futuras das recorrentes, calculadas, com virtual true.
export type ApiTaskOccurrence = ApiTask & { virtual: boolean };

// Ocorrência de evento (SPEC-80): identificada por (id da série, occurrenceDate), com os
// campos da ocorrência já com a edição "só este". deletedAt é o do evento excluído ou o
// updatedAt da exceção que cancelou a ocorrência.
export type ApiEvent = Omit<CalendarEvent, "reminders"> & {
  deletedAt: Date | null;
};
