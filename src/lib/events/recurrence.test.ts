import { afterEach, describe, expect, it } from "vitest";

import type { EventException } from "./types";

import {
  expandOccurrences,
  isOccurrence,
  lastOccurrence,
  nextOccurrence,
  nextRepeatDate,
  repeatDatesBetween,
  repeatSpanError,
  REPEAT_SPAN,
  type Recurring,
} from "./recurrence";

// SPEC-49, CA1 e CA2: expansão das séries em datas locais, sem depender do fuso.

function series(overrides: Partial<Recurring> = {}): Recurring {
  return {
    startDate: "2026-11-02",
    endDate: "2026-11-02",
    repeat: "weekly",
    repeatUntil: null,
    ...overrides,
  };
}

function starts(event: Recurring, from: string, to: string) {
  return expandOccurrences(event, from, to).map((item) => item.occurrenceDate);
}

describe("expandOccurrences", () => {
  it("repete todo dia a partir do início", () => {
    expect(
      starts(series({ repeat: "daily" }), "2026-11-01", "2026-11-05"),
    ).toEqual(["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"]);
  });

  it("repete toda semana no dia da semana do início", () => {
    // 02/11/2026 é uma segunda-feira.
    expect(starts(series(), "2026-11-01", "2026-11-30")).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
  });

  it("repete todo mês no mesmo dia e pula os meses sem o dia 31", () => {
    const event = series({
      repeat: "monthly",
      startDate: "2026-01-31",
      endDate: "2026-01-31",
    });
    expect(starts(event, "2026-01-01", "2026-12-31")).toEqual([
      "2026-01-31",
      "2026-03-31",
      "2026-05-31",
      "2026-07-31",
      "2026-08-31",
      "2026-10-31",
      "2026-12-31",
    ]);
  });

  it("repete todo ano, e o 29/02 só nos anos bissextos", () => {
    const event = series({
      repeat: "yearly",
      startDate: "2024-02-29",
      endDate: "2024-02-29",
    });
    expect(starts(event, "2024-01-01", "2032-12-31")).toEqual([
      "2024-02-29",
      "2028-02-29",
      "2032-02-29",
    ]);
  });

  it("inclui a ocorrência que começa no Até e nenhuma depois", () => {
    const event = series({ repeatUntil: "2026-11-16" });
    expect(starts(event, "2026-11-01", "2026-12-31")).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
    ]);
  });

  it("sem fim, continua anos depois do início", () => {
    expect(starts(series(), "2030-01-01", "2030-01-14")).toEqual([
      "2030-01-07",
      "2030-01-14",
    ]);
  });

  it("devolve a ocorrência de vários dias que começou antes do intervalo", () => {
    // Sexta a domingo, toda semana.
    const event = series({ startDate: "2026-11-06", endDate: "2026-11-08" });
    const result = expandOccurrences(event, "2026-11-15", "2026-11-15");
    expect(result).toEqual([
      expect.objectContaining({
        occurrenceDate: "2026-11-13",
        startDate: "2026-11-13",
        endDate: "2026-11-15",
      }),
    ]);
  });

  it("mantém as horas e os outros campos do original", () => {
    const event = {
      ...series({ repeat: "daily" }),
      title: "Remédio",
      startTime: "22:00",
      endTime: "02:00",
      endDate: "2026-11-03",
    };
    const [first, second] = expandOccurrences(
      event,
      "2026-11-04",
      "2026-11-04",
    );
    expect(first).toMatchObject({
      title: "Remédio",
      startDate: "2026-11-03",
      endDate: "2026-11-04",
      startTime: "22:00",
      endTime: "02:00",
    });
    expect(second).toMatchObject({
      startDate: "2026-11-04",
      endDate: "2026-11-05",
    });
  });

  it("devolve o evento sem repetição só se ele ocupar o intervalo", () => {
    const single = series({ repeat: null });
    expect(starts(single, "2026-11-02", "2026-11-02")).toEqual(["2026-11-02"]);
    expect(starts(single, "2026-11-03", "2026-11-09")).toEqual([]);
  });

  it("não devolve nada antes do início da série", () => {
    expect(starts(series(), "2026-10-01", "2026-11-01")).toEqual([]);
  });
});

describe("nextOccurrence e lastOccurrence", () => {
  it("a próxima é a que termina hoje ou depois, contando a em andamento", () => {
    const event = series({ startDate: "2026-11-06", endDate: "2026-11-08" });
    expect(nextOccurrence(event, "2026-11-14")?.occurrenceDate).toBe(
      "2026-11-13",
    );
    expect(nextOccurrence(event, "2026-11-16")?.occurrenceDate).toBe(
      "2026-11-20",
    );
  });

  it("sem próxima depois do Até, e a última é a do Até", () => {
    const event = series({ repeatUntil: "2026-11-20" });
    expect(nextOccurrence(event, "2026-11-17")).toBeNull();
    expect(lastOccurrence(event)?.occurrenceDate).toBe("2026-11-16");
  });

  it("a série sem fim não tem última", () => {
    expect(lastOccurrence(series())).toBeNull();
  });
});

// SPEC-50, CA1 e CA2: exceções da série. A série semanal começa na segunda, 02/11/2026.
function cancelled(occurrenceDate: string): EventException {
  return {
    occurrenceDate,
    cancelled: true,
    title: null,
    description: null,
    location: null,
    allDay: true,
    startDate: null,
    startTime: null,
    endDate: null,
    endTime: null,
    updatedAt: new Date("2026-11-01T10:00:00Z"),
  };
}

function editedAt(
  occurrenceDate: string,
  overrides: Partial<EventException> = {},
): EventException {
  return {
    occurrenceDate,
    cancelled: false,
    title: "Reunião remarcada",
    description: "Nova pauta",
    location: "Sala 2",
    allDay: false,
    startDate: occurrenceDate,
    startTime: "15:00",
    endDate: occurrenceDate,
    endTime: "16:00",
    updatedAt: new Date("2026-11-01T10:00:00Z"),
    ...overrides,
  };
}

describe("expandOccurrences com exceções", () => {
  const meeting = {
    ...series(),
    title: "Reunião",
    description: null as string | null,
    location: null as string | null,
    allDay: false,
    startTime: "10:00" as string | null,
    endTime: "11:00" as string | null,
  };

  it("sem exceções, o resultado é igual ao de antes", () => {
    expect(expandOccurrences(meeting, "2026-11-01", "2026-11-30", [])).toEqual(
      expandOccurrences(meeting, "2026-11-01", "2026-11-30"),
    );
  });

  it("não devolve a data cancelada e mantém as vizinhas", () => {
    expect(
      expandOccurrences(meeting, "2026-11-01", "2026-11-22", [
        cancelled("2026-11-09"),
      ]).map((item) => item.occurrenceDate),
    ).toEqual(["2026-11-02", "2026-11-16"]);
  });

  it("devolve a editada com os próprios dados e o occurrenceDate original", () => {
    const [item] = expandOccurrences(meeting, "2026-11-09", "2026-11-09", [
      editedAt("2026-11-09"),
    ]);
    expect(item).toMatchObject({
      title: "Reunião remarcada",
      description: "Nova pauta",
      location: "Sala 2",
      allDay: false,
      startDate: "2026-11-09",
      startTime: "15:00",
      endDate: "2026-11-09",
      endTime: "16:00",
      occurrenceDate: "2026-11-09",
    });
  });

  it("a editada movida entra no intervalo novo e sai do original", () => {
    const moved = [
      editedAt("2026-11-09", {
        startDate: "2026-11-12",
        endDate: "2026-11-12",
      }),
    ];
    expect(
      expandOccurrences(meeting, "2026-11-12", "2026-11-12", moved).map(
        (item) => [item.occurrenceDate, item.startDate],
      ),
    ).toEqual([["2026-11-09", "2026-11-12"]]);
    expect(
      expandOccurrences(meeting, "2026-11-09", "2026-11-09", moved),
    ).toEqual([]);
  });

  it("ignora a exceção cuja data não é mais da regra", () => {
    expect(
      expandOccurrences(meeting, "2026-11-01", "2026-11-10", [
        editedAt("2026-11-10"),
      ]).map((item) => item.occurrenceDate),
    ).toEqual(["2026-11-02", "2026-11-09"]);
  });

  it("nextOccurrence pula a data cancelada e lastOccurrence também", () => {
    const until = { ...meeting, repeatUntil: "2026-11-16" };
    expect(
      nextOccurrence(meeting, "2026-11-03", [cancelled("2026-11-09")])
        ?.occurrenceDate,
    ).toBe("2026-11-16");
    expect(
      lastOccurrence(until, [cancelled("2026-11-16")])?.occurrenceDate,
    ).toBe("2026-11-09");
  });
});

// SPEC-80: a API de leitura pede as canceladas, com o updatedAt da exceção.
describe("expandOccurrences com includeCancelled", () => {
  const meeting = {
    ...series(),
    title: "Reunião",
    startTime: "10:00" as string | null,
  };

  it("devolve a cancelada com cancelledAt e as ativas com cancelledAt nulo", () => {
    const items = expandOccurrences(
      meeting,
      "2026-11-01",
      "2026-11-22",
      [cancelled("2026-11-09"), editedAt("2026-11-16")],
      { includeCancelled: true },
    );
    expect(
      items.map((item) => [item.occurrenceDate, item.title, item.cancelledAt]),
    ).toEqual([
      ["2026-11-02", "Reunião", null],
      ["2026-11-09", "Reunião", new Date("2026-11-01T10:00:00Z")],
      ["2026-11-16", "Reunião remarcada", null],
    ]);
  });

  it("ignora a cancelada fora do intervalo ou que não é mais da regra", () => {
    const items = expandOccurrences(
      { ...meeting, repeatUntil: "2026-11-10" },
      "2026-11-01",
      "2026-11-30",
      [cancelled("2026-11-16"), cancelled("2026-11-11")],
      { includeCancelled: true },
    );
    expect(items.map((item) => item.occurrenceDate)).toEqual([
      "2026-11-02",
      "2026-11-09",
    ]);
  });

  it("num evento comum, devolve a ocorrência com cancelledAt nulo", () => {
    expect(
      expandOccurrences(
        { ...meeting, repeat: null },
        "2026-11-02",
        "2026-11-02",
        [],
        { includeCancelled: true },
      ),
    ).toMatchObject([{ occurrenceDate: "2026-11-02", cancelledAt: null }]);
  });

  it("sem a opção, o resultado não muda", () => {
    const items = expandOccurrences(meeting, "2026-11-01", "2026-11-22", [
      cancelled("2026-11-09"),
    ]);
    expect(items.map((item) => item.occurrenceDate)).toEqual([
      "2026-11-02",
      "2026-11-16",
    ]);
    expect(items[0]).not.toHaveProperty("cancelledAt");
  });
});

describe("isOccurrence", () => {
  const weekly = series({ repeatUntil: "2026-11-30" });

  it("aceita uma data válida da regra, inclusive editada", () => {
    expect(isOccurrence(weekly, "2026-11-09")).toBe(true);
    expect(isOccurrence(weekly, "2026-11-09", [editedAt("2026-11-09")])).toBe(
      true,
    );
  });

  it("recusa outro dia da semana, depois do Até e a data cancelada", () => {
    expect(isOccurrence(weekly, "2026-11-10")).toBe(false);
    expect(isOccurrence(weekly, "2026-12-07")).toBe(false);
    expect(isOccurrence(weekly, "2026-11-09", [cancelled("2026-11-09")])).toBe(
      false,
    );
  });

  it("num evento sem repetição, só a data de início", () => {
    const single = series({ repeat: null });
    expect(isOccurrence(single, "2026-11-02")).toBe(true);
    expect(isOccurrence(single, "2026-11-09")).toBe(false);
  });
});

// SPEC-51, CA1: próxima data de uma tarefa recorrente concluída em 07/11/2026 (sábado).
describe("nextRepeatDate", () => {
  const today = "2026-11-07";
  const daily = { repeat: "daily" as const, repeatUntil: null };
  const weekly = { repeat: "weekly" as const, repeatUntil: null };

  it("concluída com atraso, pula as datas que passaram e cai em hoje", () => {
    expect(nextRepeatDate(daily, "2026-11-02", today)).toBe("2026-11-07");
  });

  it("concluída no dia do vencimento, vai para a data seguinte da regra", () => {
    expect(nextRepeatDate(daily, "2026-11-07", today)).toBe("2026-11-08");
  });

  it("semanal atrasada vai para o próximo mesmo dia da semana", () => {
    // 26/10/2026 é uma segunda-feira.
    expect(nextRepeatDate(weekly, "2026-10-26", today)).toBe("2026-11-09");
  });

  it("concluída adiantada, vai para a data da regra depois do vencimento", () => {
    expect(nextRepeatDate(weekly, "2026-11-09", today)).toBe("2026-11-16");
  });

  it("mensal no dia 31 pula os meses sem esse dia", () => {
    expect(
      nextRepeatDate(
        { repeat: "monthly", repeatUntil: null },
        "2026-10-31",
        today,
      ),
    ).toBe("2026-12-31");
  });

  it("anual em 29/02 só volta em ano bissexto", () => {
    expect(
      nextRepeatDate(
        { repeat: "yearly", repeatUntil: null },
        "2024-02-29",
        today,
      ),
    ).toBe("2028-02-29");
  });

  it("sem próxima data quando ela passaria do Até", () => {
    expect(
      nextRepeatDate(
        { repeat: "weekly", repeatUntil: "2026-11-15" },
        "2026-11-09",
        today,
      ),
    ).toBeNull();
    // O Até é inclusivo: a data dele ainda vale.
    expect(
      nextRepeatDate(
        { repeat: "weekly", repeatUntil: "2026-11-16" },
        "2026-11-09",
        today,
      ),
    ).toBe("2026-11-16");
  });
});

// SPEC-80, CA10: datas futuras das tarefas recorrentes, pela conta do nextRepeatDate.
describe("repeatDatesBetween", () => {
  const today = "2026-11-07";
  const weekly = { repeat: "weekly" as const, repeatUntil: null };

  it("semanal com vencimento hoje traz as semanas seguintes, sem o vencimento", () => {
    expect(
      repeatDatesBetween(weekly, today, today, today, "2026-11-28"),
    ).toEqual(["2026-11-14", "2026-11-21", "2026-11-28"]);
  });

  it("atrasada pula as datas antes de hoje e mantém o dia da regra", () => {
    // 26/10/2026 é uma segunda-feira.
    const dates = repeatDatesBetween(
      weekly,
      "2026-10-26",
      today,
      "2026-10-01",
      "2026-11-30",
    );
    expect(dates).toEqual([
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
    expect(dates[0]).toBe(nextRepeatDate(weekly, "2026-10-26", today));
  });

  it("respeita o Até, inclusivo", () => {
    expect(
      repeatDatesBetween(
        { repeat: "daily", repeatUntil: "2026-11-09" },
        today,
        today,
        today,
        "2026-11-30",
      ),
    ).toEqual(["2026-11-08", "2026-11-09"]);
  });

  it("mensal no dia 31 pula os meses sem esse dia", () => {
    const monthly = { repeat: "monthly" as const, repeatUntil: null };
    const dates = repeatDatesBetween(
      monthly,
      "2026-10-31",
      today,
      today,
      "2027-03-31",
    );
    expect(dates).toEqual(["2026-12-31", "2027-01-31", "2027-03-31"]);
    expect(dates[0]).toBe(nextRepeatDate(monthly, "2026-10-31", today));
  });

  it("vazio quando o intervalo acaba antes da próxima data", () => {
    expect(repeatDatesBetween(weekly, today, today, today, today)).toEqual([]);
    expect(
      repeatDatesBetween(weekly, today, today, "2026-10-01", "2026-10-31"),
    ).toEqual([]);
  });
});

describe("repeatSpanError", () => {
  const base = {
    repeat: "daily" as const,
    allDay: true,
    startDate: "2026-11-02",
    startTime: null,
    endDate: "2026-11-02",
    endTime: null,
  };

  it("aceita evento sem repetição e evento curto", () => {
    expect(
      repeatSpanError({ ...base, repeat: null, endDate: "2026-12-02" }),
    ).toBeNull();
    expect(repeatSpanError(base)).toBeNull();
  });

  it("recusa dia inteiro de 2 dias que repete todo dia", () => {
    expect(repeatSpanError({ ...base, endDate: "2026-11-03" })).toBe(
      REPEAT_SPAN,
    );
  });

  it("recusa evento com hora de 7 dias que repete toda semana", () => {
    expect(
      repeatSpanError({
        ...base,
        repeat: "weekly",
        allDay: false,
        startTime: "22:00",
        endDate: "2026-11-09",
        endTime: "23:00",
      }),
    ).toBe(REPEAT_SPAN);
  });

  it("aceita das 22:00 às 02:00 que repete todo dia", () => {
    expect(
      repeatSpanError({
        ...base,
        allDay: false,
        startTime: "22:00",
        endDate: "2026-11-03",
        endTime: "02:00",
      }),
    ).toBeNull();
  });
});

// CA2: o resultado não muda com o fuso do processo.
describe.each([
  "UTC",
  "America/Sao_Paulo",
  "Pacific/Kiritimati",
  "Pacific/Pago_Pago",
])("com TZ=%s", (zone) => {
  const original = process.env.TZ;
  afterEach(() => {
    process.env.TZ = original;
  });

  it("devolve as mesmas datas", () => {
    process.env.TZ = zone;
    expect(starts(series(), "2026-11-01", "2026-11-30")).toEqual([
      "2026-11-02",
      "2026-11-09",
      "2026-11-16",
      "2026-11-23",
      "2026-11-30",
    ]);
    const monthly = series({
      repeat: "monthly",
      startDate: "2026-01-31",
      endDate: "2026-01-31",
    });
    expect(starts(monthly, "2026-02-01", "2026-03-31")).toEqual(["2026-03-31"]);
    // SPEC-50: as exceções também não mudam de dia com o fuso.
    expect(
      starts(series(), "2026-11-01", "2026-11-30").filter(
        (date) => date !== "2026-11-16",
      ),
    ).toEqual(
      expandOccurrences(series(), "2026-11-01", "2026-11-30", [
        cancelled("2026-11-16"),
      ]).map((item) => item.occurrenceDate),
    );
    // SPEC-51, CA1: a próxima data da tarefa também não muda com o fuso.
    expect(
      nextRepeatDate(
        { repeat: "weekly", repeatUntil: null },
        "2026-10-26",
        "2026-11-07",
      ),
    ).toBe("2026-11-09");
  });
});
