import { formatDue } from "@/lib/tasks/format";

import type { CalendarEvent, Repeat } from "./types";

type Schedule = Pick<
  CalendarEvent,
  "allDay" | "startDate" | "startTime" | "endDate" | "endTime"
>;

// Período do evento, com as datas no mesmo formato do vencimento das tarefas (ano só
// quando difere do de `today`). Ex.: "sex., 13 de nov., 09:30–10:30",
// "sex., 13 de nov., 22:00 – sáb., 14 de nov., 02:00",
// "sex., 13 de nov. – dom., 15 de nov. · dia inteiro".
export function formatEventRange(event: Schedule, today: string): string {
  const day = (date: string) => formatDue(date, null, today)!;
  const sameDay = event.startDate === event.endDate;

  if (event.allDay || !event.startTime || !event.endTime) {
    const days = sameDay
      ? day(event.startDate)
      : `${day(event.startDate)} – ${day(event.endDate)}`;
    return `${days} · dia inteiro`;
  }

  if (sameDay) {
    return `${day(event.startDate)}, ${event.startTime}–${event.endTime}`;
  }
  return `${formatDue(event.startDate, event.startTime, today)} – ${formatDue(event.endDate, event.endTime, today)}`;
}

// Instante de uma data e hora locais em minutos, lido como UTC: a diferença entre dois deles
// não passa por fuso nem horário de verão (ADR 0006). Inválido, NaN.
function localMinutes(date: string, time: string) {
  return Date.parse(`${date}T${time}:00Z`) / 60_000;
}

// Duração de um evento com hora no cartão da agenda (SPEC-142): "30 min", "1h", "1h30",
// "26h30" (24h ou mais continua em horas). Dia inteiro, sem hora ou com o fim igual ou
// anterior ao início, null.
export function formatEventDuration(event: Schedule): string | null {
  if (event.allDay || !event.startTime || !event.endTime) return null;
  const total =
    localMinutes(event.endDate, event.endTime) -
    localMinutes(event.startDate, event.startTime);
  if (!Number.isFinite(total) || total <= 0) return null;

  if (total < 60) return `${total} min`;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return minutes === 0
    ? `${hours}h`
    : `${hours}h${String(minutes).padStart(2, "0")}`;
}

const REPEAT_SUMMARY: Record<Repeat, string> = {
  daily: "Repete todo dia",
  weekly: "Repete toda semana",
  monthly: "Repete todo mês",
  yearly: "Repete todo ano",
};

// Resumo da regra na lista de /eventos (SPEC-49): "Repete toda semana, até 20/12/2026".
// Sem repetição, null.
export function formatRepeat(
  event: Pick<CalendarEvent, "repeat" | "repeatUntil">,
): string | null {
  if (!event.repeat) return null;
  const summary = REPEAT_SUMMARY[event.repeat];
  if (!event.repeatUntil) return summary;
  const [year, month, day] = event.repeatUntil.split("-");
  return `${summary}, até ${day}/${month}/${year}`;
}

// Próximo dia de uma data local "AAAA-MM-DD", em UTC para não mudar de dia pelo fuso.
function nextDay(date: string) {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

// Início + 1 hora, em hora local. Passando da meia-noite, a data avança um dia.
export function addOneHour(
  date: string,
  time: string,
): { date: string; time: string } {
  const [hours, minutes] = time.split(":").map(Number);
  const total = hours * 60 + minutes + 60;
  const sameDay = total < 24 * 60;
  const wrapped = total % (24 * 60);
  const hh = String(Math.floor(wrapped / 60)).padStart(2, "0");
  const mm = String(wrapped % 60).padStart(2, "0");
  return { date: sameDay ? date : nextDay(date), time: `${hh}:${mm}` };
}
