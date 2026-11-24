"use client";

import { cn } from "cn";
import { GripVertical, Pencil, Trash2 } from "lucide-react";
import { useRef, useState, useTransition } from "react";

import { completeTask, deleteTask, reopenTask } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet } from "@/components/ui/sheet";
import { formatRepeat } from "@/lib/events/format";
import type { TaskList } from "@/lib/lists/types";
import type { ActionResult, Task } from "@/lib/tasks/types";

import { DueChip } from "./due-chip";
import { SAVE_ERROR, TaskForm } from "./task-form";

type Mode = "view" | "edit" | "confirm-delete";

// Ligações do arrasto (SPEC-125), passadas só às tarefas que podem ser reordenadas: o
// item inteiro é o elemento que se move, e a alça é o único ponto que inicia o arrasto.
export type TaskSortable = {
  ref: (element: Element | null) => void;
  handleRef: (element: Element | null) => void;
  isDragging: boolean;
};

type TaskItemProps = {
  task: Task;
  today: string;
  lists?: TaskList[];
  allDayTime?: string | null;
  sortable?: TaskSortable;
};

function firstError(errors: Record<string, string[]>) {
  return errors.id?.[0] ?? Object.values(errors)[0]?.[0] ?? SAVE_ERROR;
}

export function TaskItem({
  task,
  today,
  lists = [],
  allDayTime = null,
  sortable,
}: TaskItemProps) {
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // O foco volta ao "Editar" quando o painel fecha (SPEC-92, CA3 e CA5).
  const editRef = useRef<HTMLButtonElement>(null);

  const completed = task.completedAt !== null;
  // Resumo da regra, como em /eventos (SPEC-51).
  const repeatSummary = formatRepeat(task);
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

  const confirming = mode === "confirm-delete";

  return (
    <li
      ref={sortable?.ref}
      className={cn(
        "group flex items-start gap-3 border bg-card p-3",
        sortable?.isDragging && "relative z-10 shadow-md",
      )}
    >
      {sortable && (
        // Alvo de toque de 44×44 px, com as margens negativas mantendo a altura do item.
        // touch-none: no celular, segurar a alça arrasta; o resto do cartão rola a página.
        <button
          ref={sortable.handleRef}
          type="button"
          aria-label={`Reordenar ${task.title}`}
          title="Arrastar para reordenar"
          className="-my-2.5 -mr-2 -ml-3 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring active:cursor-grabbing"
        >
          <GripVertical aria-hidden="true" className="size-4" />
        </button>
      )}
      <Checkbox
        className="mt-1"
        checked={completed}
        onCheckedChange={(checked) =>
          run(() => (checked ? completeTask(task.id) : reopenTask(task.id)))
        }
        disabled={isPending}
        aria-label={`${completed ? "Reabrir" : "Concluir"} ${task.title}`}
      />
      <div className="min-w-0 flex-1 space-y-1.5">
        <p
          className={
            completed
              ? "wrap-anywhere font-normal line-through opacity-45"
              : "font-medium wrap-anywhere"
          }
        >
          {task.title}
        </p>
        {(task.dueDate || listName || repeatSummary) && (
          <div className="flex flex-wrap items-center gap-1.5">
            <DueChip
              dueDate={task.dueDate}
              dueTime={task.dueTime}
              today={today}
              completed={completed}
            />
            {listName && (
              <span
                data-slot="list-chip"
                className="inline-flex max-w-full items-center border border-border bg-muted px-1.5 py-0.5 text-xs font-medium wrap-anywhere"
              >
                <span className="sr-only">Lista: </span>
                {listName}
              </span>
            )}
            {repeatSummary && (
              <span className="text-xs text-muted-foreground">
                {repeatSummary}
              </span>
            )}
          </div>
        )}
        {task.description && (
          <p className="line-clamp-2 text-sm wrap-anywhere text-muted-foreground">
            {task.description}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>

      {/* Com mouse, as ações aparecem no hover e no foco dentro do item; no toque, sempre. */}
      <div
        data-slot="task-actions"
        className={cn(
          "flex shrink-0 flex-wrap justify-end gap-1",
          !confirming &&
            "[@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-focus-within:opacity-100 [@media(hover:hover)]:group-hover:opacity-100",
        )}
      >
        {confirming ? (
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
              ref={editRef}
              variant="ghost"
              size="icon-sm"
              aria-label="Editar"
              title="Editar"
              onClick={() => {
                setError(null);
                setMode("edit");
              }}
              disabled={isPending}
            >
              <Pencil aria-hidden="true" className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Excluir"
              title="Excluir"
              onClick={() => setMode("confirm-delete")}
              disabled={isPending}
            >
              <Trash2 aria-hidden="true" className="size-4" />
            </Button>
          </>
        )}
      </div>

      <Sheet
        open={mode === "edit"}
        onOpenChange={(open) => {
          if (!open) setMode("view");
        }}
        title="Editar tarefa"
        finalFocus={editRef}
      >
        <TaskForm
          mode="edit"
          task={task}
          lists={lists}
          allDayTime={allDayTime}
          onDone={() => setMode("view")}
          onCancel={() => setMode("view")}
        />
      </Sheet>
    </li>
  );
}
