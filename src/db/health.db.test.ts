import { afterAll, describe, expect, it, vi } from "vitest";

import { createDb } from "@/db";
import { checkDatabase } from "@/db/health";
import * as log from "@/lib/log/log-error";

describe("checkDatabase", () => {
  const closedPort = createDb("postgres://kairo:kairo@127.0.0.1:1/kairo");

  afterAll(async () => {
    await closedPort.$client.end();
  });

  it("devolve true com o banco de teste de pé", async () => {
    await expect(checkDatabase()).resolves.toBe(true);
  });

  it("devolve false, sem lançar erro, quando o banco não responde", async () => {
    const write = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    const logError = vi.spyOn(log, "logError");

    await expect(checkDatabase(closedPort)).resolves.toBe(false);
    expect(logError).toHaveBeenCalledWith("db.health", expect.anything());
    const entry = JSON.parse(String(write.mock.calls.at(-1)?.[0]));
    expect(entry).toMatchObject({ level: "error", event: "db.health" });

    logError.mockRestore();
    write.mockRestore();
  });
});
