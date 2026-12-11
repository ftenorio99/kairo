"use server";

import { requireSession } from "@/lib/auth/session";
import { parseDay } from "@/lib/agenda/dates";
import * as service from "@/lib/agenda/service";
import type { DayAgenda, MonthAgenda, WeekAgenda } from "@/lib/agenda/types";
import { nowInSaoPaulo, todayInSaoPaulo } from "@/lib/tasks/format";
import type { ActionResult } from "@/lib/tasks/types";

// Leituras da agenda (docs/adr/0004-padrao-de-dados-e-mutacoes.md): exigem a sessão antes
// de tudo (ADR 0003) e calculam "hoje" uma vez, em America/Sao_Paulo, devolvendo-o junto
// para o filtro e os títulos usarem o mesmo dia. Uma data inválida vale como hoje. O dia
// leva também a hora de agora, tirada do mesmo instante que o "hoje" (#150).

export async function getDayAgenda(
  input: { date?: string } = {},
): Promise<ActionResult<DayAgenda>> {
  const session = await requireSession();
  const now = nowInSaoPaulo();

  return {
    ok: true,
    data: await service.getDayAgenda(session.user.id, {
      date: parseDay(input.date, now.date),
      today: now.date,
      nowTime: now.time,
    }),
  };
}

export async function getWeekAgenda(
  input: { date?: string } = {},
): Promise<ActionResult<WeekAgenda>> {
  const session = await requireSession();
  const today = todayInSaoPaulo();

  return {
    ok: true,
    data: await service.getWeekAgenda(session.user.id, {
      date: parseDay(input.date, today),
      today,
    }),
  };
}

export async function getMonthAgenda(
  input: { date?: string } = {},
): Promise<ActionResult<MonthAgenda>> {
  const session = await requireSession();
  const today = todayInSaoPaulo();

  return {
    ok: true,
    data: await service.getMonthAgenda(session.user.id, {
      date: parseDay(input.date, today),
      today,
    }),
  };
}
