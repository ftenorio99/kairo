import type { CalendarEvent } from "@/lib/events/types";
import type { Task } from "@/lib/tasks/types";

import { daysBetween } from "./dates";
import type { AgendaDay, AgendaItem } from "./types";

// Ordem dentro do dia (SPEC-17): eventos sem hora, tarefas sem hora e depois os itens com
// hora, por horário. No mesmo horário, eventos antes de tarefas; o resto, pela criação.
const UNTIMED_EVENT = 0;
const UNTIMED_TASK = 1;
const TIMED = 2;

type Sortable = {
  item: AgendaItem;
  group: number;
  time: string;
  kindOrder: number;
  createdAt: number;
};

// Rótulo de horário de um evento num dia que ele ocupa.
export function eventTimeLabel(event: CalendarEvent, day: string): string {
  if (event.allDay || !event.startTime || !event.endTime) return "Dia inteiro";
  if (event.startDate === event.endDate)
    return `${event.startTime}–${event.endTime}`;
  if (day === event.startDate) return `a partir das ${event.startTime}`;
  if (day === event.endDate) return `até as ${event.endTime}`;
  return "o dia todo";
}

function eventEntry(event: CalendarEvent, day: string): Sortable {
  const item: AgendaItem = {
    kind: "event",
    // Com a ocorrência na key: duas ocorrências da mesma série podem dividir um dia (SPEC-49).
    key: `event:${event.id}:${event.occurrenceDate}:${day}`,
    event,
    timeLabel: eventTimeLabel(event, day),
  };
  const createdAt = event.createdAt.getTime();

  // Dia inteiro, ou um dia do meio de um evento com hora de vários dias.
  const untimed =
    event.allDay ||
    !event.startTime ||
    (day !== event.startDate && day !== event.endDate);
  if (untimed)
    return { item, group: UNTIMED_EVENT, time: "", kindOrder: 0, createdAt };

  // No último dia de um evento que começou antes, o horário do dia conta como 00:00.
  const time = day === event.startDate ? event.startTime! : "00:00";
  return { item, group: TIMED, time, kindOrder: 0, createdAt };
}

function taskEntry(task: Task, day: string): Sortable {
  const item: AgendaItem = {
    kind: "task",
    key: `task:${task.id}:${day}`,
    task,
    timeLabel: task.dueTime,
  };
  const createdAt = task.createdAt.getTime();
  return task.dueTime
    ? { item, group: TIMED, time: task.dueTime, kindOrder: 1, createdAt }
    : { item, group: UNTIMED_TASK, time: "", kindOrder: 1, createdAt };
}

function compare(a: Sortable, b: Sortable) {
  return (
    a.group - b.group ||
    a.time.localeCompare(b.time) ||
    a.kindOrder - b.kindOrder ||
    a.createdAt - b.createdAt
  );
}

// Um AgendaDay por data de `from` a `to`, com cada evento em todos os dias que ocupa
// (ADR 0006) e cada tarefa no dia do seu vencimento.
export function buildDays(
  from: string,
  to: string,
  events: CalendarEvent[],
  tasks: Task[],
): AgendaDay[] {
  return daysBetween(from, to).map((date) => {
    const entries = [
      ...events
        .filter((event) => event.startDate <= date && event.endDate >= date)
        .map((event) => eventEntry(event, date)),
      ...tasks
        .filter((task) => task.dueDate === date)
        .map((task) => taskEntry(task, date)),
    ].sort(compare);

    const dayTasks = tasks.filter((task) => task.dueDate === date);
    return {
      date,
      items: entries.map((entry) => entry.item),
      progress: {
        completed: dayTasks.filter((task) => task.completedAt !== null).length,
        total: dayTasks.length,
      },
    };
  });
}
