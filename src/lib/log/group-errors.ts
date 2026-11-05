// Agrupa as linhas de erro do log do container (ADR 0008) para o
// `make homolog-logs`. Função pura: quem chama lê o log e imprime o resultado.

export type ErrorGroup = {
  event: string;
  route: string;
  message: string;
  count: number;
  lastTs: string;
  firstStackLine?: string;
};

// Prefixo do `docker logs --timestamps`: `2026-11-05T10:00:00.123456789Z `.
const DOCKER_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\S+Z /;
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const DIGITS = /\d+/g;

export function normalizeMessage(message: string): string {
  return message
    .replace(UUID, "<id>")
    .replace(DIGITS, "<n>")
    .replace(/\s+/g, " ")
    .trim();
}

type ParsedLine = {
  event: string;
  ts: string;
  message: string;
  route: string;
  stack?: string;
};

function parseLine(line: string): ParsedLine | null {
  const json = line.replace(DOCKER_TIMESTAMP, "").trim();
  if (!json.startsWith("{")) return null;

  let entry: unknown;
  try {
    entry = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof entry !== "object" || entry === null) return null;

  const record = entry as Record<string, unknown>;
  if (typeof record.event !== "string" || record.level !== "error") return null;

  const text = (value: unknown) => (typeof value === "string" ? value : "");
  return {
    event: record.event,
    ts: text(record.ts),
    message: text(record.message),
    route: text(record.routePath) || text(record.path) || "-",
    stack: typeof record.stack === "string" ? record.stack : undefined,
  };
}

// A primeira linha da stack que aponta para código (`at …`), já que a linha 0
// repete o nome e a mensagem do erro.
function firstFrame(stack?: string): string | undefined {
  return stack
    ?.split("\n")
    .map((line) => line.trim())
    .find((line) => line.startsWith("at "));
}

export function groupErrors(lines: string[]): ErrorGroup[] {
  const groups = new Map<string, ErrorGroup>();

  for (const line of lines) {
    const parsed = parseLine(line);
    if (!parsed) continue;

    const message = normalizeMessage(parsed.message);
    const key = JSON.stringify([parsed.event, parsed.route, message]);
    const group = groups.get(key);

    if (!group) {
      groups.set(key, {
        event: parsed.event,
        route: parsed.route,
        message,
        count: 1,
        lastTs: parsed.ts,
        firstStackLine: firstFrame(parsed.stack),
      });
      continue;
    }

    group.count += 1;
    if (parsed.ts >= group.lastTs) {
      group.lastTs = parsed.ts;
      group.firstStackLine = firstFrame(parsed.stack);
    }
  }

  return [...groups.values()].sort(
    (a, b) => b.count - a.count || b.lastTs.localeCompare(a.lastTs),
  );
}

function formatTs(ts: string): string {
  return ts.replace("T", " ").replace(/\.\d+Z$|Z$/, "");
}

export function formatGroups(groups: ErrorGroup[], since: string): string {
  if (groups.length === 0) return `Nenhum erro desde ${since}.`;

  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const rows = groups.map((group) => [
    String(group.count),
    formatTs(group.lastTs),
    group.event,
    group.route,
    group.message,
  ]);
  const header = ["QTD", "ÚLTIMA (UTC)", "EVENTO", "ROTA", "MENSAGEM"];
  const widths = header.map((title, column) =>
    Math.max(title.length, ...rows.map((row) => row[column].length)),
  );
  const countWidth = widths[0];

  const formatRow = (row: string[]) =>
    row
      .map((cell, column) => {
        if (column === 0) return cell.padStart(countWidth);
        if (column === row.length - 1) return cell;
        return cell.padEnd(widths[column]);
      })
      .join("  ");

  const lines = [
    `Erros desde ${since} (${groups.length} ${groups.length === 1 ? "grupo" : "grupos"}, ${total} ${total === 1 ? "ocorrência" : "ocorrências"})`,
    formatRow(header),
  ];
  groups.forEach((group, index) => {
    lines.push(formatRow(rows[index]));
    if (group.firstStackLine) {
      lines.push(`${" ".repeat(countWidth + 2)}${group.firstStackLine}`);
    }
  });
  return lines.join("\n");
}
