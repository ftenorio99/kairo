import { sql } from "drizzle-orm";

import { getDb } from "@/db";
import { aiUsage } from "@/db/schema";

// Teto de custo da IA (F14, SPEC-74, ADR 0017 e 0025): US$ 1 por mês do calendário em
// America/Sao_Paulo, para o servidor todo.

export const MONTHLY_CAP_USD = 1;

// Custo registrado quando a resposta não traz a contagem de tokens: acima do custo real de uma
// frase curta, para o teto nunca ficar por baixo.
export const FALLBACK_COST_USD = 0.01;

export async function recordUsage(costUsd: number, now: Date = new Date()) {
  await getDb()
    .insert(aiUsage)
    .values({ costUsd: costUsd.toFixed(8), createdAt: now });
}

// Soma das linhas do mês de `now` em São Paulo, da 00:00 do dia 1 até antes do dia 1 do mês
// seguinte. O Postgres faz a conta do fuso, então um horário de verão não desloca o mês.
export async function monthlySpend(now: Date = new Date()): Promise<number> {
  const instant = now.toISOString();
  const monthStart = sql`date_trunc('month', ${instant}::timestamptz at time zone 'America/Sao_Paulo')`;
  const rows = await getDb().execute<{ total: string }>(sql`
    select coalesce(sum(${aiUsage.costUsd}), 0)::text as total
    from ${aiUsage}
    where ${aiUsage.createdAt} >= (${monthStart} at time zone 'America/Sao_Paulo')
      and ${aiUsage.createdAt} < ((${monthStart} + interval '1 month') at time zone 'America/Sao_Paulo')
  `);
  return Number(rows[0]?.total ?? 0);
}

export async function capReached(now: Date = new Date()): Promise<boolean> {
  return (await monthlySpend(now)) >= MONTHLY_CAP_USD;
}
