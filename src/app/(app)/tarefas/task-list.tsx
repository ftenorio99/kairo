"use client";

import type { TaskList as List } from "@/lib/lists/types";
import type { Task } from "@/lib/tasks/types";

import { INBOX_PARAM, ListFilter } from "./list-filter";
import { ListManager } from "./list-manager";
import { TaskForm } from "./task-form";
import { TaskItem } from "./task-item";

type TaskListProps = {
  open: Task[];
  completed: Task[];
  today: string;
  lists?: List[];
  // undefined: "Todas"; null: "Sem lista"; um id: aquela lista.
  activeListId?: string | null;
  // Horário dos Ajustes para o lembrete "no dia anterior" (SPEC-26).
  allDayTime?: string | null;
};

// As listas chegam na ordem da listTasks (#10), já filtradas pela lista ativa; aqui só se mostram.
export function TaskList({
  open,
  completed,
  today,
  lists = [],
  activeListId,
  allDayTime = null,
}: TaskListProps) {
  return (
    <div className="space-y-6">
      <ListFilter lists={lists} activeListId={activeListId} />
      <ListManager lists={lists} activeListId={activeListId} />

      <section aria-label="Nova tarefa">
        {/* A key recria o formulário ao trocar de filtro, para a lista padrão acompanhar. */}
        <TaskForm
          key={activeListId ?? String(activeListId)}
          mode="create"
          lists={lists}
          defaultListId={
            activeListId === INBOX_PARAM ? null : (activeListId ?? null)
          }
          allDayTime={allDayTime}
        />
      </section>

      <section aria-label="Tarefas abertas">
        {open.length > 0 ? (
          <ul className="space-y-2">
            {open.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                today={today}
                lists={lists}
                allDayTime={allDayTime}
              />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nenhuma tarefa aberta.</p>
        )}
      </section>

      {completed.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer font-medium outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring">
            Concluídas ({completed.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {completed.map((task) => (
              <TaskItem
                key={task.id}
                task={task}
                today={today}
                lists={lists}
                allDayTime={allDayTime}
              />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
