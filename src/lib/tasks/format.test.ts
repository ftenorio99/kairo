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

// SPEC-92, CA7 a CA9, e SPEC-149, CA1 a CA4.
describe("dueStatus", () => {
  const status = (
    dueDate: string | null,
    dueTime: string | null,
    completed = false,
    nowTime = "14:00",
    today = TODAY,
  ) => dueStatus(dueDate, dueTime, today, nowTime, completed);

  it("SPEC-149 CA1: é vencida com a data antes de hoje, com ou sem hora", () => {
    expect(status("2026-10-29", null)).toBe("overdue");
    expect(status("2026-10-29", "23:59")).toBe("overdue");
  });

  it("SPEC-149 CA2: hoje, só vence depois do minuto marcado", () => {
    expect(status(TODAY, "13:59")).toBe("overdue");
    expect(status(TODAY, "14:00")).toBe("today");
    expect(status(TODAY, "14:01")).toBe("today");
  });

  it("SPEC-149 CA3: hoje sem hora só vence no dia seguinte", () => {
    expect(status(TODAY, null, false, "23:59")).toBe("today");
    expect(status(TODAY, null, false, "00:00", "2026-10-31")).toBe("overdue");
  });

  it("é futura com o vencimento depois de hoje", () => {
    expect(status("2026-10-31", "00:00")).toBe("upcoming");
  });

  it("não tem situação sem data", () => {
    expect(status(null, null)).toBeNull();
  });

  it("SPEC-149 CA4: não é urgente quando a tarefa está concluída", () => {
    expect(status("2026-10-01", null, true)).toBe("upcoming");
    expect(status(TODAY, "07:00", true)).toBe("upcoming");
  });
});

describe("timeInSaoPaulo", () => {
  it("SPEC-149 CA5: usa o fuso de São Paulo, no mesmo dia do todayInSaoPaulo", () => {
    const now = new Date("2026-12-11T02:30:00Z");
    expect(todayInSaoPaulo(now)).toBe("2026-12-10");
    expect(timeInSaoPaulo(now)).toBe("23:30");
  });

  it("SPEC-149 CA5: meia-noite é 00:00", () => {
    expect(timeInSaoPaulo(new Date("2026-12-11T03:00:00Z"))).toBe("00:00");
  });
});
