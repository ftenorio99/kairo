import type { ReorderTaskInput } from "@/lib/tasks/schema";
import type { Task } from "@/lib/tasks/types";

// Ordem manual de /tarefas (SPEC-125): as abertas com o mesmo vencimento e a mesma
// prioridade (#175) formam um grupo de arrasto; as sem data contam como um vencimento. Só se
// arrasta dentro do grupo.

const NO_DATE = "sem-data";

type Grouped = Pick<Task, "dueDate" | "priority">;

export function groupKey(task: Grouped): string {
  return `${task.dueDate ?? NO_DATE}:${task.priority}`;
}

// Quantas tarefas de cada grupo estão na tela: a alça só aparece em grupo com 2 ou mais.
export function groupSizes(tasks: Grouped[]) {
  const sizes = new Map<string, number>();
  for (const task of tasks) {
    const key = groupKey(task);
    sizes.set(key, (sizes.get(key) ?? 0) + 1);
  }
  return sizes;
}

// Leva a tarefa `id` para o índice `toIndex` do seu grupo visível. Devolve a lista na ordem
// nova e o pedido ao servidor: depois da tarefa que ficou logo acima ou, no topo, antes da
// que ficou logo abaixo. null quando nada muda (mesma posição, tarefa ou índice inválidos).
export function moveWithinGroup(
  tasks: Task[],
  id: string,
  toIndex: number,
): { tasks: Task[]; input: ReorderTaskInput } | null {
  const moving = tasks.find((task) => task.id === id);
  if (!moving) return null;

  const key = groupKey(moving);
  const group = tasks.filter((task) => groupKey(task) === key);
  const fromIndex = group.indexOf(moving);
  if (toIndex === fromIndex || toIndex < 0 || toIndex >= group.length) {
    return null;
  }

  const reordered = group.filter((task) => task !== moving);
  reordered.splice(toIndex, 0, moving);

  const input: ReorderTaskInput =
    toIndex > 0
      ? { id, targetId: reordered[toIndex - 1].id, placement: "after" }
      : { id, targetId: reordered[1].id, placement: "before" };

  // As tarefas do grupo ocupam os mesmos lugares da lista, na ordem nova.
  let next = 0;
  const result = tasks.map((task) =>
    groupKey(task) === key ? reordered[next++] : task,
  );
  return { tasks: result, input };
}
