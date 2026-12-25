import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/db";
import { aiUsage } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import { interpretCapture } from "./interpret";
import { capReached, monthlySpend, recordUsage } from "./usage";

const NOW = new Date("2026-11-10T12:00:00Z");

// Tokens de saída que custam `usd` dólares, a US$ 0,50 por milhão.
function outputCosting(usd: number) {
  return { input_tokens: 0, output_tokens: Math.round(usd * 2_000_000) };
}

function reply(text: string, usage?: unknown) {
  return Response.json({
    content: [{ type: "text", text }],
    stop_reason: "end_turn",
    ...(usage === undefined ? {} : { usage }),
  });
}

const VALID = JSON.stringify({
  kind: "task",
  title: "Comprar pão",
  date: null,
  time: null,
});

async function costs() {
  const rows = await getDb().select().from(aiUsage);
  return rows.map((row) => Number(row.costUsd)).sort();
}

beforeEach(async () => {
  await resetAuthTables();
  vi.stubEnv("CLAUDE_API_KEY", "chave");
  vi.stubEnv("CLAUDE_BASE_URL", "https://claude.test");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// SPEC-74, CA5.
describe("registro do gasto", () => {
  it("grava o custo dos tokens de uma resposta válida", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(reply(VALID, outputCosting(0.00004))),
    );

    expect(await interpretCapture("comprar pão", NOW)).not.toBeNull();
    expect(await costs()).toEqual([0.00004]);
  });

  it("sem a contagem de tokens, grava 0,01", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(reply(VALID)));

    await interpretCapture("comprar pão", NOW);
    expect(await costs()).toEqual([0.01]);
  });

  it("uma resposta 2xx inválida também grava o custo", async () => {
    vi.spyOn(process.stderr, "write").mockReturnValue(true);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(reply("não é json", outputCosting(0.00002))),
    );

    expect(await interpretCapture("comprar pão", NOW)).toBeNull();
    expect(await costs()).toEqual([0.00002]);
  });
});

// SPEC-74, CA6.
describe("gasto do mês", () => {
  it("conta só as linhas a partir da 00:00 do dia 1 em São Paulo", async () => {
    await recordUsage(0.5, new Date("2026-11-01T02:59:59Z")); // 31/10, 23:59:59
    await recordUsage(0.25, new Date("2026-11-01T03:00:00Z")); // 01/11, 00:00
    await recordUsage(0.125, new Date("2026-11-30T12:00:00Z"));
    await recordUsage(0.0625, new Date("2026-12-01T03:00:00Z")); // dezembro

    expect(await monthlySpend(new Date("2026-11-15T12:00:00Z"))).toBe(0.375);
    expect(await monthlySpend(new Date("2026-10-31T12:00:00Z"))).toBe(0.5);
    // 30/11, 23:30 em São Paulo ainda é novembro.
    expect(await monthlySpend(new Date("2026-12-01T02:30:00Z"))).toBe(0.375);
    expect(await monthlySpend(new Date("2026-12-01T03:00:00Z"))).toBe(0.0625);
  });

  it("sem linhas, o gasto é zero", async () => {
    expect(await monthlySpend(NOW)).toBe(0);
  });

  it("com 0,99, chama o modelo; com 1,00, o teto está atingido", async () => {
    await recordUsage(0.99, NOW);
    expect(await capReached(NOW)).toBe(false);
    const fetchMock = vi
      .fn()
      .mockResolvedValue(reply(VALID, outputCosting(0.02)));
    vi.stubGlobal("fetch", fetchMock);

    // A chamada abaixo do teto acontece, mesmo que passe dele.
    expect(await interpretCapture("comprar pão", NOW)).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    expect(await monthlySpend(NOW)).toBeCloseTo(1.01, 8);
    expect(await interpretCapture("comprar pão", NOW)).toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("com exatamente 1,00, não chama o modelo", async () => {
    await recordUsage(1, NOW);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await capReached(NOW)).toBe(true);
    expect(await interpretCapture("comprar pão", NOW)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
