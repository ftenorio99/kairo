// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";

describe("getDb", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("não falha na importação e explica o erro quando falta DATABASE_URL", async () => {
    vi.stubEnv("DATABASE_URL", "");

    const { getDb } = await import("@/db");

    expect(() => getDb()).toThrow(
      "DATABASE_URL não definida: copie .env.example para .env",
    );
  });
});
