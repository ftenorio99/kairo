// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  formatDayCellLabel,
  formatDayTitle,
  formatMonthTitle,
  formatWeekTitle,
} from "./format";

const TODAY = "2026-11-10";

describe("formatDayTitle", () => {
  it("marca hoje", () => {
    expect(formatDayTitle(TODAY, TODAY)).toBe("Hoje · ter., 10 de nov.");
  });

  it("mostra só a data em outro dia, com o ano quando difere", () => {
    expect(formatDayTitle("2026-11-13", TODAY)).toBe("sex., 13 de nov.");
    expect(formatDayTitle("2027-01-01", TODAY)).toBe("sex., 1 de jan. de 2027");
  });
});

describe("formatWeekTitle", () => {
  it("semana dentro de um mês", () => {
    expect(formatWeekTitle("2026-11-09", TODAY)).toBe("9 a 15 de nov.");
  });

  it("semana que atravessa o mês", () => {
    expect(formatWeekTitle("2026-10-26", TODAY)).toBe("26 de out. a 1 de nov.");
  });

  it("semana que atravessa o ano mostra o ano do outro ano", () => {
    expect(formatWeekTitle("2026-12-28", TODAY)).toBe(
      "28 de dez. a 3 de jan. de 2027",
    );
  });

  it("semana de outro ano mostra o ano", () => {
    expect(formatWeekTitle("2027-03-08", TODAY)).toBe("8 a 14 de mar. de 2027");
  });
});

// SPEC-52, CA2.
describe("formatMonthTitle", () => {
  it("devolve o mês por extenso e o ano", () => {
    expect(formatMonthTitle("2026-11-01")).toBe("novembro de 2026");
    expect(formatMonthTitle("2027-03-01")).toBe("março de 2027");
  });
});

describe("formatDayCellLabel", () => {
  it("traz a data e a quantidade de itens", () => {
    expect(formatDayCellLabel("2026-11-13", 0, TODAY)).toBe("sex., 13 de nov.");
    expect(formatDayCellLabel("2026-11-13", 1, TODAY)).toBe(
      "sex., 13 de nov., 1 item",
    );
    expect(formatDayCellLabel("2026-11-13", 3, TODAY)).toBe(
      "sex., 13 de nov., 3 itens",
    );
  });
});
