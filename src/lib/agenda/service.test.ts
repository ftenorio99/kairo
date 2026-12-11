import { beforeEach, describe, expect, it, vi } from "vitest";

import { listEventsInRange } from "@/lib/events/service";
import {
  countTasksCompletedBetween,
  countTasksCompletedOn,
  listOverdueTasks,
  listTasksInRange,
} from "@/lib/tasks/service";

import { getDayAgenda } from "./service";

// O resultado da contagem fica no service.db.test.ts; aqui só se confere quando ela roda.
vi.mock("@/lib/events/service", () => ({ listEventsInRange: vi.fn() }));
vi.mock("@/lib/tasks/service", () => ({
  countTasksCompletedBetween: vi.fn(),
  countTasksCompletedOn: vi.fn(),
  listOverdueTasks: vi.fn(),
  listTasksInRange: vi.fn(),
}));

const USER_ID = "u1";
const TODAY = "2026-11-10";

describe("getDayAgenda: concluídas hoje (#158)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listEventsInRange).mockResolvedValue([]);
    vi.mocked(listTasksInRange).mockResolvedValue([]);
    vi.mocked(listOverdueTasks).mockResolvedValue([]);
    vi.mocked(countTasksCompletedOn).mockResolvedValue(3);
  });

  it("em hoje, conta as concluídas no dia de hoje", async () => {
    const agenda = await getDayAgenda(USER_ID, {
      date: TODAY,
      today: TODAY,
      nowTime: "12:00",
    });

    expect(countTasksCompletedOn).toHaveBeenCalledExactlyOnceWith(
      USER_ID,
      TODAY,
    );
    expect(agenda.completedToday).toBe(3);
  });

  // CA3
  it.each(["2026-11-09", "2026-11-11"])(
    "em %s, que não é hoje, devolve 0 sem rodar a contagem",
    async (date) => {
      const agenda = await getDayAgenda(USER_ID, {
        date,
        today: TODAY,
        nowTime: "12:00",
      });

      expect(countTasksCompletedOn).not.toHaveBeenCalled();
      expect(agenda.completedToday).toBe(0);
    },
  );
});

describe("getDayAgenda: concluídas nesta semana (#187)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(listEventsInRange).mockResolvedValue([]);
    vi.mocked(listTasksInRange).mockResolvedValue([]);
    vi.mocked(listOverdueTasks).mockResolvedValue([]);
    vi.mocked(countTasksCompletedOn).mockResolvedValue(0);
    vi.mocked(countTasksCompletedBetween).mockResolvedValue(5);
  });

  it("em hoje, conta da segunda até a segunda seguinte", async () => {
    // 2026-11-10 é terça: a semana vai de 2026-11-09 a 2026-11-16 (exclusive).
    const agenda = await getDayAgenda(USER_ID, {
      date: TODAY,
      today: TODAY,
      nowTime: "12:00",
    });

    expect(countTasksCompletedBetween).toHaveBeenCalledExactlyOnceWith(
      USER_ID,
      "2026-11-09",
      "2026-11-16",
    );
    expect(agenda.completedThisWeek).toBe(5);
  });

  // CA6
  it("em outro dia, devolve 0 sem rodar a contagem", async () => {
    const agenda = await getDayAgenda(USER_ID, {
      date: "2026-11-11",
      today: TODAY,
      nowTime: "12:00",
    });

    expect(countTasksCompletedBetween).not.toHaveBeenCalled();
    expect(agenda.completedThisWeek).toBe(0);
  });
});
