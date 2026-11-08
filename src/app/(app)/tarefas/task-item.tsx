"use client";

import { useState, useTransition } from "react";

import { completeTask, deleteTask, reopenTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatRepeat } from "@/lib/events/format";
import type { TaskList } from "@/lib/lists/types";
import { formatDue } from "@/lib/tasks/format";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { SAVE_ERROR, TaskForm } from "./task-form";

type Mode = "view" | "edit" | "confirm-delete";

type TaskItemProps = {
  task: Task;
  today: string;
  lists?: TaskList[];
  allDayTime?: string | null;
};

function firstError(errors: Record<string, string[]>) {
  return errors.id?.[0] ?? Object.values(errors)[0]?.[0] ?? SAVE_ERROR;
}

export function TaskItem({
  task,
  today,
  lists = [],
  allDayTime = null,
}: TaskItemProps) {
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const completed = task.completedAt !== null;
  const due = formatDue(task.dueDate, task.dueTime, today);
  // Resumo da regra, como em /eventos (SPEC-51).
  const repeatSummary = formatRepeat(task);
  const dueDateTime = [task.dueDate, task.dueTime].filter(Boolean).join("T");
  // Uma lista fora das do usuário (excluída em outra aba) não aparece.
  const listName = lists.find((list) => list.id === task.listId)?.name;

  function run(action: () => Promise<ActionResult<Task>>) {
    setError(null);
    startTransition(async () => {
      try {
        const result = await action();
        if (!result.ok) setError(firstError(result.errors));
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

  if (mode === "edit") {
    return (
      <li className="rounded-lg border p-3">
        <TaskForm
          mode="edit"
          task={task}
          lists={lists}
          allDayTime={allDayTime}
          onDone={() => setMode("view")}
          onCancel={() => setMode("view")}
        />
      </li>
    );
  }

  return (
    <li className="space-y-2 rounded-lg border p-3">
      <div className="flex items-start gap-3">
        <Checkbox
          className="mt-0.5"
          checked={completed}
          onCheckedChange={(checked) =>
            run(() => (checked ? completeTask(task.id) : reopenTask(task.id)))
          }
          disabled={isPending}
          aria-label={`${completed ? "Reabrir" : "Concluir"} ${task.title}`}
        />
        <div className="min-w-0 flex-1 space-y-1">
          <p
            className={
              completed
                ? "wrap-anywhere text-muted-foreground line-through"
                : "wrap-anywhere"
            }
          >
            {task.title}
          </p>
          {listName && (
            <p className="text-sm wrap-anywhere text-muted-foreground">
              <span className="sr-only">Lista: </span>
              {listName}
            </p>
          )}
          {task.description && (
            <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
              {task.description}
            </p>
          )}
          {due && (
            <p className="text-sm text-muted-foreground">
              <time dateTime={dueDateTime}>{due}</time>
            </p>
          )}
          {repeatSummary && (
            <p className="text-sm text-muted-foreground">{repeatSummary}</p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        {mode === "confirm-delete" ? (
          <>
            <Button
              variant="destructive"
              size="sm"
              onClick={() => run(() => deleteTask(task.id))}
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
    </li>
  );
}
