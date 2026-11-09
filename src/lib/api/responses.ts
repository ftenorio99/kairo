// Respostas da API de leitura (ADR 0016). O sucesso vem no envelope { data, syncedAt }; os
// erros, em { error, message }. Nada é guardado em cache. Os Date viram ISO 8601 UTC com
// milissegundos pelo Date.toJSON do Response.json.

const NO_STORE = { "Cache-Control": "no-store" };

export type ApiErrorCode = "unauthorized" | "invalid_request" | "rate_limited";

// Campos extras do envelope (como o changedEventIds dos eventos, SPEC-80) ficam entre o
// data e o syncedAt.
export function apiOk<T>(
  body: { data: T[]; syncedAt: Date } & Record<string, unknown>,
): Response {
  return Response.json(body, { status: 200, headers: NO_STORE });
}

export function apiError(
  status: number,
  error: ApiErrorCode,
  message: string,
  headers: Record<string, string> = {},
): Response {
  return Response.json(
    { error, message },
    { status, headers: { ...NO_STORE, ...headers } },
  );
}

export const UNAUTHORIZED_MESSAGE = "Token de API ausente ou inválido.";
export const INVALID_SINCE_MESSAGE =
  "O parâmetro desde precisa ser um instante ISO 8601 com fuso.";

export function unauthorized(): Response {
  return apiError(401, "unauthorized", UNAUTHORIZED_MESSAGE, {
    "WWW-Authenticate": "Bearer",
  });
}

export function rateLimited(
  limit: number,
  retryAfterSeconds: number,
): Response {
  return apiError(
    429,
    "rate_limited",
    `Limite de ${limit} requisições por minuto atingido.`,
    { "Retry-After": String(retryAfterSeconds) },
  );
}

export function invalidSince(): Response {
  return apiError(400, "invalid_request", INVALID_SINCE_MESSAGE);
}

export const INVALID_RANGE_MESSAGE =
  "Os parâmetros inicio e fim precisam ser datas AAAA-MM-DD, com fim a partir de inicio e até 366 dias depois.";

export function invalidRange(): Response {
  return apiError(400, "invalid_request", INVALID_RANGE_MESSAGE);
}
