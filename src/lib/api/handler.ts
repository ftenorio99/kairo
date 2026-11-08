import { sql } from "drizzle-orm";

import { getDb } from "@/db";

import { authenticateApiRequest } from "./auth";
import { parseSince } from "./params";
import { apiOk, invalidSince } from "./responses";

// Instante do banco, no mesmo relógio do updated_at.
async function databaseNow(): Promise<Date> {
  const [row] = await getDb().execute<{ now: Date | string }>(
    sql`select clock_timestamp() as now`,
  );
  return new Date(row.now);
}

// Monta o GET de uma rota da API de leitura (ADR 0016). Toda rota em /api/v1 precisa passar
// por aqui: o proxy não cobre o prefixo, e a autenticação por token é feita nesta função.
// O syncedAt é lido antes da consulta, para uma alteração feita durante ela voltar na
// chamada seguinte em vez de se perder. Erros inesperados seguem para o onRequestError
// (ADR 0008) e viram 500.
export function apiRoute<T>(
  fn: (userId: string, since: Date | null) => Promise<T[]>,
) {
  return async function GET(request: Request): Promise<Response> {
    const auth = await authenticateApiRequest(request);
    if (!auth.ok) return auth.response;

    const params = parseSince(new URL(request.url).searchParams);
    if (!params.ok) return invalidSince();

    const syncedAt = await databaseNow();
    const data = await fn(auth.userId, params.since);
    return apiOk({ data, syncedAt });
  };
}
