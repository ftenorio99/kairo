import { listEventsInRange } from "@/lib/events/service";
import { listOverdueTasks, listTasksInRange } from "@/lib/tasks/service";

import { buildDays } from "./build";
import { addDays, monthGrid, weekStart } from "./dates";
import type { DayAgenda, MonthAgenda, WeekAgenda } from "./types";

// Serviço da agenda: recebe o userId e o "hoje" já calculado, e não conhece sessão
// (docs/adr/0004-padrao-de-dados-e-mutacoes.md). As datas chegam já validadas.

type Input = { date: string; today: string };

// O dia leva também a hora de agora, do mesmo instante que `today` (#150).
export async function getDayAgenda(
  userId: string,
  { date, today, nowTime }: Input & { nowTime: string },
): Promise<DayAgenda> {
  const [events, tasks, overdue] = await Promise.all([
    listEventsInRange(userId, date, date),
    listTasksInRange(userId, date, date),
    // As atrasadas só aparecem no dia de hoje (triagem da #17).
    date === today ? listOverdueTasks(userId, today) : Promise.resolve([]),
  ]);

  const [day] = buildDays(date, date, events, tasks);
  return { today, nowTime, day, overdue };
}

export async function getWeekAgenda(
  userId: string,
  { date, today }: Input,
): Promise<WeekAgenda> {
  const start = weekStart(date);
  const end = addDays(start, 6);
  const [events, tasks] = await Promise.all([
    listEventsInRange(userId, start, end),
    listTasksInRange(userId, start, end),
  ]);

  return { today, start, days: buildDays(start, end, events, tasks) };
}

// Mês (SPEC-52): as semanas completas que contêm o mês, com a mesma regra de dia da
// semana, inclusive as ocorrências das séries (SPEC-49). Sem as atrasadas.
export async function getMonthAgenda(
  userId: string,
  { date, today }: Input,
): Promise<MonthAgenda> {
  const { month, start, end } = monthGrid(date);
  const [events, tasks] = await Promise.all([
    listEventsInRange(userId, start, end),
    listTasksInRange(userId, start, end),
  ]);

  return { today, month, start, days: buildDays(start, end, events, tasks) };
}
