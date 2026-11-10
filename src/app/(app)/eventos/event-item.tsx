"use client";

import { useRef, useState, useTransition } from "react";

import { deleteEvent } from "@/app/actions/events";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { formatEventRange, formatRepeat } from "@/lib/events/format";
import { occurrenceAt } from "@/lib/events/recurrence";
import type { CalendarEvent } from "@/lib/events/types";

import { EventForm, SAVE_ERROR } from "./event-form";

type Mode = "view" | "edit" | "confirm-delete";

type EventItemProps = {
  event: CalendarEvent;
  today: string;
  allDayTime?: string | null;
};

export function EventItem({ event, today, allDayTime = null }: EventItemProps) {
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // O foco volta ao "Editar" quando o painel fecha (SPEC-93, CA8).
  const editRef = useRef<HTMLButtonElement>(null);
  // A série mostra o período da próxima (ou da última) ocorrência e o resumo da regra (SPEC-49).
  const shown = occurrenceAt(event, event.occurrenceDate);
  const repeatSummary = formatRepeat(event);

  function remove() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await deleteEvent(event.id);
        if (!result.ok) {
          setError(result.errors.id?.[0] ?? SAVE_ERROR);
          setMode("view");
        }
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  return (
    <li className="space-y-2 border bg-card p-3">
      <div className="min-w-0 space-y-1">
        <p className="wrap-anywhere">{event.title}</p>
        <p className="text-sm text-muted-foreground font-mono tabular-nums">
          {formatEventRange(shown, today)}
        </p>
        {repeatSummary && (
          <p className="text-sm text-muted-foreground">{repeatSummary}</p>
        )}
        {event.location && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            <span className="sr-only">Local: </span>
            {event.location}
          </p>
        )}
        {event.description && (
          <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
            {event.description}
          </p>
        )}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {mode === "confirm-delete" ? (
          <>
            <Button
              variant="destructive"
              size="sm"
              onClick={remove}
              disabled={isPending}
              autoFocus
            >
              Confirmar exclusão
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setMode("view")}
              disabled={isPending}
            >
              Cancelar
            </Button>
          </>
        ) : (
          <>
            <Button
              ref={editRef}
              variant="ghost"
              size="sm"
              onClick={() => {
                setError(null);
                setMode("edit");
              }}
              disabled={isPending}
            >
              Editar
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setMode("confirm-delete")}
              disabled={isPending}
            >
              Excluir
            </Button>
          </>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      <Sheet
        open={mode === "edit"}
        onOpenChange={(open) => {
          if (!open) setMode("view");
        }}
        title="Editar evento"
        finalFocus={editRef}
      >
        <EventForm
          mode="edit"
          event={event}
          today={today}
          allDayTime={allDayTime}
          onDone={() => setMode("view")}
          onCancel={() => setMode("view")}
        />
      </Sheet>
    </li>
  );
}
