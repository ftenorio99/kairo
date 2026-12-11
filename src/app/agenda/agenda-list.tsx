import type { AgendaDay, AgendaItem as Item } from "@/lib/agenda/types";

import { AgendaItem, type AgendaNow } from "./agenda-item";
import type { Editable } from "./event-agenda-item";

export function AgendaList({
  items,
  empty,
  editable,
  now,
  overdue,
}: {
  items: Item[];
  empty: string;
  editable?: Editable;
  // Só na visão do dia: a data e a hora de agora, para o chip "Atrasada" (#150).
  now?: AgendaNow;
  // Seção "Atrasadas" (SPEC-93, CA3).
  overdue?: boolean;
}) {
  if (items.length === 0) {
    return <p className="text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="space-y-2">
      {items.map((item) => (
        <AgendaItem
          key={item.key}
          item={item}
          editable={editable}
          now={now}
          overdue={overdue}
        />
      ))}
    </ul>
  );
}

// "2 de 3 tarefas concluídas"; num dia sem tarefas, nada.
export function Progress({ progress }: { progress: AgendaDay["progress"] }) {
  if (progress.total === 0) return null;
  return (
    <p className="text-sm text-muted-foreground font-mono tabular-nums">
      {progress.completed} de {progress.total}{" "}
      {progress.total === 1 ? "tarefa concluída" : "tarefas concluídas"}
    </p>
  );
}
