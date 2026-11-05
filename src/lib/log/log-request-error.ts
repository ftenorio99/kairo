import { logError } from "./log-error";

// Ponto único que monta a linha `request.error` (ADR 0008), usado pelo
// `onRequestError` e pelo `proxy`. Grava só método, caminho sem a query e a
// rota: nunca cabeçalhos, cookies, query string nem corpo da requisição.
export function logRequestError(
  error: unknown,
  request: { method: string; path: string },
  context: { routePath: string; routeType: string; digest?: string },
) {
  logError("request.error", error, {
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    digest: context.digest,
  });
}
