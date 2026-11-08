// @vitest-environment node
import { describe, expect, it } from "vitest";

import type { CalendarEvent } from "@/lib/events/types";
import type { Task } from "@/lib/tasks/types";

import { buildDays, eventTimeLabel } from "./build";
import type { AgendaItem } from "./types";

const DAY = "2026-11-10";
let clock = 0;

// A criação avança a cada item, para os empates terem uma ordem definida.
function created() {
  clock += 1;
  return new Date(Date.UTC(2026, 10, 1, 0, 0, clock));
}

function event(
  title: string,
  start: [string, string | null],
  end: [string, string | null],
): CalendarEvent {
  const date = created();
  return {
    id: title,
    title,
    description: null,
    location: null,
    allDay: start[1] === null,
    startDate: start[0],
    startTime: start[1],
    endDate: end[0],
    endTime: end[1],
    repeat: null,
    repeatUntil: null,
    occurrenceDate: start[0],
    reminders: [],
    createdAt: date,
    updatedAt: date,
  };
}

function task(
  title: string,
  dueDate: string,
  dueTime: string | null = null,
  completed = false,
): Task {
  const date = created();
  return {
    id: title,
    title,
    description: null,
    dueDate,
    dueTime,
    listId: null,
    repeat: null,
    repeatUntil: null,
    completedAt: completed ? date : null,
    reminders: [],
    createdAt: date,
    updatedAt: date,
  };
}

function titleOf(item: AgendaItem) {
  return item.kind === "event" ? item.event.title : item.task.title;
}

function labels(items: AgendaItem[]) {
  return items.map((item) => [titleOf(item), item.timeLabel]);
}

describe("buildDays", () => {
  it("ordena: eventos sem hora, tarefas sem hora, depois por horário", () => {
    const [day] = buildDays(
      DAY,
      DAY,
      [
        event("Reunião 14h", [DAY, "14:00"], [DAY, "15:00"]),
        event("Feriado", [DAY, null], [DAY, null]),
      ],
      [
        task("Tarefa 9h", DAY, "09:00"),
        task("Tarefa sem hora", DAY),
        task("Tarefa 14h", DAY, "14:00"),
      ],
    );

    expect(labels(day.items)).toEqual([
      ["Feriado", "Dia inteiro"],
      ["Tarefa sem hora", null],
      ["Tarefa 9h", "09:00"],
      ["Reunião 14h", "14:00–15:00"],
      ["Tarefa 14h", "14:00"],
    ]);
  });

  it("no mesmo grupo e horário, desempata pela criação", () => {
    const [day] = buildDays(
      DAY,
      DAY,
      [],
      [task("Primeira", DAY), task("Segunda", DAY)],
    );
    expect(day.items.map(titleOf)).toEqual(["Primeira", "Segunda"]);
  });

  it("repete um evento com hora de 3 dias, com o rótulo e a ordem de cada dia", () => {
    const trip = event(
      "Congresso",
      ["2026-11-10", "22:00"],
      ["2026-11-12", "02:00"],
    );
    const days = buildDays(
      "2026-11-10",
      "2026-11-12",
      [trip],
      [
        task("Antes da meia-noite", "2026-11-10", "21:00"),
        task("Sem hora no meio", "2026-11-11"),
        task("Cedo no último", "2026-11-12", "00:30"),
      ],
    );

    expect(labels(days[0].items)).toEqual([
      ["Antes da meia-noite", "21:00"],
      ["Congresso", "a partir das 22:00"],
    ]);
    expect(labels(days[1].items)).toEqual([
      ["Congresso", "o dia todo"],
      ["Sem hora no meio", null],
    ]);
    expect(labels(days[2].items)).toEqual([
      ["Congresso", "até as 02:00"],
      ["Cedo no último", "00:30"],
    ]);
    // A key do evento muda a cada dia, para a lista do React não repetir chaves.
    const keys = days.flatMap((day) =>
      day.items.filter((item) => item.kind === "event").map((item) => item.key),
    );
    expect(new Set(keys).size).toBe(3);
  });

  it("põe um evento de dia inteiro de vários dias em cada dia", () => {
    const days = buildDays(
      "2026-11-09",
      "2026-11-12",
      [event("Viagem", ["2026-11-10", null], ["2026-11-11", null])],
      [],
    );
    expect(days.map((day) => day.items.map(titleOf))).toEqual([
      [],
      ["Viagem"],
      ["Viagem"],
      [],
    ]);
  });

  it("conta o progresso só com as tarefas do dia", () => {
    const [day] = buildDays(
      DAY,
      DAY,
      [event("Reunião", [DAY, "09:00"], [DAY, "10:00"])],
      [
        task("Feita", DAY, null, true),
        task("Aberta", DAY),
        task("Outra feita", DAY, "18:00", true),
        task("De amanhã", "2026-11-11"),
      ],
    );
    expect(day.progress).toEqual({ completed: 2, total: 3 });
  });

  it("devolve um dia vazio com progresso zerado", () => {
    expect(buildDays(DAY, DAY, [], [])).toEqual([
      { date: DAY, items: [], progress: { completed: 0, total: 0 } },
    ]);
  });

  it("devolve os 7 dias de uma semana", () => {
    const days = buildDays("2026-11-09", "2026-11-15", [], []);
    expect(days.map((day) => day.date)).toHaveLength(7);
  });
});

describe("eventTimeLabel", () => {
  it("usa 'Dia inteiro' e o intervalo do mesmo dia", () => {
    expect(eventTimeLabel(event("A", [DAY, null], [DAY, null]), DAY)).toBe(
      "Dia inteiro",
    );
    expect(
      eventTimeLabel(event("B", [DAY, "09:00"], [DAY, "10:30"]), DAY),
    ).toBe("09:00–10:30");
  });
});

// SPEC-49: duas ocorrências da mesma série no mesmo dia têm keys diferentes.
describe("buildDays com ocorrências", () => {
  it("dá uma key por ocorrência num dia que duas dividem", () => {
    const original = event(
      "Plantão",
      ["2026-11-09", "22:00"],
      ["2026-11-10", "02:00"],
    );
    const occurrences = [
      { ...original, repeat: "daily" as const },
      {
        ...original,
        repeat: "daily" as const,
        startDate: DAY,
        endDate: "2026-11-11",
        occurrenceDate: DAY,
      },
    ];

    const [day] = buildDays(DAY, DAY, occurrences, []);

    expect(day.items.map((item) => item.timeLabel)).toEqual([
      "até as 02:00",
      "a partir das 22:00",
    ]);
    expect(new Set(day.items.map((item) => item.key)).size).toBe(2);
  });
});
