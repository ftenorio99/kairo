// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logError } from "./log-error";

function captureStderr() {
  const write = vi
    .spyOn(process.stderr, "write")
    .mockImplementation(() => true);
  return {
    write,
    lines: () => write.mock.calls.map(([chunk]) => String(chunk)),
  };
}

describe("logError", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-11-05T10:00:00.000Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("escreve uma única linha JSON com os campos do erro e os extras", () => {
    const stderr = captureStderr();
    const error = new TypeError("falhou\nna segunda linha");

    logError("request.error", error, { method: "GET", status: 500 });

    const lines = stderr.lines();
    expect(lines).toHaveLength(1);
    expect(lines[0].endsWith("\n")).toBe(true);
    expect(lines[0].slice(0, -1)).not.toContain("\n");

    const entry = JSON.parse(lines[0]);
    expect(entry).toMatchObject({
      ts: "2026-11-05T10:00:00.000Z",
      level: "error",
      event: "request.error",
      name: "TypeError",
      message: "falhou\nna segunda linha",
      method: "GET",
      status: 500,
    });
    expect(entry.stack).toContain("TypeError: falhou");
  });

  it("deixa de fora os extras com valor undefined", () => {
    const stderr = captureStderr();

    logError("request.error", new Error("x"), { digest: undefined, path: "/" });

    const entry = JSON.parse(stderr.lines()[0]);
    expect(entry).not.toHaveProperty("digest");
    expect(entry.path).toBe("/");
  });

  it("limita a stack a 20 linhas e a mensagem a 1.000 caracteres", () => {
    const stderr = captureStderr();
    const error = new Error("a".repeat(1500));
    error.stack = Array.from({ length: 50 }, (_, i) => `linha ${i}`).join("\n");

    logError("db.health", error);

    const entry = JSON.parse(stderr.lines()[0]);
    expect(entry.message).toHaveLength(1000);
    expect(entry.stack.split("\n")).toHaveLength(20);
    expect(entry.stack.split("\n")[19]).toBe("linha 19");
  });

  it("registra um valor que não é Error como NonError, sem stack", () => {
    const stderr = captureStderr();

    logError("request.error", "x");
    logError("request.error", 42);

    const [first, second] = stderr.lines().map((line) => JSON.parse(line));
    expect(first).toMatchObject({ name: "NonError", message: "x" });
    expect(first).not.toHaveProperty("stack");
    expect(second).toMatchObject({ name: "NonError", message: "42" });
  });
});
