import { addDays } from "@/lib/agenda/dates";
import type { PushPayload } from "@/lib/push/types";
import { todayInSaoPaulo } from "@/lib/tasks/format";

// Conteúdo da notificação de um lembrete (SPEC-26, CA10): o título do item, o horário (e o
// local do evento) no texto e a visão do dia do item no url.

export type ReminderItem =
  | {
      kind: "event";
      title: string;
      date: string;
      time: string | null;
      location: string | null;
    }
  | { kind: "task"; title: string; date: string; time: string | null };

const shortDay = new Intl.DateTimeFormat("pt-BR", {
  weekday: "short",
  day: "numeric",
  month: "numeric",
  timeZone: "UTC",
});

// "Hoje", "Amanhã" ou "sex., 7/11", em relação ao dia do envio em São Paulo.
function relativeDay(date: string, sentAt: Date): string {
  const today = todayInSaoPaulo(sentAt);
  if (date === today) return "Hoje";
  if (date === addDays(today, 1)) return "Amanhã";
  return shortDay.format(new Date(`${date}T00:00:00Z`));
}

export function buildReminderPayload(
  item: ReminderItem,
  sentAt: Date,
): PushPayload {
  const day = relativeDay(item.date, sentAt);
  const time = item.time ? item.time.slice(0, 5) : null;
  const url = `/?dia=${item.date}`;

  if (item.kind === "event") {
    const when = time ? `${day} às ${time}` : `${day} · dia inteiro`;
    const body = item.location ? `${when} · ${item.location}` : when;
    return { title: item.title, body, url };
  }

  // "Hoje" e "Amanhã" ficam em minúsculas no meio da frase; a data abreviada já está.
  const lowerDay = day === "Hoje" || day === "Amanhã" ? day.toLowerCase() : day;
  const body = time ? `Vence ${lowerDay} às ${time}` : `Vence ${lowerDay}`;
  return { title: item.title, body, url };
}
