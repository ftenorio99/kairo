import { sql } from "drizzle-orm";

import { getDb } from "@/db";

import { authenticateApiRequest } from "./auth";
import { parseRange, parseSince, type DateRange } from "./params";
import { apiOk, invalidRange, invalidSince } from "./responses";

// Instante do banco, no mesmo relógio do updated_at. Também usado pela escrita (SPEC-121).
export async function databaseNow(): Promise<Date> {
  const [row] = await getDb().execute<{ now: Date | string }>(
    sql`select clock_timestamp() as now`,
  );
  return new Date(row.now);
}

export type ApiQuery = {
  userId: string;
  since: Date | null;
  range: DateRange | null;
};

// O que a consulta devolve: só os itens ou, com campos extras no envelope (como o
// changedEventIds dos eventos), os itens e os extras.
export type ApiResult<T> = T[] | { data: T[]; extra: Record<string, unknown> };

// Como a rota trata o intervalo "inicio"/"fim" (SPEC-80): "none" ignora os parâmetros,
// "optional" aceita os dois ou nenhum, "required" exige os dois.
export type RangeMode = "none" | "optional" | "required";

// Monta o GET de uma rota da API de leitura (ADR 0016). Toda rota em /api/v1 precisa passar
// por aqui: o proxy não cobre o prefixo, e a autenticação por token é feita nesta função.
// Ordem: token, "desde", intervalo, syncedAt e consulta. O syncedAt é lido antes da
// consulta, para uma alteração feita durante ela voltar na chamada seguinte em vez de se
// perder. Erros inesperados seguem para o onRequestError (ADR 0008) e viram 500.
export function apiRoute<T>(
  fn: (query: ApiQuery) => Promise<ApiResult<T>>,
  { range: rangeMode = "none" }: { range?: RangeMode } = {},
) {
  return async function GET(request: Request): Promise<Response> {
    const auth = await authenticateApiRequest(request);
    if (!auth.ok) return auth.response;

    const searchParams = new URL(request.url).searchParams;
    const params = parseSince(searchParams);
    if (!params.ok) return invalidSince();

    let range: DateRange | null = null;
    if (rangeMode !== "none") {
      const parsed = parseRange(searchParams, {
        required: rangeMode === "required",
      });
      if (!parsed.ok) return invalidRange();
      range = parsed.range;
    }

    const syncedAt = await databaseNow();
    const result = await fn({
      userId: auth.userId,
      since: params.since,
      range,
    });
    if (Array.isArray(result)) return apiOk({ data: result, syncedAt });
    return apiOk({ data: result.data, ...result.extra, syncedAt });
  };
}
