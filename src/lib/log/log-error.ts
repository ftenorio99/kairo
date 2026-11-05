// Logger de erros do servidor (ADR 0008): uma linha JSON por erro, no stderr do
// processo, que o Docker guarda e gira. Usa só o `process`, sem módulos do Node,
// para rodar também no runtime do `proxy`.

export type LogExtra = Record<string, string | number | undefined>;

export type ErrorLogEntry = {
  ts: string;
  level: "error";
  event: string;
  name: string;
  message: string;
  stack?: string;
  [field: string]: string | number | undefined;
};

export const MAX_STACK_LINES = 20;
export const MAX_MESSAGE_LENGTH = 1000;

export function buildErrorEntry(
  event: string,
  error: unknown,
  extra: LogExtra = {},
): ErrorLogEntry {
  const entry: ErrorLogEntry = {
    ts: new Date().toISOString(),
    level: "error",
    event,
    name: "NonError",
    message: "",
  };

  if (error instanceof Error) {
    entry.name = error.name;
    entry.message = error.message.slice(0, MAX_MESSAGE_LENGTH);
    if (error.stack) {
      entry.stack = error.stack
        .split("\n")
        .slice(0, MAX_STACK_LINES)
        .join("\n");
    }
  } else {
    entry.message = String(error).slice(0, MAX_MESSAGE_LENGTH);
  }

  for (const [key, value] of Object.entries(extra)) {
    if (value !== undefined) entry[key] = value;
  }

  return entry;
}

// O `JSON.stringify` escapa as quebras de linha da stack e da mensagem, então a
// saída é sempre uma linha só.
export function logError(event: string, error: unknown, extra?: LogExtra) {
  process.stderr.write(
    JSON.stringify(buildErrorEntry(event, error, extra)) + "\n",
  );
}
