import { apiRoute } from "@/lib/api/handler";
import { listEventsForApi } from "@/lib/events/service";

// API de leitura dos eventos (F20, SPEC-80, ADR 0016). Só GET; o proxy não cobre /api/v1,
// e a autenticação por token fica no apiRoute. "inicio" e "fim" são obrigatórios: as
// séries voltam expandidas em ocorrências dentro do intervalo.
export const GET = apiRoute(
  async ({ userId, since, range }) => {
    const { data, changedEventIds } = await listEventsForApi(
      userId,
      since,
      range!,
    );
    return { data, extra: { changedEventIds } };
  },
  { range: "required" },
);
