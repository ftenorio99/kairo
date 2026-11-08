import { describe, expect, it } from "vitest";

import { createRateLimiter } from "./rate-limit";

function limiterAt(start: number) {
  let current = start;
  const limiter = createRateLimiter({
    limit: 60,
    windowMs: 60_000,
    now: () => current,
  });
  return {
    limiter,
    advance(ms: number) {
      current += ms;
    },
  };
}

// SPEC-70, CA8: 60 por minuto por token, com Retry-After até a janela virar.
describe("createRateLimiter", () => {
  it("atende 60 requisições e recusa a 61ª com retryAfterSeconds entre 1 e 60", () => {
    const { limiter, advance } = limiterAt(1_000_000);
    for (let i = 0; i < 60; i++) {
      expect(limiter.hit("token-a")).toEqual({ ok: true });
      advance(100);
    }

    const result = limiter.hit("token-a");

    // 6 segundos se passaram desde o início da janela: faltam 54.
    expect(result).toEqual({ ok: false, retryAfterSeconds: 54 });
  });

  it("devolve no mínimo 1 segundo perto do fim da janela", () => {
    const { limiter, advance } = limiterAt(0);
    for (let i = 0; i < 60; i++) limiter.hit("token-a");
    advance(59_999);

    expect(limiter.hit("token-a")).toEqual({
      ok: false,
      retryAfterSeconds: 1,
    });
  });

  it("devolve 60 segundos quando a recusa vem no início da janela", () => {
    const { limiter } = limiterAt(0);
    for (let i = 0; i < 60; i++) limiter.hit("token-a");

    expect(limiter.hit("token-a")).toEqual({
      ok: false,
      retryAfterSeconds: 60,
    });
  });

  it("volta a atender quando a janela vira", () => {
    const { limiter, advance } = limiterAt(0);
    for (let i = 0; i < 61; i++) limiter.hit("token-a");
    advance(60_000);

    expect(limiter.hit("token-a")).toEqual({ ok: true });
  });

  it("conta cada token separadamente", () => {
    const { limiter } = limiterAt(0);
    for (let i = 0; i < 60; i++) limiter.hit("token-a");

    expect(limiter.hit("token-a").ok).toBe(false);
    expect(limiter.hit("token-b")).toEqual({ ok: true });
  });
});
