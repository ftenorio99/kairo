// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { computeDueAt, localToInstant } from "./due";

// SPEC-26, CA4: instante de disparo em America/Sao_Paulo. O fuso do processo vai para
// Tóquio, para pegar qualquer conversão que dependa do fuso da máquina.
const originalTz = process.env.TZ;

beforeAll(() => {
  process.env.TZ = "Asia/Tokyo";
});

afterAll(() => {
  process.env.TZ = originalTz;
});

describe("localToInstant", () => {
  it("converte a hora local de São Paulo (UTC−3) em instante", () => {
    expect(localToInstant("2026-11-10", "10:00").toISOString()).toBe(
      "2026-11-10T13:00:00.000Z",
    );
    expect(localToInstant("2026-11-10", "23:30").toISOString()).toBe(
      "2026-11-11T02:30:00.000Z",
    );
  });
});

describe("computeDueAt", () => {
  it("evento às 10:00 com 15 minutos → 09:45 do mesmo dia", () => {
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: "10:00",
        offsetMinutes: 15,
        allDayTime: null,
      })?.toISOString(),
    ).toBe("2026-11-10T12:45:00.000Z");
  });

  it("aceita a hora como o Postgres devolve (HH:MM:SS)", () => {
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: "10:00:00",
        offsetMinutes: 0,
        allDayTime: null,
      })?.toISOString(),
    ).toBe("2026-11-10T13:00:00.000Z");
  });

  it("tarefa em 2026-11-10 18:00 com 1 dia antes → 2026-11-09 18:00", () => {
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: "18:00",
        offsetMinutes: 1440,
        allDayTime: null,
      })?.toISOString(),
    ).toBe("2026-11-09T21:00:00.000Z");
  });

  it("evento de dia inteiro de 10 a 12/11 com Ajustes 20:00 → 09/11 20:00", () => {
    // A data é a de início: o fim não entra no cálculo.
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: null,
        offsetMinutes: null,
        allDayTime: "20:00",
      })?.toISOString(),
    ).toBe("2026-11-09T23:00:00.000Z");
  });

  it("o dia anterior atravessa a virada do mês", () => {
    expect(
      computeDueAt({
        date: "2026-12-01",
        time: null,
        offsetMinutes: null,
        allDayTime: "08:30:00",
      })?.toISOString(),
    ).toBe("2026-11-30T11:30:00.000Z");
  });

  it("item sem hora com os Ajustes vazios não dispara", () => {
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: null,
        offsetMinutes: null,
        allDayTime: null,
      }),
    ).toBeNull();
  });

  it("lembrete incompatível com o horário do item não dispara", () => {
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: null,
        offsetMinutes: 15,
        allDayTime: "20:00",
      }),
    ).toBeNull();
    expect(
      computeDueAt({
        date: "2026-11-10",
        time: "10:00",
        offsetMinutes: null,
        allDayTime: "20:00",
      }),
    ).toBeNull();
  });
});
