import { listEventsInRange } from "@/lib/events/service";
import {
  countTasksCompletedBetween,
  countTasksCompletedOn,
  listOverdueTasks,
  listTasksInRange,
} from "@/lib/tasks/service";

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
  const isToday = date === today;
  const [events, tasks, overdue, completedToday, completedThisWeek] =
    await Promise.all([
      listEventsInRange(userId, date, date),
      listTasksInRange(userId, date, date),
      // As atrasadas só aparecem no dia de hoje (triagem da #17).
      isToday ? listOverdueTasks(userId, today) : Promise.resolve([]),
      // As concluídas hoje também (#158): fora de hoje, nem roda a contagem.
      isToday ? countTasksCompletedOn(userId, today) : Promise.resolve(0),
      // E as da semana de hoje, de domingo a sábado (#187, #231).
      isToday
        ? countTasksCompletedBetween(
            userId,
            weekStart(today),
            addDays(weekStart(today), 7),
          )
        : Promise.resolve(0),
    ]);

  const [day] = buildDays(date, date, events, tasks);
  return { today, nowTime, day, overdue, completedToday, completedThisWeek };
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

  return {
    today,
    focusDate: date,
    start,
    days: buildDays(start, end, events, tasks),
  };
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

  return {
    today,
    focusDate: date,
    month,
    start,
    days: buildDays(start, end, events, tasks),
  };
}
