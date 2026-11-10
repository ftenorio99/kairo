import { cn } from "cn";

import { dueStatus, formatDue } from "@/lib/tasks/format";

type DueChipProps = {
  dueDate: string | null;
  dueTime: string | null;
  today: string;
  completed: boolean;
};

// Chip de vencimento (docs/design.md, "Chips e filtros"; SPEC-92). Hoje e atrasada vão em
// âmbar (`--warning`) e com texto, para a urgência não depender só da cor. A data e a hora
// ficam em mono, como valores de uma tabela.
export function DueChip({ dueDate, dueTime, today, completed }: DueChipProps) {
  const status = dueStatus(dueDate, today, completed);
  if (!status || !dueDate) return null;

  const urgent = status !== "upcoming";
  const dateTime = [dueDate, dueTime].filter(Boolean).join("T");

  return (
    <span
      data-slot="due-chip"
      data-status={status}
      className={cn(
        "inline-flex items-center gap-1 border px-1.5 py-0.5 text-xs font-medium",
        urgent
          ? "border-warning text-warning"
          : "border-border bg-muted text-foreground",
      )}
    >
      {status === "overdue" && <span>Atrasada</span>}
      {status === "today" ? (
        <>
          <span>Hoje</span>
          {dueTime && (
            <time dateTime={dateTime} className="font-mono tabular-nums">
              {dueTime}
            </time>
          )}
        </>
      ) : (
        <time dateTime={dateTime} className="font-mono tabular-nums">
          {formatDue(dueDate, dueTime, today)}
        </time>
      )}
    </span>
  );
}
