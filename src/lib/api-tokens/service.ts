import { and, desc, eq, isNull, lt, or, sql } from "drizzle-orm";

import { getDb } from "@/db";
import { apiToken } from "@/db/schema";

import type { CreateApiTokenInput } from "./schema";
import {
  generateApiToken,
  hashApiToken,
  isApiTokenFormat,
  tokenPrefix,
} from "./token";
import type { ApiToken, ApiTokenScope, CreatedApiToken } from "./types";

// Camada de serviço dos tokens de API: recebe o userId e não conhece sessão (ADR 0004).
// Toda consulta filtra pelo dono e pelos não revogados (deleted_at nulo).

type ApiTokenRow = typeof apiToken.$inferSelect;

function toApiToken(row: ApiTokenRow): ApiToken {
  return {
    id: row.id,
    name: row.name,
    prefix: row.prefix,
    scope: row.scope,
    createdAt: row.createdAt,
    lastUsedAt: row.lastUsedAt,
  };
}

export async function createApiToken(
  userId: string,
  input: { name: CreateApiTokenInput["name"]; scope?: ApiTokenScope },
): Promise<CreatedApiToken> {
  const token = generateApiToken();
  const [row] = await getDb()
    .insert(apiToken)
    .values({
      userId,
      name: input.name,
      scope: input.scope ?? "read",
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

// Token ativo (não revogado) para a API de leitura (SPEC-70). Recusa sem ir ao banco o que
// não tem o formato de um token, e não diz o motivo: inexistente, revogado e malformado são
// todos null.
export async function findActiveApiToken(
  token: string,
): Promise<{
  id: string;
  userId: string;
  scope: ApiTokenScope;
  lastUsedAt: Date | null;
} | null> {
  if (!isApiTokenFormat(token)) return null;
  const [row] = await getDb()
    .select({
      id: apiToken.id,
      userId: apiToken.userId,
      scope: apiToken.scope,
      lastUsedAt: apiToken.lastUsedAt,
    })
    .from(apiToken)
    .where(
      and(
        eq(apiToken.tokenHash, hashApiToken(token)),
        isNull(apiToken.deletedAt),
      ),
    );
  return row ?? null;
}

// Intervalo mínimo entre duas gravações de last_used_at do mesmo token.
export const LAST_USED_INTERVAL_SECONDS = 60;

// Registra o uso do token, no máximo uma vez por minuto. A condição fica no próprio UPDATE
// para valer também com duas requisições ao mesmo tempo. Não renova updated_at: usar o
// token não é editá-lo.
export async function touchApiTokenLastUsed(id: string): Promise<void> {
  await getDb()
    .update(apiToken)
    .set({ lastUsedAt: sql`now()` })
    .where(
      and(
        eq(apiToken.id, id),
        isNull(apiToken.deletedAt),
        or(
          isNull(apiToken.lastUsedAt),
          lt(
            apiToken.lastUsedAt,
            sql`now() - make_interval(secs => ${LAST_USED_INTERVAL_SECONDS})`,
          ),
        ),
      ),
    );
}
