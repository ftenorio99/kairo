// Respostas da API (ADR 0016; a escrita, ADR 0020). O sucesso vem no envelope { data, syncedAt }; os
// erros, em { error, message }. Nada é guardado em cache. Os Date viram ISO 8601 UTC com
// milissegundos pelo Date.toJSON do Response.json.

const NO_STORE = { "Cache-Control": "no-store" };

export type ApiErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "rate_limited"
  | "forbidden"
  | "not_found";

// Campos extras do envelope (como o changedEventIds dos eventos, SPEC-80) ficam entre o
// data e o syncedAt.
export function apiOk<T>(
  body: { data: T[]; syncedAt: Date } & Record<string, unknown>,
): Response {
  return Response.json(body, { status: 200, headers: NO_STORE });
}

// Envelope de item único da escrita (SPEC-121, ADR 0020): o item alterado e, numa tarefa
// recorrente, a próxima da série (ou null).
export function apiItemOk<T>(body: {
  data: T;
  next: T | null;
  syncedAt: Date;
}): Response {
  return Response.json(body, { status: 200, headers: NO_STORE });
}

// Resposta em CSV da exportação (SPEC-185): a única fora do envelope JSON.
export function csvOk(body: string, filename: string): Response {
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      ...NO_STORE,
    },
  });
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

export const FORBIDDEN_COMPLETE_MESSAGE =
  "Este token não tem permissão para concluir tarefas.";
export const TASK_NOT_FOUND_MESSAGE = "Tarefa não encontrada.";
export const INVALID_DUE_DATE_MESSAGE =
  "O parâmetro vencimento precisa ser uma data AAAA-MM-DD.";

export function forbidden(): Response {
  return apiError(403, "forbidden", FORBIDDEN_COMPLETE_MESSAGE);
}

export function notFound(): Response {
  return apiError(404, "not_found", TASK_NOT_FOUND_MESSAGE);
}

export function invalidDueDate(): Response {
  return apiError(400, "invalid_request", INVALID_DUE_DATE_MESSAGE);
}
