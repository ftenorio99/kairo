import { cn } from "cn";

import { dueStatus, formatDue } from "@/lib/tasks/format";

type DueChipProps = {
  dueDate: string | null;
  dueTime: string | null;
  today: string;
  nowTime: string;
  completed: boolean;
  // Só o texto "Vencida", e nada nas outras situações: nos itens do dia da agenda, a data
  // e a hora já aparecem na tela (SPEC-149).
  overdueLabelOnly?: boolean;
};

// Chip de vencimento (docs/design.md, "Chips e filtros"; SPEC-92). Hoje e vencida vão em
// âmbar (`--warning`) e com texto, para a urgência não depender só da cor. A data e a hora
// ficam em mono, como valores de uma tabela.
export function DueChip({
  dueDate,
  dueTime,
  today,
  nowTime,
  completed,
  overdueLabelOnly = false,
}: DueChipProps) {
  const status = dueStatus(dueDate, dueTime, today, nowTime, completed);
  if (!status || !dueDate) return null;
  if (overdueLabelOnly && status !== "overdue") return null;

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
      {status === "overdue" && <span>Vencida</span>}
      {overdueLabelOnly ? null : status === "today" ? (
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
