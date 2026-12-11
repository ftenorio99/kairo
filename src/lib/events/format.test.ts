// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  addOneHour,
  formatEventDuration,
  formatEventRange,
  formatRepeat,
} from "./format";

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

// SPEC-142: duração do evento no cartão da agenda.
describe("formatEventDuration", () => {
  // Evento que começa em 13/11 às 00:00 e dura `minutes` minutos.
  function lasting(minutes: number) {
    const end = new Date(Date.UTC(2026, 10, 13, 0, minutes));
    return {
      allDay: false,
      startDate: "2026-11-13",
      startTime: "00:00",
      endDate: end.toISOString().slice(0, 10),
      endTime: end.toISOString().slice(11, 16),
    };
  }

  it.each([
    [1, "1 min"],
    [30, "30 min"],
    [59, "59 min"],
    [60, "1h"],
    [61, "1h01"],
    [90, "1h30"],
    [1439, "23h59"],
    [1440, "24h"],
    [1590, "26h30"],
  ])("CA1: %i minutos viram %s", (minutes, label) => {
    expect(formatEventDuration(lasting(minutes))).toBe(label);
  });

  it("CA1: evento do mesmo dia", () => {
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "09:30",
        endDate: "2026-11-13",
        endTime: "10:30",
      }),
    ).toBe("1h");
  });

  it("CA2: evento que passa da meia-noite mostra a duração total", () => {
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "22:00",
        endDate: "2026-11-14",
        endTime: "02:00",
      }),
    ).toBe("4h");
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "09:00",
        endDate: "2026-11-14",
        endTime: "11:30",
      }),
    ).toBe("26h30");
  });

  it("CA2: não muda com o horário de verão nem com a virada do mês", () => {
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-10-31",
        startTime: "23:00",
        endDate: "2026-11-01",
        endTime: "01:00",
      }),
    ).toBe("2h");
  });

  it("CA3: evento de dia inteiro não tem duração", () => {
    expect(
      formatEventDuration({
        allDay: true,
        startDate: "2026-11-13",
        startTime: null,
        endDate: "2026-11-15",
        endTime: null,
      }),
    ).toBeNull();
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "09:00",
        endDate: "2026-11-13",
        endTime: null,
      }),
    ).toBeNull();
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: null,
        endDate: "2026-11-13",
        endTime: "10:00",
      }),
    ).toBeNull();
  });

  it("CA3: fim igual ou anterior ao início devolve null, sem lançar", () => {
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "10:00",
        endDate: "2026-11-13",
        endTime: "10:00",
      }),
    ).toBeNull();
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-14",
        startTime: "09:00",
        endDate: "2026-11-13",
        endTime: "10:00",
      }),
    ).toBeNull();
    expect(
      formatEventDuration({
        allDay: false,
        startDate: "2026-11-13",
        startTime: "hora",
        endDate: "2026-11-13",
        endTime: "10:00",
      }),
    ).toBeNull();
  });
});
