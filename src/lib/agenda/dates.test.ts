// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  daysBetween,
  monthGrid,
  monthStart,
  parseDay,
  weekStart,
} from "./dates";

const TODAY = "2026-11-10";

describe("weekStart", () => {
  it.each([
    ["uma segunda", "2026-11-09", "2026-11-09"],
    ["uma quarta", "2026-11-11", "2026-11-09"],
    ["um domingo", "2026-11-15", "2026-11-09"],
    ["um domingo que fecha o ano", "2027-01-03", "2026-12-28"],
  ])("devolve a segunda-feira para %s", (_, date, monday) => {
    expect(weekStart(date)).toBe(monday);
  });
});

describe("addDays", () => {
  it("atravessa o fim do ano e o fim de fevereiro", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("daysBetween", () => {
  it("lista os 7 dias de uma semana, inclusive as pontas", () => {
    expect(daysBetween("2026-11-09", "2026-11-15")).toEqual([
      "2026-11-09",
      "2026-11-10",
      "2026-11-11",
      "2026-11-12",
      "2026-11-13",
      "2026-11-14",
      "2026-11-15",
    ]);
  });

  it("devolve um dia só quando as pontas são iguais", () => {
    expect(daysBetween(TODAY, TODAY)).toEqual([TODAY]);
  });
});

describe("parseDay", () => {
  it("aceita uma data válida", () => {
    expect(parseDay("2026-02-28", TODAY)).toBe("2026-02-28");
  });

  it.each([
    ["ausente", undefined],
    ["uma data que não existe", "2026-02-30"],
    ["um mês 13", "2026-13-01"],
    ["texto", "amanhã"],
    ["outro formato", "10/11/2026"],
    ["uma lista", ["2026-11-11", "2026-11-12"]],
  ])("vale como hoje para %s", (_, value) => {
    expect(parseDay(value, TODAY)).toBe(TODAY);
  });
});

// SPEC-52, CA1.
describe("monthGrid", () => {
  it.each([
    // 01/11/2026 é domingo: 6 semanas, de 26/10 a 06/12.
    [
      "novembro de 2026",
      "2026-11-17",
      "2026-11-01",
      "2026-10-26",
      "2026-12-06",
    ],
    // 01/02/2027 é segunda e o mês tem 28 dias: 4 semanas exatas.
    [
      "fevereiro de 2027",
      "2027-02-10",
      "2027-02-01",
      "2027-02-01",
      "2027-02-28",
    ],
    // A grade de dezembro de 2026 entra em janeiro de 2027.
    [
      "dezembro de 2026",
      "2026-12-31",
      "2026-12-01",
      "2026-11-30",
      "2027-01-03",
    ],
  ])("monta %s", (_name, date, month, start, end) => {
    expect(monthGrid(date)).toEqual({ month, start, end });
    expect(daysBetween(start, end).length % 7).toBe(0);
  });
});

describe("monthStart e addMonths", () => {
  it("vai para o dia 1 e não pula fevereiro a partir de 31/01", () => {
    expect(monthStart("2026-01-31")).toBe("2026-01-01");
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(addMonths("2026-12-15", 1)).toBe("2027-01-01");
  });
});
