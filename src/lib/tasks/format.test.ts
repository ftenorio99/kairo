import { describe, expect, it } from "vitest";

import {
  dueStatus,
  formatCompletedAt,
  formatCreatedAt,
  formatDue,
  nowInSaoPaulo,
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

describe("formatCreatedAt (#160)", () => {
  const today = "2026-12-11";
  const format = (iso: string) => formatCreatedAt(new Date(iso), today);

  it("CA1: no ano corrente, mostra dia, mês e hora com dois dígitos, sem ano", () => {
    expect(format("2026-12-11T13:20:00Z")).toBe("criada em 11/12 às 10:20");
  });

  it("CA2: em outro ano, mostra o ano com quatro dígitos", () => {
    expect(format("2025-03-05T12:05:00Z")).toBe(
      "criada em 05/03/2025 às 09:05",
    );
  });

  it("CA3: a data, a hora e o ano são os de America/Sao_Paulo, não os de UTC", () => {
    expect(format("2026-12-11T02:30:00Z")).toBe("criada em 10/12 às 23:30");
    expect(format("2026-01-01T02:59:00Z")).toBe(
      "criada em 31/12/2025 às 23:59",
    );
    expect(format("2026-01-01T03:00:00Z")).toBe("criada em 01/01 às 00:00");
  });
});

describe("formatCompletedAt (#172)", () => {
  const today = "2026-12-11";
  const format = (iso: string) => formatCompletedAt(new Date(iso), today);

  it("CA1: em um dia anterior do ano atual, mostra dia e mês com dois dígitos", () => {
    expect(format("2026-03-05T12:00:00Z")).toBe("concluída em 05/03");
  });

  it("CA2: no dia de hoje, mostra 'concluída hoje', sem a data", () => {
    expect(format("2026-12-11T13:20:00Z")).toBe("concluída hoje");
  });

  it("CA3: o dia da conclusão é o de America/Sao_Paulo, não o de UTC", () => {
    expect(format("2026-12-11T02:59:00Z")).toBe("concluída em 10/12");
    expect(format("2026-12-11T03:00:00Z")).toBe("concluída hoje");
  });

  it("CA4: em outro ano, mostra o ano com quatro dígitos", () => {
    expect(format("2025-03-05T12:00:00Z")).toBe("concluída em 05/03/2025");
  });
});
