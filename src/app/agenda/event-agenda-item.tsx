"use client";

import { cn } from "cn";
import { Pencil, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { EventForm, SAVE_ERROR } from "@/app/(app)/eventos/event-form";
import {
  deleteEvent,
  deleteEventOccurrence,
  getEvent,
} from "@/app/actions/events";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { CalendarEvent, OccurrenceScope } from "@/lib/events/types";
import { reminderScheduleError } from "@/lib/reminders/schema";

import { ROW_CLASS, TimeCell } from "./agenda-row";

// O que a visão do dia precisa para editar um evento (SPEC-50).
export type Editable = { today: string; allDayTime: string | null };

type Mode =
  | { name: "view" }
  | { name: "ask"; action: "edit" | "delete" }
  | { name: "confirm-delete" }
  | { name: "edit"; scope: OccurrenceScope | null; event: CalendarEvent };

const SCOPES: ReadonlyArray<{ scope: OccurrenceScope; label: string }> = [
  { scope: "this", label: "Só este" },
  { scope: "following", label: "Este e os próximos" },
  { scope: "all", label: "Todos" },
];

// Os lembretes da série que valem para o horário da ocorrência: uma ocorrência editada pode
// ter virado dia inteiro, ou o contrário.
function withCompatibleReminders(event: CalendarEvent): CalendarEvent {
  const timed = !event.allDay;
  return {
    ...event,
    reminders: event.reminders.filter(
      (value) =>
        reminderScheduleError([value], { hasDate: true, timed }) === null,
    ),
  };
}

// Evento na lista "Itens do dia" com Editar e Excluir (SPEC-50, CA10). Num evento que não
// repete, o comportamento é o de /eventos; numa série, a pergunta escolhe o alcance.
export function EventAgendaItem({
  event,
  timeLabel,
  durationLabel,
  editable,
}: {
  event: CalendarEvent;
  timeLabel: string;
  // Duração total do evento, montada no servidor; null no dia inteiro (SPEC-142).
  durationLabel: string | null;
  editable: Editable;
}) {
  const [mode, setMode] = useState<Mode>({ name: "view" });
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // O foco volta ao "Editar" quando o painel fecha (SPEC-93, CA8).
  const editRef = useRef<HTMLButtonElement>(null);
  const recurring = event.repeat !== null;

  function run(
    action: () => Promise<{ ok: boolean; errors?: Record<string, string[]> }>,
    onSuccess?: () => void,
  ) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) {
          setError(result.errors?.id?.[0] ?? SAVE_ERROR);
          setMode({ name: "view" });
          return;
        }
        onSuccess?.();
      } catch {
        setError(SAVE_ERROR);
        setMode({ name: "view" });
      }
    });
  }

  function edit(scope: OccurrenceScope | null) {
    setError(null);
    if (scope === "all") {
      // "Todos" abre com os dados da série (as datas da primeira ocorrência), do servidor.
      startTransition(async () => {
        try {
          const result = await getEvent(event.id);
          if (!result.ok) {
            setError(result.errors.id?.[0] ?? SAVE_ERROR);
            setMode({ name: "view" });
            return;
          }
          setMode({ name: "edit", scope, event: result.data });
        } catch {
          setError(SAVE_ERROR);
          setMode({ name: "view" });
        }
      });
      return;
    }
    setMode({
      name: "edit",
      scope,
      event: scope === "following" ? withCompatibleReminders(event) : event,
    });
  }

  function remove(scope: OccurrenceScope | null) {
    if (scope === "this" || scope === "following") {
      run(() =>
        deleteEventOccurrence({
          id: event.id,
          occurrenceDate: event.occurrenceDate,
          scope,
        }),
      );
      return;
    }
    run(() => deleteEvent(event.id));
  }

  function choose(scope: OccurrenceScope) {
    if (mode.name !== "ask") return;
    if (mode.action === "edit") edit(scope);
    else remove(scope);
  }

  const close = () => setMode({ name: "view" });
  const editing = mode.name === "edit" ? mode : null;

  const cancel = (
    <Button
      variant="outline"
      size="sm"
      onClick={() => setMode({ name: "view" })}
      disabled={isPending}
    >
      Cancelar
    </Button>
  );

  const hasTime = Boolean(timeLabel);
  const viewing = mode.name === "view" || mode.name === "edit";

  return (
    <li className={cn(ROW_CLASS, "group")}>
      <TimeCell label={timeLabel} duration={durationLabel} />
      <span
        aria-hidden="true"
        className={cn(
          "col-start-1 md:col-start-2 md:row-start-1",
          hasTime ? "row-start-2" : "row-start-1",
        )}
      />
      <div
        className={cn(
          "col-start-2 min-w-0 space-y-2 md:col-start-3 md:row-start-1",
          hasTime ? "row-start-2" : "row-start-1",
        )}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-1">
            <p className="font-medium wrap-anywhere">{event.title}</p>
            {event.location && (
              <p className="text-sm wrap-anywhere text-muted-foreground">
                <span className="sr-only">Local: </span>
                {event.location}
              </p>
            )}
          </div>

          {viewing && (
            <div
              data-slot="event-actions"
              className="flex shrink-0 flex-wrap justify-end gap-1 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100"
            >
              <Button
                ref={editRef}
                variant="ghost"
                size="icon-sm"
                aria-label="Editar"
                title="Editar"
                onClick={() =>
                  recurring
                    ? setMode({ name: "ask", action: "edit" })
                    : edit(null)
                }
                disabled={isPending}
              >
                <Pencil aria-hidden="true" className="size-4" />
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                aria-label="Excluir"
                title="Excluir"
                onClick={() =>
                  setMode(
                    recurring
                      ? { name: "ask", action: "delete" }
                      : { name: "confirm-delete" },
                  )
                }
                disabled={isPending}
              >
                <Trash2 aria-hidden="true" className="size-4" />
              </Button>
            </div>
          )}
        </div>

        {mode.name === "ask" ? (
          <div
            role="group"
            aria-labelledby={`ask-${event.id}-${event.occurrenceDate}`}
            className="space-y-2"
          >
            <p
              id={`ask-${event.id}-${event.occurrenceDate}`}
              className="text-sm font-medium"
            >
              {mode.action === "edit" ? "Editar qual?" : "Excluir qual?"}
            </p>
            <div
              data-slot="event-actions"
              className="flex flex-wrap justify-end gap-2"
            >
              {SCOPES.map(({ scope, label }) => (
                <Button
                  key={scope}
                  variant={mode.action === "delete" ? "destructive" : "outline"}
                  size="sm"
                  onClick={() => choose(scope)}
                  disabled={isPending}
                >
                  {label}
                </Button>
              ))}
              {cancel}
            </div>
          </div>
        ) : mode.name === "confirm-delete" ? (
          <div
            data-slot="event-actions"
            className="flex flex-wrap justify-end gap-2"
          >
            <Button
              variant="destructive"
              size="sm"
              onClick={() => remove(null)}
              disabled={isPending}
              autoFocus
            >
              Confirmar exclusão
            </Button>
            {cancel}
          </div>
        ) : null}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {/* A pergunta "Editar qual?" fica no item; o painel abre com o alcance escolhido. */}
      <Sheet
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open) close();
        }}
        title="Editar evento"
        finalFocus={editRef}
      >
        {editing && (
          <EventForm
            mode="edit"
            event={editing.event}
            today={editable.today}
            allDayTime={editable.allDayTime}
            occurrence={
              editing.scope === "this" || editing.scope === "following"
                ? { date: event.occurrenceDate, scope: editing.scope }
                : undefined
            }
            onDone={close}
            onCancel={close}
          />
        )}
      </Sheet>
    </li>
  );
}
