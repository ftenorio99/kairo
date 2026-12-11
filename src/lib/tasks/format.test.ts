import { describe, expect, it } from "vitest";

import {
  dueStatus,
  formatDue,
  timeInSaoPaulo,
  todayInSaoPaulo,
} from "./format";

const TODAY = "2026-10-30";

describe("formatDue", () => {
  it("mostra só o dia quando não há hora", () => {
    expect(formatDue("2026-11-13", null, TODAY)).toBe("sex., 13 de nov.");
  });

  it("acrescenta a hora quando há hora", () => {
    expect(formatDue("2026-11-13", "09:30", TODAY)).toBe(
      "sex., 13 de nov., 09:30",
    );
  });

  it("mostra o ano quando ele difere do ano corrente", () => {
    expect(formatDue("2027-11-12", null, TODAY)).toBe(
      "sex., 12 de nov. de 2027",
    );
  });

  it("devolve null sem data", () => {
    expect(formatDue(null, null, TODAY)).toBeNull();
  });

  it("não desloca o dia por causa do fuso", () => {
    expect(formatDue("2026-01-01", null, TODAY)).toBe("qui., 1 de jan.");
  });
});

describe("todayInSaoPaulo", () => {
  it("usa o dia de São Paulo, não o de UTC", () => {
    // 02:00 em UTC ainda é 23:00 do dia anterior em São Paulo.
    expect(todayInSaoPaulo(new Date("2026-11-01T02:00:00Z"))).toBe(
      "2026-10-31",
    );
  });
});

describe("timeInSaoPaulo", () => {
  it("usa a hora de São Paulo, não a de UTC", () => {
    expect(timeInSaoPaulo(new Date("2026-11-01T02:05:00Z"))).toBe("23:05");
  });

  it("mostra a meia-noite como 00:00", () => {
    expect(timeInSaoPaulo(new Date("2026-11-01T03:00:00Z"))).toBe("00:00");
  });
});

// SPEC-92, CA7 a CA9, e #151.
describe("dueStatus", () => {
  const NOW = "12:00";
  const status = (
    dueDate: string | null,
    dueTime: string | null = null,
    completed = false,
  ) => dueStatus(dueDate, dueTime, TODAY, NOW, completed);

  it("está vencida com a data antes de hoje, com ou sem hora", () => {
    expect(status("2026-10-29")).toBe("overdue");
    expect(status("2026-10-29", "23:59")).toBe("overdue");
  });

  it("está vencida quando é de hoje e a hora já passou", () => {
    expect(status(TODAY, "11:59")).toBe("overdue");
  });

  it("é de hoje enquanto a hora não passou", () => {
    expect(status(TODAY, "12:00")).toBe("today");
    expect(status(TODAY, "12:01")).toBe("today");
  });

  it("é de hoje, não vencida, quando não tem hora", () => {
    expect(dueStatus(TODAY, null, TODAY, "23:59", false)).toBe("today");
  });

  it("é futura com o vencimento depois de hoje", () => {
    expect(status("2026-10-31", "00:00")).toBe("upcoming");
  });

  it("não tem situação sem data", () => {
    expect(status(null)).toBeNull();
  });

  it("nunca está vencida quando concluída", () => {
    expect(status("2026-10-01", null, true)).toBe("upcoming");
    expect(status(TODAY, "08:00", true)).toBe("upcoming");
  });
});
