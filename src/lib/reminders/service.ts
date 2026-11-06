import { and, eq, inArray, isNull, sql } from "drizzle-orm";

import { getDb, type Database } from "@/db";
import { reminder, userPreference } from "@/db/schema";

import { DAY_BEFORE } from "./options";
import type { ReminderTarget, ReminderValue } from "./types";

// Camada de serviço dos lembretes e das preferências (SPEC-26, ADR 0011): recebe o userId e
// não conhece sessão (ADR 0004). Os serviços de evento e de tarefa chamam setItemReminders
// dentro da própria transação.

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
export type Executor = Database | Transaction;

type ReminderRow = typeof reminder.$inferSelect;

function toValue(offsetMinutes: number | null): ReminderValue {
  return offsetMinutes === null ? DAY_BEFORE : offsetMinutes;
}

function toOffset(value: ReminderValue): number | null {
  return value === DAY_BEFORE ? null : value;
}

function targetColumn(kind: ReminderTarget["kind"]) {
  return kind === "event" ? reminder.eventId : reminder.taskId;
}

// Ordem em que disparam: a maior antecedência primeiro; o "no dia anterior" antes de todos.
function byFiring(a: ReminderRow, b: ReminderRow) {
  const offset = (row: ReminderRow) => row.offsetMinutes ?? Infinity;
  return offset(b) - offset(a) || a.createdAt.getTime() - b.createdAt.getTime();
}

function activeRows(db: Executor, userId: string, target: ReminderTarget) {
  return db
    .select()
    .from(reminder)
    .where(
      and(
        eq(reminder.userId, userId),
        eq(targetColumn(target.kind), target.id),
        isNull(reminder.deletedAt),
      ),
    );
}

// Grava os lembretes do item por diferença: mantém as linhas com a mesma antecedência (o
// mesmo id, para a trava do log continuar valendo), faz a exclusão lógica das outras e
// insere as novas.
export async function setItemReminders(
  db: Executor,
  userId: string,
  target: ReminderTarget,
  values: ReminderValue[],
): Promise<ReminderValue[]> {
  const rows = await activeRows(db, userId, target);
  const wanted = values.map(toOffset);

  const kept: ReminderRow[] = [];
  const removed: string[] = [];
  for (const row of rows) {
    const index = wanted.indexOf(row.offsetMinutes);
    if (index === -1) {
      removed.push(row.id);
    } else {
      kept.push(row);
      wanted.splice(index, 1);
    }
  }

  if (removed.length > 0) {
    await db
      .update(reminder)
      .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
      .where(inArray(reminder.id, removed));
  }

  const inserted =
    wanted.length > 0
      ? await db
          .insert(reminder)
          .values(
            wanted.map((offsetMinutes) => ({
              userId,
              offsetMinutes,
              eventId: target.kind === "event" ? target.id : null,
              taskId: target.kind === "task" ? target.id : null,
            })),
          )
          .returning()
      : [];

  return [...kept, ...inserted]
    .sort(byFiring)
    .map((row) => toValue(row.offsetMinutes));
}

// Lembretes ativos de vários itens do mesmo tipo, em uma consulta. Itens sem lembrete
// ficam fora do mapa.
export async function loadReminders(
  db: Executor,
  kind: ReminderTarget["kind"],
  ids: string[],
): Promise<Map<string, ReminderValue[]>> {
  const result = new Map<string, ReminderValue[]>();
  if (ids.length === 0) return result;

  const column = targetColumn(kind);
  const rows = await db
    .select()
    .from(reminder)
    .where(and(inArray(column, ids), isNull(reminder.deletedAt)));

  for (const row of rows.sort(byFiring)) {
    const id = (kind === "event" ? row.eventId : row.taskId)!;
    result.set(id, [...(result.get(id) ?? []), toValue(row.offsetMinutes)]);
  }
  return result;
}

export async function listItemReminders(
  userId: string,
  target: ReminderTarget,
): Promise<ReminderValue[]> {
  const rows = await activeRows(getDb(), userId, target);
  return rows.sort(byFiring).map((row) => toValue(row.offsetMinutes));
}

// "HH:MM" do lembrete "no dia anterior", ou null se o usuário não escolheu.
export async function getAllDayReminderTime(
  userId: string,
): Promise<string | null> {
  const [row] = await getDb()
    .select({ time: userPreference.allDayReminderTime })
    .from(userPreference)
    .where(eq(userPreference.userId, userId));
  return row?.time ? row.time.slice(0, 5) : null;
}

export async function setAllDayReminderTime(
  userId: string,
  time: string | null,
): Promise<string | null> {
  const [row] = await getDb()
    .insert(userPreference)
    .values({ userId, allDayReminderTime: time })
    .onConflictDoUpdate({
      target: userPreference.userId,
      set: { allDayReminderTime: time, updatedAt: sql`now()` },
    })
    .returning({ time: userPreference.allDayReminderTime });
  return row.time ? row.time.slice(0, 5) : null;
}
