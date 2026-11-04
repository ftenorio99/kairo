import { formatDue } from "@/lib/tasks/format";

import { addDays } from "./dates";

// "Hoje · ter., 10 de nov." ou só "ter., 10 de nov." (com o ano quando difere do de hoje).
export function formatDayTitle(date: string, today: string): string {
  const day = formatDue(date, null, today)!;
  return date === today ? `Hoje · ${day}` : day;
}

const dayMonth = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const dayMonthYear = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

function formatDayMonth(date: string, today: string) {
  const format =
    date.slice(0, 4) === today.slice(0, 4) ? dayMonth : dayMonthYear;
  return format.format(new Date(`${date}T00:00:00Z`));
}

// "10 a 16 de nov.", "27 de out. a 2 de nov." ou "28 de dez. de 2026 a 3 de jan. de 2027".
export function formatWeekTitle(start: string, today: string): string {
  const end = addDays(start, 6);
  if (start.slice(0, 7) === end.slice(0, 7)) {
    return `${Number(start.slice(8))} a ${formatDayMonth(end, today)}`;
  }
  return `${formatDayMonth(start, today)} a ${formatDayMonth(end, today)}`;
}
