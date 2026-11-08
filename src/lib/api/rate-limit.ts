// Limite de requisições da API de leitura (SPEC-70, ADR 0016): janela fixa por chave (o id do
// token), guardada em memória. Vale por processo e zera a cada deploy, como o limite do login
// (ADR 0003): o deploy tem um processo só (ADR 0007).

export type RateLimitResult =
  { ok: true } | { ok: false; retryAfterSeconds: number };

type Window = { windowStart: number; count: number };

export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
}) {
  const windows = new Map<string, Window>();

  // Remove as janelas vencidas, para o Map não crescer com tokens que pararam de chamar.
  function sweep(at: number) {
    for (const [key, window] of windows) {
      if (at - window.windowStart >= windowMs) windows.delete(key);
    }
  }

  return {
    hit(key: string): RateLimitResult {
      const at = now();
      let window = windows.get(key);
      if (!window || at - window.windowStart >= windowMs) {
        sweep(at);
        window = { windowStart: at, count: 0 };
        windows.set(key, window);
      }
      if (window.count >= limit) {
        const remainingMs = window.windowStart + windowMs - at;
        return {
          ok: false,
          retryAfterSeconds: Math.max(1, Math.ceil(remainingMs / 1000)),
        };
      }
      window.count += 1;
      return { ok: true };
    },
  };
}

export const API_RATE_LIMIT = 60;

// Instância única, usada por authenticateApiRequest.
export const apiRateLimiter = createRateLimiter({
  limit: API_RATE_LIMIT,
  windowMs: 60_000,
});
