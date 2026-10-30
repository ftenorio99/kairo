import { describe, expect, it } from "vitest";

import { formatDue, todayInSaoPaulo } from "./format";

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
