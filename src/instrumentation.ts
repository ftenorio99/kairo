import type { Instrumentation } from "next";

import { logRequestError } from "@/lib/log/log-request-error";

// Todo erro de servidor capturado pelo Next (render, rota e action) vira uma
// linha `request.error` no stderr (ADR 0008). Os erros do `proxy` são gravados
// pelo próprio `proxy` (#59): com ele em Node, o Next 16.4 não os repassa para
// cá, e ignorá-los aqui evita a linha em dobro se uma versão futura repassar.
export const onRequestError: Instrumentation.onRequestError = (
  error,
  request,
  context,
) => {
  if (context.routeType === "proxy") return;

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;

  logRequestError(error, request, {
    routePath: context.routePath,
    routeType: context.routeType,
    digest,
  });
};
