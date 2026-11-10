// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_MODEL, getOpenRouterConfig } from "./config";
import {
  buildCaptureRequest,
  CAPTURE_TIMEOUT_MS,
  callOpenRouter,
  OpenRouterHttpError,
  OpenRouterTimeoutError,
  SYSTEM_PROMPT,
} from "./openrouter";

const CONFIG = {
  apiKey: "chave",
  model: DEFAULT_MODEL,
  baseUrl: "https://openrouter.test/api/v1",
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

// SPEC-74, CA1.
describe("getOpenRouterConfig", () => {
  it("sem chave, ou com a chave vazia, desliga a interpretação", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "");
    expect(getOpenRouterConfig()).toBeNull();
    vi.stubEnv("OPENROUTER_API_KEY", "   ");
    expect(getOpenRouterConfig()).toBeNull();
  });

  it("usa o modelo e a URL padrão quando faltam", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "chave");
    vi.stubEnv("OPENROUTER_MODEL", "");
    vi.stubEnv("OPENROUTER_BASE_URL", "");
    expect(getOpenRouterConfig()).toEqual({
      apiKey: "chave",
      model: "deepseek/deepseek-v4.1-flash-1017",
      baseUrl: "https://openrouter.ai/api/v1",
    });
  });

  it("aceita outro modelo e outra URL, sem a barra final", () => {
    vi.stubEnv("OPENROUTER_API_KEY", "chave");
    vi.stubEnv("OPENROUTER_MODEL", "outro/modelo");
    vi.stubEnv("OPENROUTER_BASE_URL", "http://localhost:3101/api/v1/");
    expect(getOpenRouterConfig()).toEqual({
      apiKey: "chave",
      model: "outro/modelo",
      baseUrl: "http://localhost:3101/api/v1",
    });
  });
});

// SPEC-74, CA1.
describe("buildCaptureRequest", () => {
  it("manda só a frase e a data de hoje em São Paulo, com JSON estrito", () => {
    const body = buildCaptureRequest(
      "dentista amanhã 15h",
      new Date("2026-11-10T02:30:00Z"),
      DEFAULT_MODEL,
    );

    expect(body.model).toBe("deepseek/deepseek-v4.1-flash-1017");
    expect(body.messages).toEqual([
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content:
          "Hoje: 2026-11-09 (segunda-feira).\nFrase: dentista amanhã 15h",
      },
    ]);
    expect(body.response_format.type).toBe("json_schema");
    expect(body.response_format.json_schema.strict).toBe(true);
    expect(body.response_format.json_schema.schema).toMatchObject({
      required: ["kind", "title", "date", "time"],
      additionalProperties: false,
    });
  });
});

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("callOpenRouter", () => {
  const body = buildCaptureRequest("x", new Date(), DEFAULT_MODEL);

  it("faz o POST com o Bearer e devolve o conteúdo e o custo", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"kind":"task"}' } }],
        usage: { cost: 0.00002 },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    expect(await callOpenRouter(CONFIG, body)).toEqual({
      content: '{"kind":"task"}',
      cost: 0.00002,
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://openrouter.test/api/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer chave");
    expect(JSON.parse(init.body)).toEqual(body);
  });

  it.each([
    [{}, { content: null, cost: null }],
    [
      { choices: [{ message: { content: 3 } }], usage: { cost: -1 } },
      { content: null, cost: null },
    ],
    [
      { choices: [{ message: { content: "a" } }], usage: { cost: "0.1" } },
      { content: "a", cost: null },
    ],
  ])(
    "numa resposta 2xx malformada (%j), devolve nulos",
    async (reply, expected) => {
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(jsonResponse(reply)));
      expect(await callOpenRouter(CONFIG, body)).toEqual(expected);
    },
  );

  it("devolve nulos quando o corpo 2xx não é JSON", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("<html>", { status: 200 })),
    );
    expect(await callOpenRouter(CONFIG, body)).toEqual({
      content: null,
      cost: null,
    });
  });

  it("lança OpenRouterHttpError fora de 2xx", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(jsonResponse({ error: "x" }, 500)),
    );
    await expect(callOpenRouter(CONFIG, body)).rejects.toBeInstanceOf(
      OpenRouterHttpError,
    );
  });

  it("aborta e lança OpenRouterTimeoutError passados 8 segundos", async () => {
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

    const call = callOpenRouter(CONFIG, body);
    const assertion = expect(call).rejects.toBeInstanceOf(
      OpenRouterTimeoutError,
    );
    await vi.advanceTimersByTimeAsync(CAPTURE_TIMEOUT_MS - 1);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
  });
});

beforeEach(() => {
  vi.stubEnv("OPENROUTER_MODEL", "");
});
