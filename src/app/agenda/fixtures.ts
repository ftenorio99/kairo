// Dados de teste dos componentes da agenda (só usados nos *.test.tsx).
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
    completedAt: null,
    reminders: [],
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
