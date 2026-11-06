// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import * as service from "@/lib/reminders/service";

import { getReminderSettings, saveReminderSettings } from "./reminders";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/reminders/service", () => ({
  getAllDayReminderTime: vi.fn(),
  setAllDayReminderTime: vi.fn(),
}));

// SPEC-26, CA13: as actions dos Ajustes exigem a sessão e usam o usuário dela.
const someSession = { user: { id: "u1" }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

describe("actions dos lembretes", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("sem sessão, lançam antes de ler ou gravar", async () => {
    vi.mocked(requireSession).mockRejectedValue(new Error("NEXT_REDIRECT"));

    await expect(getReminderSettings()).rejects.toThrow("NEXT_REDIRECT");
    await expect(saveReminderSettings({ allDayTime: "20:00" })).rejects.toThrow(
      "NEXT_REDIRECT",
    );
    expect(service.getAllDayReminderTime).not.toHaveBeenCalled();
    expect(service.setAllDayReminderTime).not.toHaveBeenCalled();
  });

  it("leem e gravam o horário do usuário da sessão", async () => {
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(service.getAllDayReminderTime).mockResolvedValue("20:00");
    vi.mocked(service.setAllDayReminderTime).mockResolvedValue(null);

    expect(await getReminderSettings()).toEqual({
      ok: true,
      data: { allDayTime: "20:00" },
    });
    expect(service.getAllDayReminderTime).toHaveBeenCalledWith("u1");

    expect(await saveReminderSettings({ allDayTime: "" })).toEqual({
      ok: true,
      data: { allDayTime: null },
    });
    expect(service.setAllDayReminderTime).toHaveBeenCalledWith("u1", null);
  });

  it("hora inválida volta como erro do campo, sem gravar", async () => {
    vi.mocked(requireSession).mockResolvedValue(someSession);

    const result = await saveReminderSettings({ allDayTime: "9h" });
    expect(result).toEqual({
      ok: false,
      errors: { allDayTime: ["Use uma hora válida no formato HH:MM."] },
    });
    expect(service.setAllDayReminderTime).not.toHaveBeenCalled();
  });
});
