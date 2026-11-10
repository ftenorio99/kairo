import { describe, expect, it } from "vitest";

import { createEventInput } from "@/lib/events/schema";
import { createTaskInput } from "@/lib/tasks/schema";

import {
  describeInterpretation,
  parseInterpretation,
  toEventInput,
  toTaskInput,
  type Interpretation,
} from "./interpretation";

const reply = (value: Record<string, unknown>) =>
  JSON.stringify({
    kind: "task",
    title: "Pão",
    date: null,
    time: null,
    ...value,
  });

// SPEC-74, CA2.
describe("parseInterpretation", () => {
  it.each([
    [{ kind: "task" }, { kind: "task", title: "Pão", date: null, time: null }],
    [
      { kind: "task", date: "2026-11-13" },
      { kind: "task", title: "Pão", date: "2026-11-13", time: null },
    ],
    [
      { kind: "task", date: "2026-11-13", time: "09:30" },
      { kind: "task", title: "Pão", date: "2026-11-13", time: "09:30" },
    ],
    [
      { kind: "event", date: "2026-11-11" },
      { kind: "event", title: "Pão", date: "2026-11-11", time: null },
    ],
    [
      {
        kind: "event",
        title: "  Dentista ",
        date: "2026-11-11",
        time: "15:00",
      },
      { kind: "event", title: "Dentista", date: "2026-11-11", time: "15:00" },
    ],
    [
      { kind: "task", date: "2026-11-08" },
      { kind: "task", title: "Pão", date: "2026-11-08", time: null },
    ],
  ])("aceita %j", (value, expected) => {
    expect(parseInterpretation(reply(value))).toEqual({
      ok: true,
      data: expected,
    });
  });

  it.each([
    ["evento sem data", { kind: "event", date: null }],
    ["hora sem data", { kind: "task", time: "10:00" }],
    ["data inválida", { date: "2026-02-30" }],
    ["data em outro formato", { date: "13/11/2026" }],
    ["hora 24:00", { date: "2026-11-11", time: "24:00" }],
    ["hora 9h", { date: "2026-11-11", time: "9h" }],
    ["título vazio", { title: "   " }],
    ["título com 201 caracteres", { title: "a".repeat(201) }],
    ["tipo desconhecido", { kind: "note" }],
    ["campo a mais", { list: "Casa" }],
  ])("rejeita %s", (_name, value) => {
    expect(parseInterpretation(reply(value)).ok).toBe(false);
  });

  it("aceita um título com 200 caracteres", () => {
    expect(parseInterpretation(reply({ title: "a".repeat(200) })).ok).toBe(
      true,
    );
  });

  it.each([null, "", "não é json", "[]", "null"])(
    "rejeita o conteúdo %j",
    (content) => {
      expect(parseInterpretation(content).ok).toBe(false);
    },
  );

  it("o motivo cita só os campos, sem os valores", () => {
    const result = parseInterpretation(
      reply({ title: "", date: "segredo-2026" }),
    );
    expect(result).toEqual({ ok: false, reason: expect.any(String) });
    if (!result.ok) {
      expect(result.reason).toContain("date");
      expect(result.reason).not.toContain("segredo");
    }
  });
});

// SPEC-74, CA3.
describe("toEventInput e toTaskInput", () => {
  const event = (time: string | null): Interpretation & { kind: "event" } => ({
    kind: "event",
    title: "Dentista",
    date: "2026-11-10",
    time,
  });

  it("evento com hora dura 1 hora", () => {
    expect(toEventInput(event("15:00"))).toEqual({
      title: "Dentista",
      allDay: false,
      startDate: "2026-11-10",
      startTime: "15:00",
      endDate: "2026-11-10",
      endTime: "16:00",
    });
  });

  it("evento às 23:30 termina às 00:30 do dia seguinte", () => {
    expect(toEventInput(event("23:30"))).toMatchObject({
      startDate: "2026-11-10",
      startTime: "23:30",
      endDate: "2026-11-11",
      endTime: "00:30",
    });
  });

  it("evento sem hora é de dia inteiro, com início e fim na data", () => {
    expect(toEventInput(event(null))).toEqual({
      title: "Dentista",
      allDay: true,
      startDate: "2026-11-10",
      startTime: null,
      endDate: "2026-11-10",
      endTime: null,
    });
  });

  it.each(["15:00", "23:30", "23:59", "00:00", null])(
    "o evento com %j passa em createEventInput",
    (time) => {
      expect(
        createEventInput.safeParse(toEventInput(event(time))).success,
      ).toBe(true);
    },
  );

  it.each([
    [{ date: null, time: null }, { title: "Pão" }],
    [
      { date: "2026-11-13", time: null },
      { title: "Pão", dueDate: "2026-11-13" },
    ],
    [
      { date: "2026-11-13", time: "09:30" },
      { title: "Pão", dueDate: "2026-11-13", dueTime: "09:30" },
    ],
  ])("a tarefa %j grava só título, data e hora", (fields, expected) => {
    const input = toTaskInput({ kind: "task", title: "Pão", ...fields });
    expect(input).toEqual(expected);
    expect(createTaskInput.safeParse(input).success).toBe(true);
  });
});

describe("describeInterpretation", () => {
  const today = "2026-11-10";

  it("descreve a tarefa sem data e com data", () => {
    expect(
      describeInterpretation(
        { kind: "task", title: "Pão", date: null, time: null },
        today,
      ),
    ).toEqual({ kind: "Tarefa", title: "Pão", when: "sem data" });
    expect(
      describeInterpretation(
        { kind: "task", title: "Pão", date: "2026-11-13", time: "09:30" },
        today,
      ).when,
    ).toBe("sex., 13 de nov., 09:30");
  });

  it("descreve o evento com hora, sem hora e passando da meia-noite", () => {
    expect(
      describeInterpretation(
        { kind: "event", title: "Dentista", date: "2026-11-11", time: "15:00" },
        today,
      ),
    ).toEqual({
      kind: "Evento",
      title: "Dentista",
      when: "qua., 11 de nov., 15:00–16:00",
    });
    expect(
      describeInterpretation(
        { kind: "event", title: "Festa", date: "2026-11-11", time: null },
        today,
      ).when,
    ).toBe("qua., 11 de nov. · dia inteiro");
    expect(
      describeInterpretation(
        { kind: "event", title: "Festa", date: "2026-11-11", time: "23:30" },
        today,
      ).when,
    ).toBe("qua., 11 de nov., 23:30 – qui., 12 de nov., 00:30");
  });
});
