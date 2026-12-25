// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  buildCaptureRequest,
  callClaude,
  CAPTURE_TIMEOUT_MS,
  ClaudeHttpError,
  ClaudeTimeoutError,
  SYSTEM_PROMPT,
} from "./claude";
import { getClaudeConfig } from "./config";

const CONFIG = { apiKey: "chave", baseUrl: "https://claude.test" };

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// SPEC-74, CA1; issue #229, CA1.
describe("getClaudeConfig", () => {
  it("sem chave, ou com a chave vazia, desliga a interpretação", () => {
    vi.stubEnv("CLAUDE_API_KEY", "");
    expect(getClaudeConfig()).toBeNull();
    vi.stubEnv("CLAUDE_API_KEY", "   ");
    expect(getClaudeConfig()).toBeNull();
  });

  it("usa a URL padrão quando falta", () => {
    vi.stubEnv("CLAUDE_API_KEY", "chave");
    vi.stubEnv("CLAUDE_BASE_URL", "");
    expect(getClaudeConfig()).toEqual({
      apiKey: "chave",
      baseUrl: "https://api.anthropic.com",
    });
  });

  it("aceita outra URL, sem a barra final", () => {
    vi.stubEnv("CLAUDE_API_KEY", "chave");
    vi.stubEnv("CLAUDE_BASE_URL", "http://localhost:3101/");
    expect(getClaudeConfig()).toEqual({
      apiKey: "chave",
      baseUrl: "http://localhost:3101",
    });
  });
});

// SPEC-74, CA1; issue #229, CA2.
describe("buildCaptureRequest", () => {
  it("manda só a frase e a data de hoje em São Paulo, com o esquema JSON", () => {
    const body = buildCaptureRequest(
      "dentista amanhã 15h",
      new Date("2026-11-10T02:30:00Z"),
    );

    expect(body.model).toBe("claude-haiku-5-5");
    expect(body.system).toBe(SYSTEM_PROMPT);
    expect(body.messages).toEqual([
      {
        role: "user",
        content:
          "Hoje: 2026-11-09 (segunda-feira).\nFrase: dentista amanhã 15h",
      },
    ]);
    expect(body.output_config?.format).toMatchObject({
      type: "json_schema",
      schema: {
        required: ["kind", "title", "date", "time"],
        additionalProperties: false,
      },
    });
    // A API recusa valores fora do padrão neste modelo.
    expect(body).not.toHaveProperty("temperature");
  });
});

describe("callClaude", () => {
  const body = buildCaptureRequest("x", new Date());

  it("faz o POST com a chave e devolve o texto e o custo dos tokens", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      Response.json({
        content: [
          { type: "thinking", thinking: "", signature: "x" },
          { type: "text", text: '{"kind":"task"}' },
        ],
        stop_reason: "end_turn",
        usage: { input_tokens: 700, output_tokens: 60 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const reply = await callClaude(CONFIG, body);
    expect(reply.content).toBe('{"kind":"task"}');
    // 700 × 0,10 e 60 × 0,50 por milhão.
    expect(reply.cost).toBeCloseTo(0.0001, 10);

    const [url, init] = fetchMock.mock.calls[0];
    expect(String(url)).toBe("https://claude.test/v1/messages");
    expect(init.method).toBe("POST");
    const headers = new Headers(init.headers);
    expect(headers.get("authorization")).toBe("Bearer chave");
    expect(JSON.parse(init.body)).toEqual(body);
  });

  it.each(["refusal", "max_tokens"])(
    "com stop_reason %s, descarta o texto e mantém o custo",
    async (stopReason) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          Response.json({
            content: [{ type: "text", text: "{" }],
            stop_reason: stopReason,
            usage: { input_tokens: 0, output_tokens: 1_000_000 },
          }),
        ),
      );
      expect(await callClaude(CONFIG, body)).toEqual({
        content: null,
        cost: 0.5,
      });
    },
  );

  it.each([
    [{}],
    [{ content: "a", stop_reason: "end_turn", usage: { input_tokens: 1 } }],
    [
      {
        content: [{ type: "text", text: 3 }],
        stop_reason: "end_turn",
        usage: { input_tokens: -1, output_tokens: "2" },
      },
    ],
  ])("numa resposta 2xx malformada (%j), devolve nulos", async (reply) => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json(reply)));
    expect(await callClaude(CONFIG, body)).toEqual({
      content: null,
      cost: null,
    });
  });

  it.each(["text/html", "application/json"])(
    "devolve nulos quando o corpo 2xx não é JSON (%s)",
    async (contentType) => {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue(
          new Response("<html>", {
            status: 200,
            headers: { "Content-Type": contentType },
          }),
        ),
      );
      expect(await callClaude(CONFIG, body)).toEqual({
        content: null,
        cost: null,
      });
    },
  );

  it("lança ClaudeHttpError fora de 2xx, sem tentar de novo", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(Response.json({ error: "x" }, { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    const call = callClaude(CONFIG, body);
    await expect(call).rejects.toBeInstanceOf(ClaudeHttpError);
    await expect(call).rejects.toMatchObject({ status: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("aborta e lança ClaudeTimeoutError passados 8 segundos", async () => {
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

    const assertion = expect(callClaude(CONFIG, body)).rejects.toBeInstanceOf(
      ClaudeTimeoutError,
    );
    await vi.advanceTimersByTimeAsync(CAPTURE_TIMEOUT_MS);
    await assertion;
  });
});
