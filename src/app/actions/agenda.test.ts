// @vitest-environment node
import { refresh } from "next/cache";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as service from "@/lib/agenda/service";
import type { DayAgenda, WeekAgenda } from "@/lib/agenda/types";
import { requireSession } from "@/lib/auth/session";
import { nowInSaoPaulo, todayInSaoPaulo } from "@/lib/tasks/format";

import { getDayAgenda, getWeekAgenda } from "./agenda";

vi.mock("next/cache", () => ({ refresh: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/tasks/format", () => ({
  nowInSaoPaulo: vi.fn(),
  todayInSaoPaulo: vi.fn(),
}));
vi.mock("@/lib/agenda/service", () => ({
  getDayAgenda: vi.fn(),
  getWeekAgenda: vi.fn(),
}));

const USER_ID = "u1";
const TODAY = "2026-11-10";
const NOW_TIME = "09:45";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const dayAgenda: DayAgenda = {
  today: TODAY,
  nowTime: NOW_TIME,
  day: { date: TODAY, items: [], progress: { completed: 0, total: 0 } },
  overdue: [],
  completedToday: 0,
  completedThisWeek: 0,
};

const weekAgenda: WeekAgenda = {
  today: TODAY,
  focusDate: TODAY,
  start: "2026-11-09",
  days: [],
};

const calls = [
  ["getDayAgenda", () => getDayAgenda({ date: "2026-11-12" })],
  ["getWeekAgenda", () => getWeekAgenda({ date: "2026-11-12" })],
] as const;

describe("actions da agenda", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(todayInSaoPaulo).mockReturnValue(TODAY);
    vi.mocked(nowInSaoPaulo).mockReturnValue({ date: TODAY, time: NOW_TIME });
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

  // #150, CA5: o dia tira a data e a hora de um único instante.
  it("getDayAgenda passa o usuário da sessão, a data, o hoje e a hora de agora, sem chamar refresh", async () => {
    const result = await getDayAgenda({ date: "2026-11-12" });

    expect(result.ok).toBe(true);
    expect(service.getDayAgenda).toHaveBeenCalledWith(USER_ID, {
      date: "2026-11-12",
      today: TODAY,
      nowTime: NOW_TIME,
    });
    expect(nowInSaoPaulo).toHaveBeenCalledOnce();
    expect(todayInSaoPaulo).not.toHaveBeenCalled();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("getWeekAgenda passa o usuário da sessão, a data e o hoje, sem chamar refresh", async () => {
    const result = await getWeekAgenda({ date: "2026-11-12" });

    expect(result.ok).toBe(true);
    expect(service.getWeekAgenda).toHaveBeenCalledWith(USER_ID, {
      date: "2026-11-12",
      today: TODAY,
    });
    expect(todayInSaoPaulo).toHaveBeenCalledOnce();
    expect(refresh).not.toHaveBeenCalled();
  });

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
      nowTime: NOW_TIME,
    });
    expect(service.getWeekAgenda).toHaveBeenCalledWith(USER_ID, {
      date: TODAY,
      today: TODAY,
    });
  });
});
