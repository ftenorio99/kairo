// @vitest-environment node
import { DrizzleQueryError } from "drizzle-orm/errors";
import { afterEach, describe, expect, it, vi } from "vitest";

import { authLogger } from "./logger";

function captureStderr() {
  const write = vi
    .spyOn(process.stderr, "write")
    .mockImplementation(() => true);
  return () => write.mock.calls.map(([chunk]) => String(chunk));
}

const log = authLogger.log!;

describe("authLogger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("grava o erro do Better Auth como auth.error, sem os valores da query", () => {
    const lines = captureStderr();
    const error = new DrizzleQueryError(
      'select * from "session" where "token" = $1',
      ["segredo-123"],
      new Error("connect ECONNREFUSED"),
    );

    log("error", "INTERNAL_SERVER_ERROR", error);

    expect(lines()).toHaveLength(1);
    expect(lines()[0]).not.toContain("segredo-123");
    expect(JSON.parse(lines()[0])).toMatchObject({
      level: "error",
      event: "auth.error",
      authMessage: "INTERNAL_SERVER_ERROR",
      name: "Error",
      message:
        'Failed query: select * from "session" where "token" = $1\nparams: <omitidos>',
    });
  });

  it("usa a própria mensagem como erro quando não há um Error nos argumentos", () => {
    const lines = captureStderr();

    log("error", "falhou\nparams: segredo-123", { detalhe: "x" });

    const entry = JSON.parse(lines()[0]);
    expect(lines()[0]).not.toContain("segredo-123");
    expect(entry).toMatchObject({
      event: "auth.error",
      name: "NonError",
      message: "falhou\nparams: <omitidos>",
      authMessage: "falhou\nparams: <omitidos>",
    });
  });

  it("escreve o aviso em texto, sem os argumentos extras", () => {
    const lines = captureStderr();

    log("warn", "aviso do auth", { segredo: "segredo-123" });

    expect(lines()).toEqual(["WARN [Better Auth]: aviso do auth\n"]);
  });

  it("não escreve nada em info e debug", () => {
    const lines = captureStderr();

    log("info", "info");
    log("debug", "debug");

    expect(lines()).toEqual([]);
  });

  it("usa o nível warn, o padrão do Better Auth", () => {
    expect(authLogger.level).toBe("warn");
  });
});
