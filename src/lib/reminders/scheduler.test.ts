// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { SCHEDULER_INTERVAL_MS, startReminderScheduler } from "./scheduler";

// SPEC-26, CA11: o laço verifica ao iniciar e a cada 30 s, sem sobreposição e sem parar
// por erro.

describe("startReminderScheduler", () => {
  let stop: (() => void) | undefined;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    stop?.();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("verifica ao iniciar e a cada 30 segundos", async () => {
    expect(SCHEDULER_INTERVAL_MS).toBe(30_000);
    const tick = vi.fn().mockResolvedValue(undefined);

    stop = startReminderScheduler({ tick });
    await vi.advanceTimersByTimeAsync(0);
    expect(tick).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(29_999);
    expect(tick).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(tick).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(tick).toHaveBeenCalledTimes(4);
  });

  it("não começa uma verificação enquanto a anterior roda", async () => {
    let finish: () => void = () => {};
    const tick = vi.fn(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );

    stop = startReminderScheduler({ tick });
    await vi.advanceTimersByTimeAsync(90_000);
    expect(tick).toHaveBeenCalledTimes(1);

    finish();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("registra o erro de uma verificação e continua", async () => {
    const write = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);
    const tick = vi
      .fn()
      .mockRejectedValueOnce(new Error("banco fora do ar"))
      .mockResolvedValue(undefined);

    stop = startReminderScheduler({ tick });
    await vi.advanceTimersByTimeAsync(0);
    expect(JSON.parse(String(write.mock.calls[0][0]))).toMatchObject({
      event: "reminder.tick_error",
      message: "banco fora do ar",
    });

    await vi.advanceTimersByTimeAsync(30_000);
    expect(tick).toHaveBeenCalledTimes(2);
  });

  it("a função devolvida para o laço", async () => {
    const tick = vi.fn().mockResolvedValue(undefined);
    startReminderScheduler({ tick })();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(tick).toHaveBeenCalledTimes(1);
  });
});
