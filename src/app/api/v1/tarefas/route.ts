import { apiRoute } from "@/lib/api/handler";
import { listTasksForApi } from "@/lib/tasks/service";

// API de leitura das tarefas (F20, SPEC-70, ADR 0016). Só GET; o proxy não cobre /api/v1,
// e a autenticação por token fica no apiRoute. Com "inicio" e "fim", traz também as
// ocorrências futuras das tarefas recorrentes (SPEC-80).
export const GET = apiRoute(
  ({ userId, since, range }) => listTasksForApi(userId, since, range),
  { range: "optional" },
);
