"use client";

import { useState, useTransition } from "react";

import { completeTask, reopenTask } from "@/app/actions/tasks";
import { Checkbox } from "@/components/ui/checkbox";
import type { AgendaItem as Item } from "@/lib/agenda/types";

import { EventAgendaItem, type Editable } from "./event-agenda-item";

const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

// Um item da agenda. O rótulo de horário chega pronto do servidor; só a caixa da
// tarefa roda no cliente (concluir e reabrir, as actions da #10). Com `editable`, só na lista
// "Itens do dia", o evento ganha Editar e Excluir (SPEC-50).
export function AgendaItem({
  item,
  editable,
}: {
  item: Item;
  editable?: Editable;
}) {
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle(id: string, checked: boolean) {
    setError(null);
    startTransition(async () => {
      try {
        const result = checked ? await completeTask(id) : await reopenTask(id);
        if (!result.ok)
          setError(Object.values(result.errors)[0]?.[0] ?? SAVE_ERROR);
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  if (item.kind === "event" && editable) {
    return (
      <EventAgendaItem
        event={item.event}
        timeLabel={item.timeLabel}
        editable={editable}
      />
    );
  }

  if (item.kind === "event") {
    const { event } = item;
    return (
      <li className="space-y-1 rounded-lg border p-3">
        <p className="text-sm text-muted-foreground tabular-nums">
          {item.timeLabel}
        </p>
        <p className="wrap-anywhere">{event.title}</p>
        {event.location && (
          <p className="text-sm wrap-anywhere text-muted-foreground">
            <span className="sr-only">Local: </span>
            {event.location}
          </p>
        )}
      </li>
    );
  }

  const { task } = item;
  const completed = task.completedAt !== null;
  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-3">
        <Checkbox
          className="mt-0.5"
          checked={completed}
          onCheckedChange={(checked) => toggle(task.id, checked)}
          disabled={isPending}
          aria-label={`${completed ? "Reabrir" : "Concluir"} ${task.title}`}
        />
        <div className="min-w-0 flex-1 space-y-1">
          {item.timeLabel && (
            <p className="text-sm text-muted-foreground tabular-nums">
              {item.timeLabel}
            </p>
          )}
          <p
            className={
              completed
                ? "wrap-anywhere text-muted-foreground line-through"
                : "wrap-anywhere"
            }
          >
            {task.title}
          </p>
        </div>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </li>
  );
}
