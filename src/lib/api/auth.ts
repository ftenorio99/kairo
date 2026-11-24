import {
  LAST_USED_INTERVAL_SECONDS,
  findActiveApiToken,
  touchApiTokenLastUsed,
} from "@/lib/api-tokens/service";
import type { ApiTokenScope } from "@/lib/api-tokens/types";

import { API_RATE_LIMIT, apiRateLimiter } from "./rate-limit";
import { rateLimited, unauthorized } from "./responses";

export type ApiAuthResult =
  | { ok: true; userId: string; scope: ApiTokenScope }
  | { ok: false; response: Response };

// "Bearer <token>", sem diferença de maiúsculas no esquema.
const BEARER = /^bearer +(\S+) *$/i;

// Autentica uma requisição da API de leitura (SPEC-70): Bearer → token ativo → limite →
// último uso. A API não aceita a sessão do navegador, e o 401 não diz o motivo.
export async function authenticateApiRequest(
  request: Request,
): Promise<ApiAuthResult> {
  const match = BEARER.exec(request.headers.get("authorization") ?? "");
  if (!match) return { ok: false, response: unauthorized() };

  const token = await findActiveApiToken(match[1]);
  if (!token) return { ok: false, response: unauthorized() };

  const limit = apiRateLimiter.hit(token.id);
  if (!limit.ok) {
    return {
      ok: false,
      response: rateLimited(API_RATE_LIMIT, limit.retryAfterSeconds),
    };
  }

  // A condição repetida no UPDATE protege contra duas requisições ao mesmo tempo; esta
  // evita ir ao banco quando o último uso é recente.
  const staleBefore = Date.now() - LAST_USED_INTERVAL_SECONDS * 1000;
  if (!token.lastUsedAt || token.lastUsedAt.getTime() < staleBefore) {
    await touchApiTokenLastUsed(token.id);
  }

  return { ok: true, userId: token.userId, scope: token.scope };
}
