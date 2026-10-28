import { afterAll, describe, expect, it, vi } from "vitest";

import { createDb } from "@/db";
import { checkDatabase } from "@/db/health";

describe("checkDatabase", () => {
  const closedPort = createDb("postgres://kairo:kairo@127.0.0.1:1/kairo");

  afterAll(async () => {
    await closedPort.$client.end();
  });

  it("devolve true com o banco de teste de pé", async () => {
    await expect(checkDatabase()).resolves.toBe(true);
  });

  it("devolve false, sem lançar erro, quando o banco não responde", async () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});

    await expect(checkDatabase(closedPort)).resolves.toBe(false);
    expect(consoleError).toHaveBeenCalled();

    consoleError.mockRestore();
  });
});
