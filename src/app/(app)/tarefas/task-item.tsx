"use client";

import { cn } from "cn";
import { Copy, GripVertical, Pencil, Trash2 } from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
  type Ref,
} from "react";

import {
  completeTask,
  deleteTask,
  duplicateTask,
  reopenTask,
} from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Sheet } from "@/components/ui/sheet";
import { formatRepeat } from "@/lib/events/format";
import type { TaskList } from "@/lib/lists/types";
import { formatCompletedAt, formatCreatedAt } from "@/lib/tasks/format";
import {
  PRIORITY_LABELS,
  type ActionResult,
  type Task,
} from "@/lib/tasks/types";

import { DueChip } from "./due-chip";
import {
  consumeOpenRequest,
  getOpenRequest,
  requestOpen,
  subscribeOpenRequest,
} from "./open-request";
import { TaskChecklist } from "./task-checklist";
import { SAVE_ERROR, TaskForm } from "./task-form";

type Mode = "view" | "edit" | "confirm-delete";

type TaskItemProps = {
  task: Task;
  today: string;
  // Hora de agora ("HH:MM") do mesmo instante que `today`, para o chip de vencimento (#150).
  nowTime: string;
  lists?: TaskList[];
  allDayTime?: string | null;
  // "concluída em DD/MM" abaixo do título, na seção "Concluídas" de /tarefas (#171).
  showCompletedAt?: boolean;
  // Arrasto (SPEC-125), só nas tarefas que podem ser reordenadas: o item inteiro é o
  // elemento que se move, e a alça (DragHandle) é o único ponto que inicia o arrasto.
  ref?: Ref<HTMLLIElement>;
  handle?: ReactNode;
  isDragging?: boolean;
};

// Alça de reordenar (SPEC-125), à esquerda do checkbox. Alvo de toque de 44×44 px, com as
// margens negativas mantendo a altura do item. touch-none: no celular, segurar a alça
// arrasta; o resto do cartão rola a página.
export function DragHandle({
  title,
  handleRef,
}: {
  title: string;
  handleRef: Ref<HTMLButtonElement>;
}) {
  return (
    <button
      ref={handleRef}
      type="button"
      aria-label={`Reordenar ${title}`}
      title="Arrastar para reordenar"
      className="-my-2.5 -mr-2 -ml-3 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center text-muted-foreground outline-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring active:cursor-grabbing"
    >
      <GripVertical aria-hidden="true" className="size-4" />
    </button>
  );
}

export const DUPLICATED = "Tarefa duplicada.";

function firstError(errors: Record<string, string[]>) {
  return errors.id?.[0] ?? Object.values(errors)[0]?.[0] ?? SAVE_ERROR;
}

export function TaskItem({
  task,
  today,
  nowTime,
  lists = [],
  allDayTime = null,
  showCompletedAt = false,
  ref,
  handle,
  isDragging = false,
}: TaskItemProps) {
  const [mode, setMode] = useState<Mode>("view");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // O foco volta ao "Editar" quando o painel fecha (SPEC-92, CA3 e CA5).
  const editRef = useRef<HTMLButtonElement>(null);

  const completed = task.completedAt !== null;
  // Só as abertas de prioridade alta têm indicador (F12).
  const highPriority = !completed && task.priority === "high";
  // Resumo da regra, como em /eventos (SPEC-51).
  const repeatSummary = formatRepeat(task);
  // Uma lista fora das do usuário (excluída em outra aba) não aparece.
  const listName = lists.find((list) => list.id === task.listId)?.name;
  // Progresso do checklist (#180); sem itens, não há chip.
  const totalItems = task.checklist.length;
  const doneItems = task.checklist.filter((item) => item.done).length;

  // A cópia de uma duplicação (#197) chega como este item, depois do refresh(): ele abre o
  // painel dela e mostra a confirmação.
  const openRequest = useSyncExternalStore(
    subscribeOpenRequest,
    getOpenRequest,
    () => null,
  );
  const [openedFor, setOpenedFor] = useState<string | null>(null);
  if (openRequest === task.id && openedFor !== task.id) {
    setOpenedFor(task.id);
    setNotice(DUPLICATED);
    setMode("edit");
  }
  useEffect(() => {
    if (openedFor === task.id) consumeOpenRequest(task.id);
  }, [openedFor, task.id]);

  function closePanel() {
    setMode("view");
    setNotice(null);
  }

  function duplicate() {
    setError(null);
    startTransition(async () => {
      try {
        const result = await duplicateTask(task.id);
        if (result.ok) {
          // O painel da original fecha; o da cópia abre quando ela aparecer na lista.
          setMode("view");
          requestOpen(result.data.id);
        } else {
          setError(firstError(result.errors));
        }
      } catch {
        setError(SAVE_ERROR);
      }
    });
  }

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
      ref={ref}
      className={cn(
        "group flex items-start gap-3 border bg-card p-3",
        isDragging && "relative z-10 shadow-md",
      )}
    >
      {handle}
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
        {showCompletedAt && task.completedAt && (
          <p className="text-xs text-muted-foreground">
            <time dateTime={task.completedAt.toISOString()}>
              {formatCompletedAt(task.completedAt, today)}
            </time>
          </p>
        )}
        {(highPriority ||
          task.dueDate ||
          listName ||
          repeatSummary ||
          totalItems > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {highPriority && (
              <span
                data-slot="priority-chip"
                className="inline-flex items-center border border-warning px-1.5 py-0.5 text-xs font-medium text-warning"
              >
                <span className="sr-only">Prioridade: </span>
                {PRIORITY_LABELS.high}
              </span>
            )}
            <DueChip
              dueDate={task.dueDate}
              dueTime={task.dueTime}
              today={today}
              nowTime={nowTime}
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
            {totalItems > 0 && (
              <span
                data-slot="checklist-progress"
                className="inline-flex items-center border border-border px-1.5 py-0.5 font-mono text-xs font-medium"
              >
                <span aria-hidden="true">
                  {doneItems}/{totalItems}
                </span>
                <span className="sr-only">
                  {doneItems} de {totalItems}{" "}
                  {totalItems === 1 ? "item concluído" : "itens concluídos"}
                </span>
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
          if (!open) closePanel();
        }}
        title="Editar tarefa"
        finalFocus={editRef}
      >
        <p className="text-sm text-muted-foreground">
          <time dateTime={task.createdAt.toISOString()} className="font-mono">
            {formatCreatedAt(task.createdAt, today)}
          </time>
        </p>
        {notice && (
          <p role="status" className="text-sm font-medium">
            {notice}
          </p>
        )}
        {error && mode === "edit" && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={duplicate}
          disabled={isPending}
        >
          <Copy aria-hidden="true" className="size-4" />
          Duplicar
        </Button>
        <TaskForm
          mode="edit"
          task={task}
          lists={lists}
          allDayTime={allDayTime}
          onDone={closePanel}
          onCancel={closePanel}
        />
        <TaskChecklist taskId={task.id} items={task.checklist} />
      </Sheet>
    </li>
  );
}
