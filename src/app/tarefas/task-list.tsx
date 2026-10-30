"use client";

import type { Task } from "@/lib/tasks/types";

import { TaskForm } from "./task-form";
import { TaskItem } from "./task-item";

type TaskListProps = {
  open: Task[];
  completed: Task[];
  today: string;
};

// As listas chegam na ordem da listTasks (#10); aqui só se mostram.
export function TaskList({ open, completed, today }: TaskListProps) {
  return (
    <div className="space-y-6">
      <section aria-label="Nova tarefa">
        <TaskForm mode="create" />
      </section>

      <section aria-label="Tarefas abertas">
        {open.length > 0 ? (
          <ul className="space-y-2">
            {open.map((task) => (
              <TaskItem key={task.id} task={task} today={today} />
            ))}
          </ul>
        ) : (
          <p className="text-muted-foreground">Nenhuma tarefa aberta.</p>
        )}
      </section>

      {completed.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer rounded-md font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
            Concluídas ({completed.length})
          </summary>
          <ul className="mt-2 space-y-2">
            {completed.map((task) => (
              <TaskItem key={task.id} task={task} today={today} />
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
