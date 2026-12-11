import type { Repeat } from "@/lib/events/types";
import type { ReminderValue } from "@/lib/reminders/types";

// Prioridade da tarefa (F12), da mais alta para a mais baixa: a ordem é a do formulário
// e a da listagem de /tarefas.
export const TASK_PRIORITIES = ["high", "medium", "low"] as const;

export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export const PRIORITY_LABELS: Record<TaskPriority, string> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

// Item do checklist de uma tarefa (#180).
export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
};

// Tarefa como as telas recebem: dueDate em "AAAA-MM-DD" e dueTime em "HH:MM", ambos locais.
export type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  listId: string | null;
  priority: TaskPriority;
  // Regra de repetição (F10, ADR 0014), partindo do vencimento: null não repete;
  // repeatUntil é a última data possível (inclusiva), e null é sem fim. Só a tarefa aberta
  // da série tem a regra.
  repeat: Repeat | null;
  repeatUntil: string | null;
  completedAt: Date | null;
  // Lembretes ativos, na ordem em que disparam (SPEC-26).
  reminders: ReminderValue[];
  // Itens não excluídos do checklist, na ordem em que foram criados (#180).
  checklist: ChecklistItem[];
  createdAt: Date;
  updatedAt: Date;
};

// Resposta das Server Actions (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
export type ActionResult<T> =
  { ok: true; data: T } | { ok: false; errors: Record<string, string[]> };
