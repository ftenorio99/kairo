import { describe, expect, it } from "vitest";

import { createEventInput, updateEventInput } from "@/lib/events/schema";
import { fieldErrors } from "@/lib/tasks/schema";
import {
  createTaskInput,
  REMINDERS_NEED_DUE,
  updateTaskInput,
} from "@/lib/tasks/schema";

import {
  DUPLICATE_REMINDER,
  INVALID_REMINDER,
  INVALID_TIME,
  REMINDER_NEEDS_DATE,
  reminderSettingsInput,
  remindersInput,
  TIMED_NEEDS_OFFSET,
  TOO_MANY_REMINDERS,
  UNTIMED_NEEDS_DAY_BEFORE,
} from "./schema";

// SPEC-26, CA3, e SPEC-27, CA1: validação dos lembretes junto do horário do item.

const timedEvent = {
  title: "Dentista",
  allDay: false,
  startDate: "2026-11-10",
  startTime: "10:00",
  endDate: "2026-11-10",
  endTime: "11:00",
};

const allDayEvent = {
  title: "Feriado",
  allDay: true,
  startDate: "2026-11-10",
  startTime: null,
  endDate: "2026-11-10",
  endTime: null,
};

function remindersError(result: {
  success: boolean;
  error?: Parameters<typeof fieldErrors>[0];
}) {
  expect(result.success).toBe(false);
  return fieldErrors(result.error!).reminders?.[0];
}

describe("remindersInput", () => {
  it("aceita as antecedências da lista e o dia anterior", () => {
    expect(remindersInput.safeParse([15]).success).toBe(true);
    expect(remindersInput.safeParse(["day-before"]).success).toBe(true);
    expect(remindersInput.safeParse([]).success).toBe(true);
  });

  it("recusa antecedência fora da lista e outros valores", () => {
    for (const value of [[7], [-5], [1.5], ["amanhã"], [null]]) {
      const result = remindersInput.safeParse(value);
      expect(result.success).toBe(false);
      expect(result.error!.issues[0].message).toBe(INVALID_REMINDER);
    }
  });

  it("aceita de 0 a 5 antecedências distintas (SPEC-27)", () => {
    expect(remindersInput.safeParse([15, 1440]).success).toBe(true);
    expect(remindersInput.safeParse([0, 5, 15, 30, 60]).success).toBe(true);
  });

  it("recusa 6 ou mais lembretes por item", () => {
    const result = remindersInput.safeParse([0, 5, 15, 30, 60, 120]);
    expect(result.success).toBe(false);
    expect(result.error!.issues[0].message).toBe(TOO_MANY_REMINDERS);
    expect(TOO_MANY_REMINDERS).toBe("Escolha no máximo 5 lembretes.");
  });

  it("recusa antecedência repetida", () => {
    const result = remindersInput.safeParse([15, 60, 15]);
    expect(result.success).toBe(false);
    expect(result.error!.issues[0].message).toBe(DUPLICATE_REMINDER);
  });
});

describe("lembretes do evento", () => {
  it("aceita antecedência no evento com hora e dia anterior no de dia inteiro", () => {
    expect(
      createEventInput.safeParse({ ...timedEvent, reminders: [15] }).success,
    ).toBe(true);
    expect(
      createEventInput.safeParse({ ...allDayEvent, reminders: ["day-before"] })
        .success,
    ).toBe(true);
  });

  it("recusa dia anterior no evento com hora", () => {
    const result = createEventInput.safeParse({
      ...timedEvent,
      reminders: ["day-before"],
    });
    expect(remindersError(result)).toBe(TIMED_NEEDS_OFFSET);
  });

  it("recusa antecedência no evento de dia inteiro, também na edição", () => {
    const result = updateEventInput.safeParse({
      id: "e1",
      ...allDayEvent,
      reminders: [15],
    });
    expect(remindersError(result)).toBe(UNTIMED_NEEDS_DAY_BEFORE);
  });

  it("aceita vários lembretes no evento com hora", () => {
    expect(
      createEventInput.safeParse({ ...timedEvent, reminders: [1440, 15] })
        .success,
    ).toBe(true);
  });

  it("recusa 6 lembretes com o erro no campo reminders", () => {
    const result = createEventInput.safeParse({
      ...timedEvent,
      reminders: [0, 5, 15, 30, 60, 120],
    });
    expect(remindersError(result)).toBe(TOO_MANY_REMINDERS);
  });

  it("recusa mais de 1 lembrete no evento de dia inteiro", () => {
    const result = createEventInput.safeParse({
      ...allDayEvent,
      reminders: ["day-before", "day-before"],
    });
    expect(remindersError(result)).toBe(DUPLICATE_REMINDER);
  });
});

describe("lembretes da tarefa", () => {
  it("aceita antecedência com data e hora e dia anterior só com data", () => {
    expect(
      createTaskInput.safeParse({
        title: "Pagar",
        dueDate: "2026-11-10",
        dueTime: "18:00",
        reminders: [1440],
      }).success,
    ).toBe(true);
    expect(
      createTaskInput.safeParse({
        title: "Pagar",
        dueDate: "2026-11-10",
        reminders: ["day-before"],
      }).success,
    ).toBe(true);
  });

  it("recusa lembrete em tarefa sem data", () => {
    const result = createTaskInput.safeParse({
      title: "Pagar",
      reminders: [15],
    });
    expect(remindersError(result)).toBe(REMINDER_NEEDS_DATE);
  });

  it("recusa antecedência em tarefa só com data e dia anterior com hora", () => {
    expect(
      remindersError(
        createTaskInput.safeParse({
          title: "Pagar",
          dueDate: "2026-11-10",
          reminders: [15],
        }),
      ),
    ).toBe(UNTIMED_NEEDS_DAY_BEFORE);
    expect(
      remindersError(
        updateTaskInput.safeParse({
          id: "t1",
          dueDate: "2026-11-10",
          dueTime: "18:00",
          reminders: ["day-before"],
        }),
      ),
    ).toBe(TIMED_NEEDS_OFFSET);
  });

  it("na edição parcial, exige a data e a hora junto com os lembretes", () => {
    expect(
      remindersError(updateTaskInput.safeParse({ id: "t1", reminders: [15] })),
    ).toBe(REMINDERS_NEED_DUE);
    expect(
      remindersError(
        updateTaskInput.safeParse({
          id: "t1",
          dueDate: "2026-11-10",
          reminders: [15],
        }),
      ),
    ).toBe(REMINDERS_NEED_DUE);
    // Sem lembretes não é preciso mandar o vencimento.
    expect(
      updateTaskInput.safeParse({ id: "t1", title: "Outro" }).success,
    ).toBe(true);
  });
});

describe("reminderSettingsInput", () => {
  it("aceita HH:MM e transforma vazio em null", () => {
    expect(reminderSettingsInput.parse({ allDayTime: "20:00" })).toEqual({
      allDayTime: "20:00",
    });
    expect(reminderSettingsInput.parse({ allDayTime: "" })).toEqual({
      allDayTime: null,
    });
    expect(reminderSettingsInput.parse({ allDayTime: null })).toEqual({
      allDayTime: null,
    });
  });

  it("recusa hora inválida", () => {
    const result = reminderSettingsInput.safeParse({ allDayTime: "25:00" });
    expect(result.success).toBe(false);
    expect(fieldErrors(result.error!).allDayTime?.[0]).toBe(INVALID_TIME);
  });
});
