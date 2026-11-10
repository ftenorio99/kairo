import Link from "next/link";

import type { EventPeriod } from "@/lib/events/schema";
import type { CalendarEvent } from "@/lib/events/types";

import { EventItem } from "./event-item";
import { NewEvent } from "./new-event";

export const PAST_PARAM = "passados";

const LABELS = {
  upcoming: {
    title: "Próximos eventos",
    empty: "Nenhum evento próximo.",
    other: "Ver eventos passados",
    otherHref: `/eventos?periodo=${PAST_PARAM}`,
  },
  past: {
    title: "Eventos passados",
    empty: "Nenhum evento passado.",
    other: "Ver próximos eventos",
    otherHref: "/eventos",
  },
} as const;

type EventListProps = {
  events: CalendarEvent[];
  period: EventPeriod;
  today: string;
  // Horário dos Ajustes para o lembrete "no dia anterior" (SPEC-26).
  allDayTime?: string | null;
};

// Os eventos chegam na ordem da listEvents; aqui só se mostram.
export function EventList({
  events,
  period,
  today,
  allDayTime = null,
}: EventListProps) {
  const labels = LABELS[period];

  return (
    <div className="space-y-6">
      {period === "upcoming" && (
        <NewEvent today={today} allDayTime={allDayTime} />
      )}

      <section aria-label={labels.title} className="space-y-3">
        <h2 className="text-lg font-bold">{labels.title}</h2>
        {events.length > 0 ? (
          <ul className="space-y-2">
            {events.map((event) => (
              <EventItem
                key={event.id}
                event={event}
                today={today}
                allDayTime={allDayTime}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">{labels.empty}</p>
        )}
      </section>

      <Link
        href={labels.otherHref}
        className="inline-block underline underline-offset-4"
      >
        {labels.other}
      </Link>
    </div>
  );
}
