// @vitest-environment node
import { describe, expect, it } from "vitest";

import {
  ALL_DAY_WITH_TIME,
  END_BEFORE_START,
  createEventInput,
  fieldErrors,
  listEventsInput,
  updateEventInput,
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

describe("listEventsInput", () => {
  it("usa os próximos por padrão e recusa período desconhecido", () => {
    expect(listEventsInput.parse(undefined)).toEqual({ period: "upcoming" });
    expect(listEventsInput.parse({ period: "past" })).toEqual({
      period: "past",
    });
    expect(listEventsInput.safeParse({ period: "todos" }).success).toBe(false);
  });
});
