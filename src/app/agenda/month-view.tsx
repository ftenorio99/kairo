import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import {
  formatDayCellLabel,
  formatMonthTitle,
  WEEKDAY_LABELS,
} from "@/lib/agenda/format";
import type { AgendaDay, AgendaItem, MonthAgenda } from "@/lib/agenda/types";
import { addMonths } from "@/lib/agenda/dates";
import { cn } from "@/lib/utils";

import { AgendaViewSwitcher } from "./agenda-view-switcher";
import { dayHref, monthHref } from "./routes";

const NAV_LINK = buttonVariants({ variant: "outline", size: "sm" });

// Itens com título na célula, a partir de 768 px; o resto vira "+N".
export const CELL_ITEMS = 3;

function itemTitle(item: AgendaItem) {
  return item.kind === "event" ? item.event.title : item.task.title;
}

function isCompleted(item: AgendaItem) {
  return item.kind === "task" && item.task.completedAt !== null;
}

function DayCell({
  day,
  month,
  today,
}: {
  day: AgendaDay;
  month: string;
  today: string;
}) {
  const outside = day.date.slice(0, 7) !== month.slice(0, 7);
  const isToday = day.date === today;
  const count = day.items.length;
  const label = formatDayCellLabel(day.date, count, today);
  const hidden = count - CELL_ITEMS;

  return (
    <Link
      href={dayHref(day.date)}
      aria-label={isToday ? `Hoje, ${label}` : label}
      aria-current={isToday ? "date" : undefined}
      data-outside={outside ? "true" : undefined}
      className={cn(
        // Fios só à direita e embaixo de cada célula; a grade tem o de cima e o da esquerda,
        // e nada dobra entre vizinhas (SPEC-93, CA5). Hoje ganha contorno em --rule por
        // dentro, sem mudar o tamanho da célula (CA4).
        "flex h-full min-h-16 min-w-0 flex-col gap-0.5 overflow-hidden border-r border-b p-1.5 text-left hover:bg-accent md:min-h-28",
        outside && "text-muted-foreground opacity-60",
        isToday && "outline-1 -outline-offset-1 outline-rule outline-solid",
      )}
    >
      <span
        className={cn("text-sm font-mono tabular-nums", isToday && "font-bold")}
        data-testid="day-number"
      >
        {Number(day.date.slice(8))}
      </span>

      {/* Telas de 768 px ou mais: até 3 itens e "+N". */}
      <ul className="hidden min-w-0 space-y-0.5 md:block" data-size="wide">
        {day.items.slice(0, CELL_ITEMS).map((item) => (
          <li
            key={item.key}
            className={cn(
              "truncate text-xs",
              isCompleted(item) && "text-muted-foreground line-through",
            )}
          >
            {item.timeLabel && item.timeLabel !== "Dia inteiro" && (
              <span className="font-mono tabular-nums">{item.timeLabel} </span>
            )}
            {itemTitle(item)}
          </li>
        ))}
        {hidden > 0 && (
          <li className="text-xs text-muted-foreground">+{hidden}</li>
        )}
      </ul>

      {/* Telas estreitas: só a quantidade. */}
      {count > 0 && (
        <span
          className="text-xs text-muted-foreground font-mono tabular-nums md:hidden"
          data-size="narrow"
        >
          {count}
        </span>
      )}
    </Link>
  );
}

// Visão do mês (SPEC-52): semanas de segunda a domingo, com os dias vizinhos esmaecidos.
// Cada dia leva à visão do dia, onde as tarefas são concluídas.
export function MonthView({ agenda }: { agenda: MonthAgenda }) {
  const { today, month, days } = agenda;
  // "Ver semana" vai para a semana de hoje quando hoje está no mês; senão, para a do dia 1.
  const focus = today.slice(0, 7) === month.slice(0, 7) ? today : month;
  const weeks = Array.from({ length: days.length / 7 }, (_, index) =>
    days.slice(index * 7, index * 7 + 7),
  );

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">
          {formatMonthTitle(month)}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Navegar entre meses"
            className="flex flex-wrap gap-2"
          >
            <Link href={monthHref(addMonths(month, -1))} className={NAV_LINK}>
              Mês anterior
            </Link>
            <Link href="/mes" className={NAV_LINK}>
              Este mês
            </Link>
            <Link href={monthHref(addMonths(month, 1))} className={NAV_LINK}>
              Próximo mês
            </Link>
          </nav>
          <AgendaViewSwitcher active="month" focusDate={focus} />
        </div>
      </div>

      <div className="space-y-1">
        <div
          aria-hidden="true"
          className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground"
        >
          {WEEKDAY_LABELS.map((weekday) => (
            <span key={weekday}>{weekday}</span>
          ))}
        </div>
        <ol aria-label="Dias do mês" className="border-t border-l">
          {weeks.map((week) => (
            <li key={week[0].date}>
              <ol className="grid grid-cols-7">
                {week.map((day) => (
                  <li key={day.date} className="min-w-0">
                    <DayCell day={day} month={month} today={today} />
                  </li>
                ))}
              </ol>
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
