// Tarefa como as telas recebem: dueDate em "AAAA-MM-DD" e dueTime em "HH:MM", ambos locais.
export type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null;
  dueTime: string | null;
  listId: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

// Resposta das Server Actions (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
export type ActionResult<T> =
  { ok: true; data: T } | { ok: false; errors: Record<string, string[]> };
