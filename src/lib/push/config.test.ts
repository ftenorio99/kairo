import { afterEach, describe, expect, it, vi } from "vitest";

import { getVapidConfig } from "./config";

// SPEC-25, CA5: sem alguma das três variáveis, as notificações ficam desligadas.
const VARS = {
  VAPID_PUBLIC_KEY: "chave-publica",
  VAPID_PRIVATE_KEY: "chave-privada",
  VAPID_SUBJECT: "mailto:eu@exemplo.com",
};

function setVars(vars: Record<string, string>) {
  for (const [name, value] of Object.entries(vars)) vi.stubEnv(name, value);
}

describe("getVapidConfig", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("devolve as três chaves quando estão definidas", () => {
    setVars(VARS);
    expect(getVapidConfig()).toEqual({
      publicKey: "chave-publica",
      privateKey: "chave-privada",
      subject: "mailto:eu@exemplo.com",
    });
  });

  it.each(Object.keys(VARS))("devolve null sem %s", (missing) => {
    setVars({ ...VARS, [missing]: "" });
    expect(getVapidConfig()).toBeNull();

    setVars({ ...VARS, [missing]: "   " });
    expect(getVapidConfig()).toBeNull();
  });
});
