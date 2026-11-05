import type { Instrumentation } from "next";

import { logError } from "@/lib/log/log-error";

// Todo erro de servidor capturado pelo Next (render, rota, action e proxy) vira
// uma linha `request.error` no stderr (ADR 0008). Nunca grava cabeçalhos,
// cookies, query string nem corpo da requisição.
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;

  logError("request.error", error, {
    method: request.method,
    path: request.path.split("?")[0],
    routePath: context.routePath,
    routeType: context.routeType,
    digest,
  });
};
