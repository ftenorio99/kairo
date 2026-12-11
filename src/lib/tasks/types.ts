import type { Repeat } from "@/lib/events/types";
import type { ReminderValue } from "@/lib/reminders/types";

// Prioridade da tarefa (#175), da mais alta para a mais baixa: é a ordem da lista.
export const PRIORITY_VALUES = ["high", "medium", "low"] as const;
export type Priority = (typeof PRIORITY_VALUES)[number];
export const DEFAULT_PRIORITY: Priority = "medium";
export const PRIORITY_LABELS: Record<Priority, string> = {
  high: "Alta",
  medium: "Média",
  low: "Baixa",
};

// Tarefa como as telas recebem: dueDate em "AAAA-MM-DD" e dueTime em "HH:MM", ambos locais.
export type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  listId: string | null;
  priority: Priority;
  // Regra de repetição (F10, ADR 0014), partindo do vencimento: null não repete;
  // repeatUntil é a última data possível (inclusiva), e null é sem fim. Só a tarefa aberta
  // da série tem a regra.
  repeat: Repeat | null;
  repeatUntil: string | null;
  completedAt: Date | null;
  // Lembretes ativos, na ordem em que disparam (SPEC-26).
  reminders: ReminderValue[];
  createdAt: Date;
  updatedAt: Date;
};

// Resposta das Server Actions (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
export type ActionResult<T> =
  { ok: true; data: T } | { ok: false; errors: Record<string, string[]> };
