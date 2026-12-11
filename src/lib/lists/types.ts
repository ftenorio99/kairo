// Lista como as telas recebem.
export type TaskList = {
  id: string;
  name: string;
  createdAt: Date;
  updatedAt: Date;
  archivedAt: Date | null;
};
