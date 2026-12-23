"use client";

import { PointerActivationConstraints, PointerSensor } from "@dnd-kit/dom";
import { DragDropProvider, type DragDropEventHandlers } from "@dnd-kit/react";
import { isSortable, useSortable } from "@dnd-kit/react/sortable";
import { ArrowDownWideNarrow } from "lucide-react";
import { useOptimistic, useState, useTransition } from "react";

import { reorderTask, sortTasksByDueTime } from "@/app/actions/tasks";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import type { TaskList as List } from "@/lib/lists/types";
import { useShortcutRequest } from "@/lib/shortcuts/use-shortcut-request";
import { dueStatus } from "@/lib/tasks/format";
import { REORDER_ERROR, SORT_ERROR } from "@/lib/tasks/schema";
import type { Task } from "@/lib/tasks/types";

import { ClearCompleted } from "./clear-completed";
import { INBOX_PARAM, ListFilter, OVERDUE_PARAM } from "./list-filter";
import { ListManager } from "./list-manager";
import { groupKey, groupSizes, moveWithinGroup } from "./reorder";
import { TaskForm } from "./task-form";
import { DragHandle, TaskItem } from "./task-item";

type DragEndEvent = Parameters<DragDropEventHandlers["onDragEnd"]>[0];

// Mouse: arrasta ao mover o ponteiro com o botão apertado. Toque: depois de segurar a alça
// por 250 ms (SPEC-125, CA4). O teclado usa o KeyboardSensor padrão.
const sensors: NonNullable<
  React.ComponentProps<typeof DragDropProvider>["sensors"]
> = (defaults) => [
  ...defaults.filter((sensor) => sensor !== PointerSensor),
  PointerSensor.configure({
    activationConstraints(event) {
      if (event.pointerType === "touch") {
        return [
          new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 }),
        ];
      }
      return [new PointerActivationConstraints.Distance({ value: 5 })];
    },
  }),
];

type TaskListProps = {
  open: Task[];
  completed: Task[];
  today: string;
  // Hora de agora ("HH:MM"), do mesmo instante que `today` (#150).
  nowTime: string;
  lists?: List[];
  // Pendentes por id de lista, para o filtro (#147).
  listCounts?: Record<string, number>;
  // undefined: "Todas"; null: "Sem lista"; OVERDUE_PARAM: "Atrasadas"; um id: aquela lista.
  activeListId?: string | null;
  // Horário dos Ajustes para o lembrete "no dia anterior" (SPEC-26).
  allDayTime?: string | null;
};

// As listas chegam na ordem da listTasks (#10), já filtradas pela lista ativa. Só o filtro
// "Atrasadas" (#218) é aplicado aqui, com a mesma regra de `dueStatus` do chip: ficam as
// abertas vencidas (data anterior a hoje ou hoje com hora anterior a agora), e as
// concluídas não aparecem. A visão do dia continua com a regra da #150.
export function TaskList({
  open,
  completed,
  today,
  nowTime,
  lists = [],
  listCounts = {},
  activeListId,
  allDayTime = null,
}: TaskListProps) {
  // Ordem manual (SPEC-125): a lista já aparece na ordem nova enquanto o servidor salva;
  // se o salvamento falhar, a transição termina e a ordem recebida volta sozinha.
  const overdueOnly = activeListId === OVERDUE_PARAM;
  const now = { date: today, time: nowTime };
  const [shownOpen, showOpen] = useOptimistic(
    overdueOnly
      ? open.filter(
          (task) =>
            dueStatus(task.dueDate, task.dueTime, now, false) === "overdue",
        )
      : open,
  );
  const [orderError, setOrderError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  // Recria a lista quando o arrasto termina fora dela, desfazendo a ordem que o dnd-kit
  // já tinha mostrado durante o movimento.
  const [dropRound, setDropRound] = useState(0);
  const sizes = groupSizes(shownOpen);

  function handleDragEnd({ operation, canceled }: DragEndEvent) {
    // Esc devolve a tarefa ao lugar; o próprio dnd-kit desfaz o movimento.
    if (canceled) return;
    const { source, target } = operation;
    if (!isSortable(source)) return;
    if (!target || source.group !== source.initialGroup) {
      setDropRound((round) => round + 1);
      return;
    }
    const move = moveWithinGroup(shownOpen, String(source.id), source.index);
    if (!move) return;

    setOrderError(null);
    startTransition(async () => {
      showOpen(move.tasks);
      try {
        const result = await reorderTask(move.input);
        if (!result.ok) setOrderError(REORDER_ERROR);
      } catch {
        setOrderError(REORDER_ERROR);
      }
    });
  }

  // Ordena por data e hora no servidor; a action atualiza a lista quando termina.
  function handleSortByDueTime() {
    setOrderError(null);
    startTransition(async () => {
      try {
        const result = await sortTasksByDueTime();
        if (!result.ok) setOrderError(SORT_ERROR);
      } catch {
        setOrderError(SORT_ERROR);
      }
    });
  }

  return (
    <div className="space-y-8">
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <ListFilter
            lists={lists}
            counts={listCounts}
            activeListId={activeListId}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={handleSortByDueTime}
            >
              <ArrowDownWideNarrow aria-hidden />
              Ordenar por data/hora
            </Button>
            <ListManager lists={lists} activeListId={activeListId} />
          </div>
        </div>

        {/* A key recria o formulário ao trocar de filtro, para a lista padrão acompanhar. */}
        <NewTask
          key={activeListId ?? String(activeListId)}
          lists={lists}
          // "Caixa de entrada" e "Atrasadas" não são listas: a tarefa nasce sem lista.
          defaultListId={
            activeListId === INBOX_PARAM || overdueOnly
              ? null
              : (activeListId ?? null)
          }
          allDayTime={allDayTime}
          overdueOnly={overdueOnly}
          today={today}
          nowTime={nowTime}
        />
      </div>

      <section aria-label="Tarefas abertas" className="space-y-2">
        {orderError && (
          <p role="alert" className="text-sm text-destructive">
            {orderError}
          </p>
        )}
        {shownOpen.length > 0 ? (
          <DragDropProvider sensors={sensors} onDragEnd={handleDragEnd}>
            <ul key={dropRound} className="space-y-2">
              {shownOpen.map((task, index) => {
                const props = {
                  task,
                  today,
                  nowTime,
                  lists,
                  allDayTime,
                };
                // A alça só aparece quando há com quem trocar de lugar na tela.
                if ((sizes.get(groupKey(task)) ?? 0) < 2) {
                  return <TaskItem key={task.id} {...props} />;
                }
                return (
                  <SortableTaskItem
                    key={task.id}
                    index={indexInGroup(shownOpen, index)}
                    {...props}
                  />
                );
              })}
            </ul>
          </DragDropProvider>
        ) : (
          <p className="text-muted-foreground">
            {overdueOnly ? "Nenhuma tarefa atrasada" : "Nenhuma tarefa aberta."}
          </p>
        )}
      </section>

      {!overdueOnly && completed.length > 0 && (
        <div className="space-y-2">
          {/* Fora do <summary>, para clicar não abrir nem fechar a seção (#141). Só com
              uma lista específica no filtro. */}
          {typeof activeListId === "string" && activeListId !== INBOX_PARAM && (
            <ClearCompleted
              key={activeListId}
              listId={activeListId}
              count={completed.length}
            />
          )}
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
                  nowTime={nowTime}
                  lists={lists}
                  allDayTime={allDayTime}
                  showCompletedAt
                />
              ))}
            </ul>
          </details>
        </div>
      )}
    </div>
  );
}

// Posição da tarefa `index` entre as do seu grupo, que é o índice do dnd-kit.
function indexInGroup(tasks: Task[], index: number) {
  const key = groupKey(tasks[index]);
  return tasks.slice(0, index).filter((task) => groupKey(task) === key).length;
}

// Tarefa aberta que pode ser arrastada: o grupo (e o tipo aceito) é o vencimento com a
// prioridade, então ela não entra entre as tarefas de outro dia ou de outra prioridade.
function SortableTaskItem({
  index,
  ...props
}: React.ComponentProps<typeof TaskItem> & { index: number }) {
  const key = groupKey(props.task);
  const { ref, handleRef, isDragging } = useSortable({
    id: props.task.id,
    index,
    group: key,
    type: key,
    accept: key,
  });
  return (
    <TaskItem
      {...props}
      ref={ref}
      isDragging={isDragging}
      handle={<DragHandle title={props.task.title} handleRef={handleRef} />}
    />
  );
}

// Criação (SPEC-92, CA6): a linha cria só com o título, como antes; "Mais detalhes" abre o
// painel "Nova tarefa" com o título já digitado e a lista do filtro ativo. O atalho N (#133)
// abre o mesmo painel, com o título vazio.
const OVERDUE_CREATED_NOTICE =
  "Tarefa adicionada, mas não aparece no filtro Atrasadas.";

function NewTask({
  lists,
  defaultListId,
  allDayTime,
  overdueOnly,
  today,
  nowTime,
}: {
  lists: List[];
  defaultListId: string | null;
  allDayTime: string | null;
  overdueOnly: boolean;
  today: string;
  nowTime: string;
}) {
  const [panelTitle, setPanelTitle] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  // Recria a linha depois de criar pelo painel, para o título levado para lá sair dela.
  const [round, setRound] = useState(0);
  useShortcutRequest("new-task", () => setPanelTitle(""));

  function handleCreated(created: Task) {
    if (!overdueOnly) {
      setNotice(null);
      return;
    }
    const overdue =
      dueStatus(
        created.dueDate,
        created.dueTime,
        { date: today, time: nowTime },
        false,
      ) === "overdue";
    setNotice(overdue ? null : OVERDUE_CREATED_NOTICE);
  }

  return (
    <section aria-label="Nova tarefa">
      <TaskForm
        key={round}
        mode="create"
        lists={lists}
        defaultListId={defaultListId}
        allDayTime={allDayTime}
        onMoreDetails={setPanelTitle}
        onCreated={handleCreated}
      />
      <p
        role="status"
        className="mt-2 text-sm text-muted-foreground empty:hidden"
      >
        {notice}
      </p>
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
          onCreated={handleCreated}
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
