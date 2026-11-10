// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import { interpretCapture as interpret } from "@/lib/capture/interpret";
import { logError } from "@/lib/log/log-error";

import { interpretCapture } from "./capture";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/capture/interpret", () => ({ interpretCapture: vi.fn() }));
vi.mock("@/lib/log/log-error", () => ({ logError: vi.fn() }));

const someSession = { user: { id: "u1" }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const EVENT = {
  kind: "event" as const,
  title: "Dentista",
  date: "2026-11-11",
  time: "15:00",
};

beforeEach(() => {
  vi.mocked(requireSession).mockReset().mockResolvedValue(someSession);
  vi.mocked(interpret).mockReset();
  vi.mocked(logError).mockReset();
});

// SPEC-74, CA7.
describe("interpretCapture (action)", () => {
  it("exige a sessão antes de tudo", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("sem sessão"));

    await expect(interpretCapture("dentista amanhã 15h")).rejects.toThrow(
      "sem sessão",
    );
    expect(interpret).not.toHaveBeenCalled();
  });

  it("devolve a interpretação com a frase sem os espaços nas pontas", async () => {
    vi.mocked(interpret).mockResolvedValue(EVENT);

    expect(await interpretCapture("  dentista amanhã 15h ")).toEqual({
      ok: true,
      data: EVENT,
    });
    expect(interpret).toHaveBeenCalledWith("dentista amanhã 15h");
  });

  it.each(["", "   ", "a".repeat(201)])(
    "com a frase inválida %#, falha sem interpretar",
    async (text) => {
      expect(await interpretCapture(text)).toEqual({ ok: false });
      expect(interpret).not.toHaveBeenCalled();
    },
  );

  it("sem interpretação, devolve só { ok: false }", async () => {
    vi.mocked(interpret).mockResolvedValue(null);
    expect(await interpretCapture("comprar pão")).toEqual({ ok: false });
  });

  it("com um erro inesperado, loga e devolve só { ok: false }", async () => {
    vi.mocked(interpret).mockRejectedValue(new Error("banco fora do ar"));

    expect(await interpretCapture("comprar pão")).toEqual({ ok: false });
    expect(logError).toHaveBeenCalledWith(
      "capture.ai_failed",
      expect.any(Error),
    );
  });
});
