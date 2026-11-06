// @vitest-environment node
import { describe, expect, it } from "vitest";

import { addOneHour, formatEventRange, formatRepeat } from "./format";

const TODAY = "2026-11-10";

describe("formatEventRange", () => {
  it("evento com hora no mesmo dia", () => {
    expect(
      formatEventRange(
        {
          allDay: false,
          startDate: "2026-11-13",
          startTime: "09:30",
          endDate: "2026-11-13",
          endTime: "10:30",
        },
        TODAY,
      ),
    ).toBe("sex., 13 de nov., 09:30–10:30");
  });

  it("evento com hora de vários dias", () => {
    expect(
      formatEventRange(
        {
          allDay: false,
          startDate: "2026-11-13",
          startTime: "22:00",
          endDate: "2026-11-14",
          endTime: "02:00",
        },
        TODAY,
      ),
    ).toBe("sex., 13 de nov., 22:00 – sáb., 14 de nov., 02:00");
  });

  it("dia inteiro de um dia", () => {
    expect(
      formatEventRange(
        {
          allDay: true,
          startDate: "2026-11-13",
          startTime: null,
          endDate: "2026-11-13",
          endTime: null,
        },
        TODAY,
      ),
    ).toBe("sex., 13 de nov. · dia inteiro");
  });

  it("dia inteiro de vários dias", () => {
    expect(
      formatEventRange(
        {
          allDay: true,
          startDate: "2026-11-13",
          startTime: null,
          endDate: "2026-11-15",
          endTime: null,
        },
        TODAY,
      ),
    ).toBe("sex., 13 de nov. – dom., 15 de nov. · dia inteiro");
  });

  it("mostra o ano em cada data que não é do ano de hoje", () => {
    expect(
      formatEventRange(
        {
          allDay: true,
          startDate: "2026-12-31",
          startTime: null,
          endDate: "2027-01-02",
          endTime: null,
        },
        TODAY,
      ),
    ).toBe("qui., 31 de dez. – sáb., 2 de jan. de 2027 · dia inteiro");
  });

  it("não troca 1º de janeiro por 31 de dezembro", () => {
    expect(
      formatEventRange(
        {
          allDay: true,
          startDate: "2026-01-01",
          startTime: null,
          endDate: "2026-01-01",
          endTime: null,
        },
        TODAY,
      ),
    ).toBe("qui., 1 de jan. · dia inteiro");
  });
});

describe("addOneHour", () => {
  it("soma uma hora no mesmo dia", () => {
    expect(addOneHour("2026-11-13", "09:15")).toEqual({
      date: "2026-11-13",
      time: "10:15",
    });
  });

  it("avança a data quando passa da meia-noite", () => {
    expect(addOneHour("2026-11-13", "23:30")).toEqual({
      date: "2026-11-14",
      time: "00:30",
    });
  });

  it("avança o mês e o ano", () => {
    expect(addOneHour("2026-12-31", "23:00")).toEqual({
      date: "2027-01-01",
      time: "00:00",
    });
  });
});

// SPEC-49: resumo da regra na lista de /eventos.
describe("formatRepeat", () => {
  it("resume cada repetição, com e sem fim", () => {
    expect(formatRepeat({ repeat: null, repeatUntil: null })).toBeNull();
    expect(formatRepeat({ repeat: "daily", repeatUntil: null })).toBe(
      "Repete todo dia",
    );
    expect(formatRepeat({ repeat: "weekly", repeatUntil: "2026-12-20" })).toBe(
      "Repete toda semana, até 20/12/2026",
    );
    expect(formatRepeat({ repeat: "monthly", repeatUntil: null })).toBe(
      "Repete todo mês",
    );
    expect(formatRepeat({ repeat: "yearly", repeatUntil: "2030-01-05" })).toBe(
      "Repete todo ano, até 05/01/2030",
    );
  });
});
