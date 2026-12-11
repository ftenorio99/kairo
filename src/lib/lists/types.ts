// Lista como as telas recebem.
export type TaskList = {
  id: string;
  name: string;
  // Preenchido quando a lista está arquivada (#182).
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};
