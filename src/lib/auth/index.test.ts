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

describe("advancedOptions", () => {
  it("usa o cabeçalho de IP informado em AUTH_IP_HEADER", async () => {
    const { advancedOptions } = await import("@/lib/auth");

    expect(advancedOptions("x-real-ip")).toEqual({
      ipAddress: { ipAddressHeaders: ["x-real-ip"] },
    });
  });

  it("mantém o padrão do Better Auth sem a variável", async () => {
    const { advancedOptions } = await import("@/lib/auth");

    expect(advancedOptions(undefined)).toBeUndefined();
    expect(advancedOptions("  ")).toBeUndefined();
  });
});
