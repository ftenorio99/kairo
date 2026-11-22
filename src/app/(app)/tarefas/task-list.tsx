"use client";

import { useState } from "react";

import { Sheet } from "@/components/ui/sheet";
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
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ListFilter lists={lists} activeListId={activeListId} />
          <ListManager lists={lists} activeListId={activeListId} />
        </div>

        {/* A key recria o formulário ao trocar de filtro, para a lista padrão acompanhar. */}
        <NewTask
          key={activeListId ?? String(activeListId)}
          lists={lists}
          defaultListId={
            activeListId === INBOX_PARAM ? null : (activeListId ?? null)
          }
          allDayTime={allDayTime}
        />
      </div>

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
          <summary className="cursor-pointer border-y border-border bg-muted px-3 py-2 font-bold outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring">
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

// Criação (SPEC-92, CA6): a linha cria só com o título, como antes; "Mais detalhes" abre o
// painel "Nova tarefa" com o título já digitado e a lista do filtro ativo.
function NewTask({
  lists,
  defaultListId,
  allDayTime,
}: {
  lists: List[];
  defaultListId: string | null;
  allDayTime: string | null;
}) {
  const [panelTitle, setPanelTitle] = useState<string | null>(null);
  // Recria a linha depois de criar pelo painel, para o título levado para lá sair dela.
  const [round, setRound] = useState(0);

  return (
    <section aria-label="Nova tarefa">
      <TaskForm
        key={round}
        mode="create"
        lists={lists}
        defaultListId={defaultListId}
        allDayTime={allDayTime}
        onMoreDetails={setPanelTitle}
      />
      <Sheet
        open={panelTitle !== null}
        onOpenChange={(open) => {
          if (!open) setPanelTitle(null);
        }}
        title="Nova tarefa"
      >
        <TaskForm
          mode="create"
          detailed
          initialTitle={panelTitle ?? ""}
          lists={lists}
          defaultListId={defaultListId}
          allDayTime={allDayTime}
          onDone={() => {
            setPanelTitle(null);
            setRound((value) => value + 1);
          }}
          onCancel={() => setPanelTitle(null)}
        />
      </Sheet>
    </section>
  );
}
