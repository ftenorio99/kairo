import type { AgendaDay, AgendaItem as Item } from "@/lib/agenda/types";

import { AgendaItem } from "./agenda-item";

export function AgendaList({ items, empty }: { items: Item[]; empty: string }) {
  if (items.length === 0) {
    return <p className="text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <AgendaItem key={item.key} item={item} />
      ))}
    </ul>
  );
}

// "2 de 3 tarefas concluídas"; num dia sem tarefas, nada.
export function Progress({ progress }: { progress: AgendaDay["progress"] }) {
  if (progress.total === 0) return null;
  return (
    <p className="text-sm text-muted-foreground tabular-nums">
      {progress.completed} de {progress.total}{" "}
      {progress.total === 1 ? "tarefa concluída" : "tarefas concluídas"}
    </p>
  );
}
