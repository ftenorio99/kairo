import type { BetterAuthOptions } from "better-auth";

import { logError, MAX_MESSAGE_LENGTH } from "@/lib/log/log-error";
import { redactQueryParams } from "@/lib/log/redact";

type AuthLogger = NonNullable<BetterAuthOptions["logger"]>;

// Logger do Better Auth (#60, ADR 0008). Os erros saem como a linha JSON
// `auth.error`, já sem os valores dos parâmetros de query. A saída padrão
// imprimia o erro inteiro, com o token da sessão. Os avisos continuam em texto,
// sem os argumentos extras. `info` e `debug` ficam abaixo do nível `warn`,
// que é o padrão do Better Auth.
export const authLogger: AuthLogger = {
  level: "warn",
  log(level, message, ...args) {
    if (level === "error") {
      const error = args.find((arg) => arg instanceof Error) ?? message;
      logError("auth.error", error, {
        authMessage: redactQueryParams(message).slice(0, MAX_MESSAGE_LENGTH),
      });
      return;
    }
    if (level === "warn") {
      process.stderr.write(
        `WARN [Better Auth]: ${redactQueryParams(message)}\n`,
      );
    }
  },
};
