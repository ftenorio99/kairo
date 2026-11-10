// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import * as events from "@/lib/events/service";
import * as tasks from "@/lib/tasks/service";

import { search } from "./search";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/tasks/service", () => ({ searchTasks: vi.fn() }));
vi.mock("@/lib/events/service", () => ({ searchEvents: vi.fn() }));
vi.mock("@/lib/tasks/format", () => ({ todayInSaoPaulo: () => "2026-11-10" }));

const USER_ID = "u1";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

beforeEach(() => {
  vi.mocked(requireSession).mockReset().mockResolvedValue(someSession);
  vi.mocked(tasks.searchTasks)
    .mockReset()
    .mockResolvedValue({ open: [], completed: [] });
  vi.mocked(events.searchEvents)
    .mockReset()
    .mockResolvedValue({ upcoming: [], past: [] });
});

// SPEC-72, CA5 e CA1.
describe("search", () => {
  it("exige a sessão antes de tudo", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("sem sessão"));

    await expect(search({ q: "reuniao" })).rejects.toThrow("sem sessão");
    expect(tasks.searchTasks).not.toHaveBeenCalled();
    expect(events.searchEvents).not.toHaveBeenCalled();
  });

  it.each(["", "   "])(
    "com %j, devolve null sem chamar as buscas",
    async (q) => {
      expect(await search({ q })).toEqual({ ok: true, data: null });
      expect(tasks.searchTasks).not.toHaveBeenCalled();
      expect(events.searchEvents).not.toHaveBeenCalled();
    },
  );

  it("chama as duas buscas com o texto normalizado e o usuário da sessão", async () => {
    const result = await search({ q: "  Reunião  " });

    expect(tasks.searchTasks).toHaveBeenCalledWith(USER_ID, "reuniao");
    expect(events.searchEvents).toHaveBeenCalledWith(USER_ID, {
      query: "reuniao",
      today: "2026-11-10",
    });
    expect(result).toEqual({
      ok: true,
      data: {
        query: "Reunião",
        tasks: { open: [], completed: [] },
        events: { upcoming: [], past: [] },
      },
    });
  });

  it("recusa um q que não é texto", async () => {
    const result = await search({ q: 1 as unknown as string });

    expect(result.ok).toBe(false);
    expect(tasks.searchTasks).not.toHaveBeenCalled();
  });
});
