import { and, desc, eq, isNull, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { apiToken } from "@/db/schema";

import type { CreateApiTokenInput } from "./schema";
import { generateApiToken, hashApiToken, tokenPrefix } from "./token";
import type { ApiToken, CreatedApiToken } from "./types";

// Camada de serviço dos tokens de API: recebe o userId e não conhece sessão (ADR 0004).
// Toda consulta filtra pelo dono e pelos não revogados (deleted_at nulo).

type ApiTokenRow = typeof apiToken.$inferSelect;

function toApiToken(row: ApiTokenRow): ApiToken {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  };
}

export async function createApiToken(
  userId: string,
  input: CreateApiTokenInput,
): Promise<CreatedApiToken> {
  const token = generateApiToken();
  const [row] = await getDb()
    .insert(apiToken)
    .values({
      userId,
      name: input.name,
      prefix: tokenPrefix(token),
      tokenHash: hashApiToken(token),
    })
    .returning();
  return { token, apiToken: toApiToken(row) };
}

export async function listApiTokens(userId: string): Promise<ApiToken[]> {
  const rows = await getDb()
    .select()
    .from(apiToken)
    .where(and(eq(apiToken.userId, userId), isNull(apiToken.deletedAt)))
    .orderBy(desc(apiToken.createdAt), desc(apiToken.id));
  return rows.map(toApiToken);
}

// Devolve false quando o token não existe, é de outro usuário ou já foi revogado.
export async function revokeApiToken(
  userId: string,
  id: string,
): Promise<boolean> {
  const rows = await getDb()
    .update(apiToken)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(
      and(
        eq(apiToken.id, id),
        eq(apiToken.userId, userId),
        isNull(apiToken.deletedAt),
      ),
    )
    .returning({ id: apiToken.id });
  return rows.length > 0;
}
