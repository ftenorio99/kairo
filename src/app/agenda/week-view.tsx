import { cn } from "cn";
import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { addDays } from "@/lib/agenda/dates";
import { formatWeekTitle } from "@/lib/agenda/format";
import type { WeekAgenda } from "@/lib/agenda/types";
import { formatDue } from "@/lib/tasks/format";

import { AgendaList, Progress } from "./agenda-list";
import { AgendaViewSwitcher } from "./agenda-view-switcher";
import { dayHref, weekHref } from "./routes";

const NAV_LINK = buttonVariants({ variant: "outline", size: "sm" });

// Visão da semana (SPEC-17): segunda a domingo, um bloco por dia, sem as atrasadas.
export function WeekView({ agenda }: { agenda: WeekAgenda }) {
  const { today, start, days } = agenda;
  const end = addDays(start, 6);
  // "Ver dia" vai para hoje quando hoje está na semana; senão, para a segunda.
  const focus = today >= start && today <= end ? today : start;

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">
          {formatWeekTitle(start, today)}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav
            aria-label="Navegar entre semanas"
            className="flex flex-wrap gap-2"
          >
            <Link href={weekHref(addDays(start, -7))} className={NAV_LINK}>
              Semana anterior
            </Link>
            <Link href="/semana" className={NAV_LINK}>
              Esta semana
            </Link>
            <Link href={weekHref(addDays(start, 7))} className={NAV_LINK}>
              Próxima semana
            </Link>
          </nav>
          <AgendaViewSwitcher active="week" focusDate={focus} />
        </div>
      </div>

      {days.map((day) => {
        const label = formatDue(day.date, null, today)!;
        const empty = day.items.length === 0;
        return (
          <section
            key={day.date}
            aria-label={label}
            // Hoje ganha o fio em --rule à esquerda (SPEC-93, CA4). Dias vazios ficam mais
            // compactos para reduzir a rolagem vertical (SPEC-114, CA5).
            className={cn(
              "border-t",
              empty ? "space-y-1 pt-3" : "space-y-2 pt-4",
              day.date === today && "border-l border-l-rule pl-3",
            )}
          >
            <h3 className="font-medium">
              <Link
                href={dayHref(day.date)}
                className="underline-offset-4 hover:underline"
              >
                {label}
              </Link>
              {day.date === today && (
                <span className="ml-2 text-sm text-muted-foreground">Hoje</span>
              )}
            </h3>
            <Progress progress={day.progress} />
            {empty ? (
              <p className="text-xs text-muted-foreground">Nada.</p>
            ) : (
              <AgendaList items={day.items} empty="" />
            )}
          </section>
        );
      })}
    </div>
  );
}
