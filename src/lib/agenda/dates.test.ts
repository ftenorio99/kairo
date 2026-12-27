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
    ["um domingo", "2026-11-08", "2026-11-08"],
    ["uma segunda", "2026-11-09", "2026-11-08"],
    ["uma quarta", "2026-11-11", "2026-11-08"],
    ["um sábado", "2026-11-14", "2026-11-08"],
    ["um sábado depois da virada do ano", "2027-01-02", "2026-12-27"],
    ["o primeiro domingo do ano", "2027-01-03", "2027-01-03"],
  ])("devolve o domingo para %s", (_, date, sunday) => {
    expect(weekStart(date)).toBe(sunday);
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
    // 01/08/2026 é sábado: 6 semanas, de 26/07 a 05/09.
    ["agosto de 2026", "2026-08-17", "2026-08-01", "2026-07-26", "2026-09-05"],
    // 01/11/2026 é domingo: 5 semanas, sem dias de outubro.
    [
      "novembro de 2026",
      "2026-11-17",
      "2026-11-01",
      "2026-11-01",
      "2026-12-05",
    ],
    // 01/02/2026 é domingo e o mês tem 28 dias: 4 semanas exatas.
    [
      "fevereiro de 2026",
      "2026-02-10",
      "2026-02-01",
      "2026-02-01",
      "2026-02-28",
    ],
    // A grade de dezembro de 2026 entra em janeiro de 2027.
    [
      "dezembro de 2026",
      "2026-12-31",
      "2026-12-01",
      "2026-11-29",
      "2027-01-02",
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
