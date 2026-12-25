// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildErrorEntry, logError } from "@/lib/log/log-error";

import { CAPTURE_TIMEOUT_MS } from "./claude";
import { interpretCapture } from "./interpret";
import { capReached, recordUsage } from "./usage";

vi.mock("@/lib/log/log-error", async (original) => ({
  ...(await original<typeof import("@/lib/log/log-error")>()),
  logError: vi.fn(),
}));
vi.mock("./usage", () => ({
  FALLBACK_COST_USD: 0.01,
  capReached: vi.fn(),
  recordUsage: vi.fn(),
}));

const PHRASE = "dentista amanhã 15h";
const NOW = new Date("2026-11-10T12:00:00Z");

beforeEach(() => {
  vi.stubEnv("CLAUDE_API_KEY", "chave");
  vi.stubEnv("CLAUDE_BASE_URL", "https://claude.test");
  vi.mocked(logError).mockReset();
  vi.mocked(capReached).mockReset().mockResolvedValue(false);
  vi.mocked(recordUsage).mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// A linha que iria de fato para o log: o JSON.stringify de um Error perde name, message e
// stack, que não são enumeráveis, então a conferência passa pelo buildErrorEntry.
function logged() {
  return JSON.stringify(
    vi
      .mocked(logError)
      .mock.calls.map(([event, error, extra]) =>
        buildErrorEntry(event, error, extra),
      ),
  );
}

// SPEC-74, CA4.
describe("interpretCapture", () => {
  it.each(["", "  "])(
    "com a chave %j, falha sem chamar o fetch nem consultar o teto",
    async (key) => {
      vi.stubEnv("CLAUDE_API_KEY", key);
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);

      expect(await interpretCapture(PHRASE, NOW)).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(capReached).not.toHaveBeenCalled();
      expect(logError).not.toHaveBeenCalled();
    },
  );

  it("com o teto atingido, falha sem chamar o fetch", async () => {
    vi.mocked(capReached).mockResolvedValue(true);
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    expect(await interpretCapture(PHRASE, NOW)).toBeNull();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(recordUsage).not.toHaveBeenCalled();
  });

  it("com HTTP 500, falha com o log capture.ai_failed, sem registrar gasto", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          Response.json(
            { error: { type: "api_error", message: "dentista amanhã" } },
            { status: 500 },
          ),
        ),
    );

    expect(await interpretCapture(PHRASE, NOW)).toBeNull();
    expect(logError).toHaveBeenCalledWith(
      "capture.ai_failed",
      expect.any(Error),
      { status: 500 },
    );
    expect(recordUsage).not.toHaveBeenCalled();
    expect(logged()).not.toContain("dentista");
  });

  it("com erro de rede, falha com o log capture.ai_failed", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("fetch failed")),
    );

    expect(await interpretCapture(PHRASE, NOW)).toBeNull();
    expect(vi.mocked(logError).mock.calls[0][0]).toBe("capture.ai_failed");
    expect(recordUsage).not.toHaveBeenCalled();
    expect(logged()).not.toContain("dentista");
  });

  it("passados 8 segundos, aborta e falha com o log capture.ai_failed", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: RequestInit) =>
          new Promise((_resolve, reject) => {
            init.signal!.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
      ),
    );

    const result = interpretCapture(PHRASE, NOW);
    await vi.advanceTimersByTimeAsync(CAPTURE_TIMEOUT_MS);

    expect(await result).toBeNull();
    const [event, error] = vi.mocked(logError).mock.calls[0];
    expect(event).toBe("capture.ai_failed");
    expect((error as Error).name).toBe("ClaudeTimeoutError");
    expect(recordUsage).not.toHaveBeenCalled();
  });

  it("com uma resposta válida, devolve a interpretação e registra o custo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          content: [
            {
              type: "text",
              text: JSON.stringify({
                kind: "event",
                title: "Dentista",
                date: "2026-11-11",
                time: "15:00",
              }),
            },
          ],
          stop_reason: "end_turn",
          usage: { input_tokens: 1_000_000, output_tokens: 0 },
        }),
      ),
    );

    expect(await interpretCapture(PHRASE, NOW)).toEqual({
      kind: "event",
      title: "Dentista",
      date: "2026-11-11",
      time: "15:00",
    });
    expect(recordUsage).toHaveBeenCalledWith(0.1, NOW);
    expect(logError).not.toHaveBeenCalled();
  });

  it("com uma resposta 2xx inválida, registra o custo e loga capture.ai_invalid sem a frase", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        Response.json({
          content: [
            {
              type: "text",
              text: '{"kind":"event","title":"dentista amanhã"}',
            },
          ],
          stop_reason: "end_turn",
        }),
      ),
    );

    expect(await interpretCapture(PHRASE, NOW)).toBeNull();
    expect(recordUsage).toHaveBeenCalledWith(0.01, NOW);
    expect(vi.mocked(logError).mock.calls[0][0]).toBe("capture.ai_invalid");
    expect(logged()).not.toContain("dentista");
  });
});
