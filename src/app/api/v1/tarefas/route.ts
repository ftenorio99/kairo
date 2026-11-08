import { apiRoute } from "@/lib/api/handler";
import { listTasksForApi } from "@/lib/tasks/service";

// API de leitura das tarefas (F20, SPEC-70, ADR 0016). Só GET; o proxy não cobre /api/v1,
// e a autenticação por token fica no apiRoute.
export const GET = apiRoute(listTasksForApi);
