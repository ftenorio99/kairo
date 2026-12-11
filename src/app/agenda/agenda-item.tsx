"use client";

import { cn } from "cn";
import { useState, useTransition } from "react";

import { completeTask, reopenTask } from "@/app/actions/tasks";
import { Checkbox } from "@/components/ui/checkbox";
import { DueChip } from "@/app/(app)/tarefas/due-chip";
import type { AgendaItem as Item } from "@/lib/agenda/types";

import { ROW_CLASS, TimeCell } from "./agenda-row";
import { EventAgendaItem, type Editable } from "./event-agenda-item";

const SAVE_ERROR = "Não foi possível salvar. Tente de novo.";

// "Agora" calculado no servidor, em America/Sao_Paulo.
export type Clock = { today: string; nowTime: string };

// Um item da agenda. O rótulo de horário chega pronto do servidor; só a caixa da
// tarefa roda no cliente (concluir e reabrir, as actions da #10). Com `editable`, só na lista
// "Itens do dia", o evento ganha Editar e Excluir (SPEC-50).
export function AgendaItem({
  item,
  editable,
  clock,
  overdueSection = false,
}: {
  item: Item;
  editable?: Editable;
  // Só na visão do dia: com ele, a tarefa vencida é destacada (SPEC-149).
  clock?: Clock;
  // Na seção "Atrasadas", o chip leva também a data do vencimento (SPEC-93, CA3).
  overdueSection?: boolean;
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
        durationLabel={item.durationLabel}
        editable={editable}
      />
    );
  }

  if (item.kind === "event") {
    const { event } = item;
    const hasTime = item.timeLabel !== null;
    return (
      <li className={ROW_CLASS}>
        <TimeCell label={item.timeLabel} duration={item.durationLabel} />
        <span
          aria-hidden="true"
          className={cn(
            "col-start-1 md:col-start-2 md:row-start-1",
            hasTime ? "row-start-2" : "row-start-1",
          )}
        />
        <div
          className={cn(
            "col-start-2 min-w-0 space-y-1 md:col-start-3 md:row-start-1",
            hasTime ? "row-start-2" : "row-start-1",
          )}
        >
          <p className="font-medium wrap-anywhere">{event.title}</p>
          {event.location && (
            <p className="text-sm wrap-anywhere text-muted-foreground">
              <span className="sr-only">Local: </span>
              {event.location}
            </p>
          )}
        </div>
      </li>
    );
  }

  const { task } = item;
  const completed = task.completedAt !== null;

  // SPEC-113, CA2: nas atrasadas, a data vem no DueChip e não há coluna vazia de 12ch.
  if (overdueSection && clock) {
    return (
      <li className="flex items-start gap-3 border bg-card p-3">
        <Checkbox
          className="mt-1"
          checked={completed}
          onCheckedChange={(checked) => toggle(task.id, checked)}
          disabled={isPending}
          aria-label={`${completed ? "Reabrir" : "Concluir"} ${task.title}`}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p
            className={
              completed
                ? "wrap-anywhere font-normal line-through opacity-45"
                : "wrap-anywhere"
            }
          >
            {task.title}
          </p>
          <DueChip
            dueDate={task.dueDate}
            dueTime={task.dueTime}
            today={clock.today}
            nowTime={clock.nowTime}
            completed={completed}
          />
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      </li>
    );
  }

  const hasTime = item.timeLabel !== null;
  return (
    <li className={ROW_CLASS}>
      <TimeCell label={item.timeLabel} />
      <Checkbox
        className={cn(
          "col-start-1 mt-1 md:col-start-2 md:row-start-1",
          hasTime ? "row-start-2" : "row-start-1",
        )}
        checked={completed}
        onCheckedChange={(checked) => toggle(task.id, checked)}
        disabled={isPending}
        aria-label={`${completed ? "Reabrir" : "Concluir"} ${task.title}`}
      />
      <div
        className={cn(
          "col-start-2 min-w-0 space-y-1 md:col-start-3 md:row-start-1",
          hasTime ? "row-start-2" : "row-start-1",
        )}
      >
        <p
          className={
            completed
              ? "wrap-anywhere font-normal line-through opacity-45"
              : "wrap-anywhere"
          }
        >
          {task.title}
        </p>
        {clock && (
          // O flex impede o chip de ocupar a largura toda; vazio, o wrapper some.
          <div className="flex empty:hidden">
            <DueChip
              dueDate={task.dueDate}
              dueTime={task.dueTime}
              today={clock.today}
              nowTime={clock.nowTime}
              completed={completed}
              overdueLabelOnly
            />
          </div>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
