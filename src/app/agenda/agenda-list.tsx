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

// "3 concluídas hoje", só na visão do dia de hoje (#158); com 0, nada. Fica fora do
// Progress porque ele some num dia sem tarefas com vencimento e também serve à semana.
export function CompletedToday({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="text-sm text-muted-foreground font-mono tabular-nums">
      {count} {count === 1 ? "concluída hoje" : "concluídas hoje"}
    </p>
  );
}

// "7 concluídas nesta semana" ou "Nenhuma concluída nesta semana" (#186): a semana de hoje,
// de segunda a domingo. Aparece sempre na visão de hoje, inclusive com 0.
export function CompletedThisWeek({ count }: { count: number }) {
  return (
    <p className="text-sm text-muted-foreground font-mono tabular-nums">
      {count === 0
        ? "Nenhuma concluída nesta semana"
        : `${count} ${count === 1 ? "concluída" : "concluídas"} nesta semana`}
    </p>
  );
}
