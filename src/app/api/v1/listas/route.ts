import { apiRoute } from "@/lib/api/handler";
import { listListsForApi } from "@/lib/lists/service";

// API de leitura das listas (F20, SPEC-70, ADR 0016). Só GET; o proxy não cobre /api/v1,
// e a autenticação por token fica no apiRoute.
export const GET = apiRoute(({ userId, since }) =>
  listListsForApi(userId, since),
);
