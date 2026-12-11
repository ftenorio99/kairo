import Link from "next/link";

import { buttonVariants } from "@/components/ui/button";
import { addDays } from "@/lib/agenda/dates";
import { formatDayTitle } from "@/lib/agenda/format";
import type { AgendaItem, DayAgenda } from "@/lib/agenda/types";

import { AgendaList, Progress } from "./agenda-list";
import { AgendaViewSwitcher } from "./agenda-view-switcher";
import { dayHref } from "./routes";

const NAV_LINK = buttonVariants({ variant: "outline", size: "sm" });

// Visão do dia (SPEC-17): título, navegação, progresso, atrasadas (só em hoje) e a lista.
// Os eventos da lista do dia podem ser editados e excluídos (SPEC-50); `allDayTime` é o
// horário dos Ajustes para o lembrete "no dia anterior".
export function DayView({
  agenda,
  allDayTime = null,
  nowTime = "00:00",
}: {
  agenda: DayAgenda;
  // Hora atual ("HH:MM"), para marcar as tarefas de hoje que já venceram (#151).
  nowTime?: string;
  allDayTime?: string | null;
}) {
  const { today, day, overdue } = agenda;

  // As atrasadas mostram a data do vencimento no chip "Vencida", como em /tarefas
  // (SPEC-93, CA3); a coluna de horário fica vazia.
  const overdueItems: AgendaItem[] = overdue.map((task) => ({
    kind: "task",
    key: `overdue:${task.id}`,
    task,
    timeLabel: null,
  }));

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <h1 className="text-3xl font-extrabold tracking-[-0.025em]">
          {formatDayTitle(day.date, today)}
        </h1>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <nav aria-label="Navegar entre dias" className="flex flex-wrap gap-2">
            <Link href={dayHref(addDays(day.date, -1))} className={NAV_LINK}>
              Dia anterior
            </Link>
            <Link href="/" className={NAV_LINK}>
              Hoje
            </Link>
            <Link href={dayHref(addDays(day.date, 1))} className={NAV_LINK}>
              Próximo dia
            </Link>
          </nav>
          <AgendaViewSwitcher active="day" focusDate={day.date} />
        </div>
        <Progress progress={day.progress} />
      </div>

      {overdueItems.length > 0 && (
        <section aria-label="Atrasadas" className="space-y-2">
          <h3 className="font-medium">Atrasadas ({overdueItems.length})</h3>
          <AgendaList items={overdueItems} empty="" overdueToday={today} />
        </section>
      )}

      <section aria-label="Itens do dia">
        <AgendaList
          items={day.items}
          empty="Nada para este dia."
          editable={{ today, allDayTime }}
          now={{ today, time: nowTime }}
        />
      </section>
    </div>
  );
}
