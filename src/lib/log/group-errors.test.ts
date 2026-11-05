// @vitest-environment node
import { describe, expect, it } from "vitest";

import { formatGroups, groupErrors, normalizeMessage } from "./group-errors";

function line(fields: Record<string, unknown>, dockerTs?: string) {
  const json = JSON.stringify({ level: "error", ...fields });
  return dockerTs ? `${dockerTs} ${json}` : json;
}

const ID_1 = "3f2a1c4e-9b7d-4e2a-8c1f-0a1b2c3d4e5f";
const ID_2 = "7d8e9f0a-1b2c-4d3e-9f4a-5b6c7d8e9f0a";

// Log de exemplo: linhas do Next, JSON sem `event`, prefixos do --timestamps e
// dois erros da mesma rota com IDs diferentes.
const sample = [
  "2026-11-05T09:59:59.000000001Z   ▲ Next.js 16.4.3",
  "2026-11-05T09:59:59.100000000Z  ✓ Ready in 120ms",
  "⨯ Error: Evento não encontrado",
  "{ isso não é json",
  JSON.stringify({ level: "error", message: "sem event" }),
  line({ event: "request.info", level: "info", message: "ignorada" }),
  line(
    {
      ts: "2026-11-05T10:00:00.000Z",
      event: "request.error",
      path: `/events/${ID_1}`,
      routePath: "/events/[id]",
      message: `Evento ${ID_1} não encontrado`,
      stack: `Error: Evento ${ID_1} não encontrado\n    at getEvent (src/lib/events/queries.ts:40:11)`,
    },
    "2026-11-05T10:00:00.123456789Z",
  ),
  line(
    {
      ts: "2026-11-05T10:02:11.000Z",
      event: "request.error",
      path: `/events/${ID_2}`,
      routePath: "/events/[id]",
      message: `Evento ${ID_2} não encontrado`,
      stack: `Error: Evento ${ID_2} não encontrado\n    at getEvent (src/lib/events/queries.ts:42:11)\n    at Page (src/app/events/[id]/page.tsx:9:3)`,
    },
    "2026-11-05T10:02:11.000000000Z",
  ),
  line({
    ts: "2026-11-05T10:05:00.000Z",
    event: "db.health",
    message: "connect ECONNREFUSED 172.18.0.2:5432",
    stack: "Error: connect ECONNREFUSED\n    at TCPConnectWrap.afterConnect",
  }),
];

describe("normalizeMessage", () => {
  it("troca UUIDs por <id> e sequências de dígitos por <n>", () => {
    expect(normalizeMessage(`Evento ${ID_1} e tarefa 42 em 10:02`)).toBe(
      "Evento <id> e tarefa <n> em <n>:<n>",
    );
  });
});

describe("groupErrors", () => {
  it("agrupa a mesma rota com IDs diferentes num grupo só", () => {
    const groups = groupErrors(sample);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toEqual({
      event: "request.error",
      route: "/events/[id]",
      message: "Evento <id> não encontrado",
      count: 2,
      lastTs: "2026-11-05T10:02:11.000Z",
      firstStackLine: "at getEvent (src/lib/events/queries.ts:42:11)",
    });
  });

  it("usa o path quando não há routePath, e '-' sem nenhum dos dois", () => {
    const groups = groupErrors([
      line({ ts: "t1", event: "request.error", path: "/x", message: "a" }),
      line({ ts: "t1", event: "db.health", message: "b" }),
    ]);

    expect(groups.map((group) => group.route).sort()).toEqual(["-", "/x"]);
  });

  it("separa grupos por evento, rota e mensagem", () => {
    const groups = groupErrors([
      line({ ts: "t1", event: "request.error", routePath: "/a", message: "m" }),
      line({ ts: "t1", event: "request.error", routePath: "/b", message: "m" }),
      line({ ts: "t1", event: "db.health", routePath: "/a", message: "m" }),
      line({ ts: "t1", event: "request.error", routePath: "/a", message: "z" }),
    ]);

    expect(groups).toHaveLength(4);
  });

  it("ordena por contagem decrescente e depois pela última ocorrência", () => {
    const groups = groupErrors([
      line({ ts: "2026-11-05T10:00:00Z", event: "a", message: "velho" }),
      line({ ts: "2026-11-05T11:00:00Z", event: "a", message: "novo" }),
      line({ ts: "2026-11-05T09:00:00Z", event: "a", message: "dois" }),
      line({ ts: "2026-11-05T09:01:00Z", event: "a", message: "dois" }),
    ]);

    expect(groups.map((group) => group.message)).toEqual([
      "dois",
      "novo",
      "velho",
    ]);
  });

  it("ignora linhas que não são JSON, sem event ou com level diferente de error", () => {
    expect(groupErrors(sample.slice(0, 6))).toEqual([]);
    expect(groupErrors(["", "null", "[1,2]", '"texto"'])).toEqual([]);
  });
});

describe("formatGroups", () => {
  it("avisa quando não há erro no período", () => {
    expect(formatGroups([], "24h")).toBe("Nenhum erro desde 24h.");
  });

  it("monta a tabela com contagem, última ocorrência e a primeira linha da stack", () => {
    const output = formatGroups(groupErrors(sample), "24h");
    const lines = output.split("\n");

    expect(lines[0]).toBe("Erros desde 24h (2 grupos, 3 ocorrências)");
    expect(lines[1]).toMatch(
      /^QTD\s+ÚLTIMA \(UTC\)\s+EVENTO\s+ROTA\s+MENSAGEM$/,
    );
    expect(lines[2]).toMatch(
      /^\s+2\s+2026-11-05 10:02:11\s+request\.error\s+\/events\/\[id\]\s+Evento <id> não encontrado$/,
    );
    expect(lines[3]).toBe("     at getEvent (src/lib/events/queries.ts:42:11)");
    expect(lines[4]).toMatch(/^\s+1\s+2026-11-05 10:05:00\s+db\.health\s+-\s+/);
  });
});
