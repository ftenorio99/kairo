// Dados de teste dos componentes da agenda (só usados nos *.test.tsx).
import { buildDays } from "@/lib/agenda/build";
import { monthGrid } from "@/lib/agenda/dates";
import type { MonthAgenda } from "@/lib/agenda/types";
import type { CalendarEvent } from "@/lib/events/types";
import type { Task } from "@/lib/tasks/types";

const CREATED = new Date("2026-11-01T10:00:00Z");

export function someTask(overrides: Partial<Task> = {}): Task {
  return {
    id: "t1",
    title: "Pagar a conta",
    description: null,
    dueDate: "2026-11-10",
    dueTime: null,
    listId: null,
    priority: "medium",
    repeat: null,
    repeatUntil: null,
    completedAt: null,
    reminders: [],
    checklist: [],
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
}

export function someEvent(
  overrides: Partial<CalendarEvent> = {},
): CalendarEvent {
  const event: CalendarEvent = {
    id: "e1",
    title: "Dentista",
    description: null,
    location: null,
    allDay: false,
    startDate: "2026-11-10",
    startTime: "09:00",
    endDate: "2026-11-10",
    endTime: "10:00",
    repeat: null,
    repeatUntil: null,
    occurrenceDate: "2026-11-10",
    reminders: [],
    createdAt: CREATED,
    updatedAt: CREATED,
    ...overrides,
  };
  // Sem ocorrência pedida, a ocorrência é o próprio início.
  return overrides.occurrenceDate
    ? event
    : { ...event, occurrenceDate: event.startDate };
}

// Agenda do mês de `date`, montada pela mesma regra do serviço (SPEC-52).
export function someMonthAgenda(
  date: string,
  today: string,
  events: CalendarEvent[] = [],
  tasks: Task[] = [],
): MonthAgenda {
  const { month, start, end } = monthGrid(date);
  return {
    today,
    focusDate: date,
    month,
    start,
    days: buildDays(start, end, events, tasks),
  };
}
