// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as service from "@/lib/agenda/service";
import type { DayAgenda, WeekAgenda } from "@/lib/agenda/types";
import { requireSession } from "@/lib/auth/session";
import { timeInSaoPaulo, todayInSaoPaulo } from "@/lib/tasks/format";

import { getDayAgenda, getWeekAgenda } from "./agenda";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/tasks/format", () => ({
  timeInSaoPaulo: vi.fn(),
  todayInSaoPaulo: vi.fn(),
}));
vi.mock("@/lib/agenda/service", () => ({
  getDayAgenda: vi.fn(),
  getWeekAgenda: vi.fn(),
}));

const USER_ID = "u1";
const TODAY = "2026-11-10";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const dayAgenda: DayAgenda = {
  today: TODAY,
  nowTime: "12:00",
  day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
  overdue: [],
};

const weekAgenda: WeekAgenda = { today: TODAY, start: "2026-11-09", days: [] };

const calls = [
  ["getDayAgenda", () => getDayAgenda({ date: "2026-11-12" })],
  ["getWeekAgenda", () => getWeekAgenda({ date: "2026-11-12" })],
] as const;

describe("actions da agenda", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(todayInSaoPaulo).mockReturnValue(TODAY);
    vi.mocked(timeInSaoPaulo).mockReturnValue("12:00");
    vi.mocked(service.getDayAgenda).mockResolvedValue(dayAgenda);
    vi.mocked(service.getWeekAgenda).mockResolvedValue(weekAgenda);
  });

  it.each(calls)(
    "%s sem sessão lança e não chama o serviço",
    async (name, call) => {
      vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

      await expect(call()).rejects.toThrow("Não autenticado");
      expect(service[name]).not.toHaveBeenCalled();
    },
  );

  it.each(calls)(
    "%s passa o usuário da sessão, a data e o hoje, sem chamar refresh",
    async (name, call) => {
      const result = await call();

      expect(result.ok).toBe(true);
      expect(service[name]).toHaveBeenCalledWith(USER_ID, {
        date: "2026-11-12",
        today: TODAY,
        // Só a visão do dia destaca as vencidas (SPEC-149).
        ...(name === "getDayAgenda" && { nowTime: "12:00" }),
      });
      expect(todayInSaoPaulo).toHaveBeenCalledOnce();
      expect(refresh).not.toHaveBeenCalled();
    },
  );

  it("devolve os dados do serviço, com o hoje usado", async () => {
    expect(await getDayAgenda()).toEqual({ ok: true, data: dayAgenda });
    expect(await getWeekAgenda()).toEqual({ ok: true, data: weekAgenda });
  });

  it.each([
    ["ausente", undefined],
    ["inválida", "2026-02-30"],
  ])("uma data %s vira hoje", async (_, date) => {
    await getDayAgenda({ date });
    await getWeekAgenda({ date });

    expect(service.getDayAgenda).toHaveBeenCalledWith(USER_ID, {
      date: TODAY,
      today: TODAY,
      nowTime: "12:00",
    });
    expect(service.getWeekAgenda).toHaveBeenCalledWith(USER_ID, {
      date: TODAY,
      today: TODAY,
    });
  });
});
