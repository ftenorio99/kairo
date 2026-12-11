import { describe, expect, it } from "vitest";

import { dueStatus, formatDue, nowInSaoPaulo, todayInSaoPaulo } from "./format";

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

describe("nowInSaoPaulo", () => {
  it("CA5: tira a data e a hora do mesmo instante, no fuso de São Paulo", () => {
    // 02:30 em UTC do dia 11 ainda é 23:30 do dia 10 em São Paulo.
    expect(nowInSaoPaulo(new Date("2026-12-11T02:30:00Z"))).toEqual({
      date: "2026-12-10",
      time: "23:30",
    });
  });

  it("CA5: usa 24 h, com zeros à esquerda", () => {
    expect(nowInSaoPaulo(new Date("2026-12-10T03:05:00Z"))).toEqual({
      date: "2026-12-10",
      time: "00:05",
    });
    expect(nowInSaoPaulo(new Date("2026-12-10T16:45:59Z"))).toEqual({
      date: "2026-12-10",
      time: "13:45",
    });
  });
});

// #150: a data e, no dia de hoje, a hora decidem; a concluída nunca é urgente.
describe("dueStatus", () => {
  const NOW = { date: TODAY, time: "09:30" };

  it("CA1: é vencida com o vencimento antes de hoje, com ou sem hora", () => {
    expect(dueStatus("2026-10-29", null, NOW, false)).toBe("overdue");
    expect(dueStatus("2026-10-29", "23:59", NOW, false)).toBe("overdue");
  });

  it("CA2: é vencida hoje com a hora anterior ao minuto de agora", () => {
    expect(
      dueStatus(TODAY, "09:30", { date: TODAY, time: "09:31" }, false),
    ).toBe("overdue");
    expect(
      dueStatus(TODAY, "09:30", { date: TODAY, time: "09:30" }, false),
    ).toBe("today");
    expect(
      dueStatus(TODAY, "09:30", { date: TODAY, time: "09:29" }, false),
    ).toBe("today");
  });

  it("CA3: é de hoje sem hora, mesmo no fim do dia, e vence no dia seguinte", () => {
    expect(dueStatus(TODAY, null, { date: TODAY, time: "23:59" }, false)).toBe(
      "today",
    );
    expect(
      dueStatus(TODAY, null, { date: "2026-10-31", time: "00:00" }, false),
    ).toBe("overdue");
  });

  it("CA3: à 00:00 de São Paulo a data de agora vira o dia seguinte", () => {
    // 03:00 em UTC do dia 31 é 00:00 do dia 31 em São Paulo.
    const now = nowInSaoPaulo(new Date("2026-10-31T03:00:00Z"));
    expect(dueStatus(TODAY, null, now, false)).toBe("overdue");
  });

  it("é futura com o vencimento depois de hoje", () => {
    expect(dueStatus("2026-10-31", null, NOW, false)).toBe("upcoming");
    expect(dueStatus("2026-10-31", "08:00", NOW, false)).toBe("upcoming");
  });

  it("CA4: não tem situação sem data", () => {
    expect(dueStatus(null, null, NOW, false)).toBeNull();
    expect(dueStatus(null, "08:00", NOW, false)).toBeNull();
  });

  it("CA4: nunca é vencida quando a tarefa está concluída", () => {
    expect(dueStatus("2026-10-01", null, NOW, true)).toBe("upcoming");
    expect(dueStatus("2026-10-01", "08:00", NOW, true)).toBe("upcoming");
    expect(dueStatus(TODAY, "08:00", NOW, true)).toBe("upcoming");
    expect(dueStatus(TODAY, null, NOW, true)).toBe("upcoming");
  });
});
