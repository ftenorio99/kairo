// @vitest-environment node
import { describe, expect, it } from "vitest";

import { REPEAT_SPAN } from "./recurrence";
import {
  ALL_DAY_WITH_TIME,
  END_BEFORE_START,
  REPEAT_UNTIL_BEFORE_START,
  REPEAT_UNTIL_WITHOUT_REPEAT,
  createEventInput,
  deleteOccurrenceInput,
  fieldErrors,
  listEventsInput,
  updateEventInput,
  updateOccurrenceFollowingInput,
  updateOccurrenceThisInput,
} from "./schema";

const timed = {
  title: "Dentista",
  allDay: false,
  startDate: "2026-11-10",
  startTime: "09:00",
  endDate: "2026-11-10",
  endTime: "10:00",
};

const allDay = {
  title: "Viagem",
  allDay: true,
  startDate: "2026-11-13",
  startTime: null,
  endDate: "2026-11-15",
  endTime: null,
};

function errorsOf(input: unknown) {
  const result = createEventInput.safeParse(input);
  if (result.success) throw new Error("esperava erro de validação");
  return fieldErrors(result.error);
}

describe("createEventInput", () => {
  it("aceita um evento com hora e tira os espaços das pontas do título", () => {
    const result = createEventInput.safeParse({
      ...timed,
      title: "  Dentista  ",
      location: "Rua A, 10",
      description: "Levar exames",
    });

    expect(result.success).toBe(true);
    expect(result.data).toEqual({
      ...timed,
      location: "Rua A, 10",
      description: "Levar exames",
      repeat: null,
      repeatUntil: null,
    });
  });

  it("aceita um evento de dia inteiro de vários dias", () => {
    expect(createEventInput.safeParse(allDay).success).toBe(true);
  });

  it("aceita um evento de dia inteiro de um dia só, sem mandar as horas", () => {
    const result = createEventInput.safeParse({
      title: "Feriado",
      allDay: true,
      startDate: "2026-11-15",
      endDate: "2026-11-15",
    });
    expect(result.success).toBe(true);
    expect(result.data?.startTime).toBeNull();
    expect(result.data?.endTime).toBeNull();
  });

  it("aceita um evento das 22:00 às 02:00 do dia seguinte", () => {
    const result = createEventInput.safeParse({
      ...timed,
      startTime: "22:00",
      endDate: "2026-11-11",
      endTime: "02:00",
    });
    expect(result.success).toBe(true);
  });

  it("transforma a descrição e o local vazios em null", () => {
    const result = createEventInput.safeParse({
      ...timed,
      description: "",
      location: "",
    });
    expect(result.data?.description).toBeNull();
    expect(result.data?.location).toBeNull();
  });

  it("aceita título com 200, descrição com 5.000 e local com 500 caracteres", () => {
    const result = createEventInput.safeParse({
      ...timed,
      title: "a".repeat(200),
      description: "b".repeat(5000),
      location: "c".repeat(500),
    });
    expect(result.success).toBe(true);
  });

  it.each([
    ["vazio", ""],
    ["só com espaços", "   "],
    ["com 201 caracteres", "a".repeat(201)],
  ])("recusa título %s", (_, title) => {
    expect(Object.keys(errorsOf({ ...timed, title }))).toEqual(["title"]);
  });

  it("recusa descrição com 5.001 e local com 501 caracteres", () => {
    const errors = errorsOf({
      ...timed,
      description: "b".repeat(5001),
      location: "c".repeat(501),
    });
    expect(errors.description).toEqual([
      "A descrição tem no máximo 5000 caracteres.",
    ]);
    expect(errors.location).toEqual(["O local tem no máximo 500 caracteres."]);
  });

  it.each([
    ["startDate", "2026-13-01"],
    ["endDate", "10/11/2026"],
    ["startTime", "25:00"],
    ["endTime", "9:30"],
  ])("recusa %s em formato errado (%s)", (field, value) => {
    expect(Object.keys(errorsOf({ ...timed, [field]: value }))).toEqual([
      field,
    ]);
  });

  it("exige as duas horas num evento com hora", () => {
    expect(errorsOf({ ...timed, startTime: null }).startTime).toEqual([
      "Informe a hora de início.",
    ]);
    expect(errorsOf({ ...timed, endTime: null }).endTime).toEqual([
      "Informe a hora de fim.",
    ]);
  });

  it("recusa hora num evento de dia inteiro", () => {
    const errors = errorsOf({
      ...allDay,
      startTime: "09:00",
      endTime: "10:00",
    });
    expect(errors.startTime).toEqual([ALL_DAY_WITH_TIME]);
    expect(errors.endTime).toEqual([ALL_DAY_WITH_TIME]);
  });

  it("recusa fim igual ao início ou antes dele no mesmo dia, em endTime", () => {
    expect(errorsOf({ ...timed, endTime: "09:00" }).endTime).toEqual([
      END_BEFORE_START,
    ]);
    expect(errorsOf({ ...timed, endTime: "08:00" }).endTime).toEqual([
      END_BEFORE_START,
    ]);
  });

  it("recusa fim num dia anterior, em endDate", () => {
    const errors = errorsOf({
      ...timed,
      endDate: "2026-11-09",
      endTime: "11:00",
    });
    expect(errors).toEqual({ endDate: [END_BEFORE_START] });
  });

  it("recusa dia inteiro com o fim antes do início", () => {
    expect(errorsOf({ ...allDay, endDate: "2026-11-12" })).toEqual({
      endDate: [END_BEFORE_START],
    });
  });
});

// SPEC-49, CA3: regras da repetição.
describe("createEventInput com repetição", () => {
  it("aceita repetição com e sem Até, e o Até no próprio início", () => {
    for (const repeatUntil of [null, "2026-12-31", "2026-11-10"]) {
      const result = createEventInput.safeParse({
        ...timed,
        repeat: "weekly",
        repeatUntil,
      });
      expect(result.success).toBe(true);
      expect(result.data).toMatchObject({ repeat: "weekly", repeatUntil });
    }
  });

  it("recusa repetição desconhecida", () => {
    expect(errorsOf({ ...timed, repeat: "hourly" }).repeat).toBeDefined();
  });

  it("recusa Até antes do início", () => {
    expect(
      errorsOf({ ...timed, repeat: "daily", repeatUntil: "2026-11-09" })
        .repeatUntil,
    ).toEqual([REPEAT_UNTIL_BEFORE_START]);
  });

  it("recusa Até sem repetição", () => {
    expect(
      errorsOf({ ...timed, repeat: null, repeatUntil: "2026-12-31" })
        .repeatUntil,
    ).toEqual([REPEAT_UNTIL_WITHOUT_REPEAT]);
  });

  it("recusa evento que dura mais que o intervalo", () => {
    expect(
      errorsOf({ ...allDay, endDate: "2026-11-14", repeat: "daily" }).repeat,
    ).toEqual([REPEAT_SPAN]);
    expect(
      errorsOf({
        ...timed,
        startTime: "22:00",
        endDate: "2026-11-17",
        endTime: "23:00",
        repeat: "weekly",
      }).repeat,
    ).toEqual([REPEAT_SPAN]);
  });

  it("aceita das 22:00 às 02:00 que repete todo dia", () => {
    expect(
      createEventInput.safeParse({
        ...timed,
        startTime: "22:00",
        endDate: "2026-11-11",
        endTime: "02:00",
        repeat: "daily",
      }).success,
    ).toBe(true);
  });

  it("com uma hora malformada, não dá também o erro de duração", () => {
    const errors = errorsOf({
      ...allDay,
      allDay: false,
      startTime: "25:00",
      endTime: "10:00",
      repeat: "daily",
    });
    expect(errors.startTime).toBeDefined();
    expect(errors.repeat).toBeUndefined();
  });
});

describe("updateEventInput", () => {
  it("exige o id e aplica as mesmas regras de horário", () => {
    expect(updateEventInput.safeParse({ ...timed, id: "e1" }).success).toBe(
      true,
    );
    expect(updateEventInput.safeParse(timed).success).toBe(false);

    const result = updateEventInput.safeParse({
      ...timed,
      id: "e1",
      endTime: "08:00",
    });
    expect(result.success).toBe(false);
  });
});

// SPEC-50, CA9: entradas das ações de ocorrência.
describe("ocorrências", () => {
  const key = { id: "e1", occurrenceDate: "2026-11-10" };
  // Evento diário de dia inteiro que, só nesta ocorrência, dura 2 dias.
  const twoDays = {
    ...allDay,
    startDate: "2026-11-10",
    endDate: "2026-11-11",
  };

  it("só este aceita uma ocorrência mais longa que o intervalo da série", () => {
    const result = updateOccurrenceThisInput.safeParse({
      ...key,
      scope: "this",
      ...twoDays,
    });
    expect(result.success).toBe(true);
  });

  it("só este descarta repetição e lembretes", () => {
    const result = updateOccurrenceThisInput.safeParse({
      ...key,
      scope: "this",
      ...timed,
      repeat: "daily",
      reminders: [15],
    });
    expect(result.success).toBe(true);
    expect(result.data).not.toHaveProperty("repeat");
    expect(result.data).not.toHaveProperty("reminders");
  });

  it("só este aplica as regras de horário", () => {
    const result = updateOccurrenceThisInput.safeParse({
      ...key,
      scope: "this",
      ...timed,
      endTime: "08:00",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).endTime).toEqual([END_BEFORE_START]);
  });

  it("este e os próximos aplica a regra de duração contra o intervalo", () => {
    const result = updateOccurrenceFollowingInput.safeParse({
      ...key,
      scope: "following",
      ...twoDays,
      repeat: "daily",
    });
    expect(result.success).toBe(false);
    if (!result.success)
      expect(fieldErrors(result.error).repeat).toEqual([REPEAT_SPAN]);
  });

  it("recusa data de ocorrência inválida e alcance desconhecido", () => {
    const badDate = deleteOccurrenceInput.safeParse({
      id: "e1",
      occurrenceDate: "10/11/2026",
      scope: "this",
    });
    expect(badDate.success).toBe(false);
    if (!badDate.success)
      expect(fieldErrors(badDate.error).occurrenceDate).toEqual([
        "Ocorrência não encontrada.",
      ]);
    expect(
      deleteOccurrenceInput.safeParse({ ...key, scope: "all" }).success,
    ).toBe(false);
  });
});

describe("listEventsInput", () => {
  it("usa os próximos por padrão e recusa período desconhecido", () => {
    expect(listEventsInput.parse(undefined)).toEqual({ period: "upcoming" });
    expect(listEventsInput.parse({ period: "past" })).toEqual({
      period: "past",
    });
    expect(listEventsInput.safeParse({ period: "todos" }).success).toBe(false);
  });
});
