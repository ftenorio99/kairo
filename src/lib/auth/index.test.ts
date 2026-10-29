// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

describe("getAuth", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("não falha na importação e explica o erro quando falta BETTER_AUTH_SECRET", async () => {
    vi.stubEnv("BETTER_AUTH_SECRET", undefined);

    const { getAuth } = await import("@/lib/auth");

    expect(() => getAuth()).toThrow(
      "BETTER_AUTH_SECRET não definida: copie .env.example para .env",
    );
  });
});
