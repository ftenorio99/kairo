import { and, eq, gte, isNull, lt, lte, sql } from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import { event } from "@/db/schema";
import { reminderScheduleError } from "@/lib/reminders/schema";
import {
  loadReminders,
  setItemReminders,
  type Executor,
} from "@/lib/reminders/service";
import type { ReminderValue } from "@/lib/reminders/types";

import type { CreateEventInput, EventPeriod } from "./schema";
import type { CalendarEvent } from "./types";

// Camada de serviço dos eventos: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelos não excluídos; toda escrita renova updated_at.
// As funções que buscam um evento devolvem null quando ele não existe, é de outro usuário ou foi excluído.

type EventRow = typeof event.$inferSelect;

// O Postgres devolve "HH:MM:SS"; as telas usam "HH:MM".
function shortTime(value: string | null) {
  return value ? value.slice(0, 5) : null;
}

function toEvent(
  row: EventRow,
  reminders: ReminderValue[] = [],
): CalendarEvent {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    location: row.location,
    allDay: row.startTime === null,
    startDate: row.startDate,
    startTime: shortTime(row.startTime),
    endDate: row.endDate,
    endTime: shortTime(row.endTime),
    reminders,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

// Dia inteiro grava as horas como null, mesmo que alguém chame o serviço sem o zod.
function columns(input: CreateEventInput) {
  return {
    title: input.title,
    description: input.description ?? null,
    location: input.location ?? null,
    startDate: input.startDate,
    startTime: input.allDay ? null : input.startTime,
    endDate: input.endDate,
    endTime: input.allDay ? null : input.endTime,
  };
}

function activeEvent(userId: string, id: string) {
  return and(
    eq(event.id, id),
    eq(event.userId, userId),
    isNull(event.deletedAt),
  );
}

async function updateActive(
  db: Executor,
  userId: string,
  id: string,
  values: PgUpdateSetSource<typeof event>,
) {
  const [row] = await db
    .update(event)
    .set({ ...values, updatedAt: sql`now()` })
    .where(activeEvent(userId, id))
    .returning();
  return row ?? null;
}

// Junta os lembretes ativos aos eventos, em uma consulta só.
async function withReminders(
  db: Executor,
  rows: EventRow[],
): Promise<CalendarEvent[]> {
  const reminders = await loadReminders(
    db,
    "event",
    rows.map((row) => row.id),
  );
  return rows.map((row) => toEvent(row, reminders.get(row.id) ?? []));
}

// Grava os lembretes pedidos ou, sem pedido, mantém só os que ainda combinam com o horário
// do evento (um evento que virou dia inteiro perde as antecedências).
async function saveReminders(
  db: Executor,
  userId: string,
  row: EventRow,
  requested: ReminderValue[] | undefined,
) {
  const timed = row.startTime !== null;
  const current =
    requested ??
    ((await loadReminders(db, "event", [row.id])).get(row.id) ?? []).filter(
      (value) =>
        reminderScheduleError([value], { hasDate: true, timed }) === null,
    );
  return setItemReminders(db, userId, { kind: "event", id: row.id }, current);
}

export async function createEvent(
  userId: string,
  input: CreateEventInput,
): Promise<CalendarEvent> {
  return getDb().transaction(async (tx) => {
    const [row] = await tx
      .insert(event)
      .values({ userId, ...columns(input) })
      .returning();
    const reminders = await setItemReminders(
      tx,
      userId,
      { kind: "event", id: row.id },
      input.reminders ?? [],
    );
    return toEvent(row, reminders);
  });
}

// Próximos: terminam hoje ou depois, inclusive os de vários dias em andamento.
// Passados: terminaram antes de hoje. `today` é "AAAA-MM-DD" em America/Sao_Paulo.
export async function listEvents(
  userId: string,
  { period, today }: { period: EventPeriod; today: string },
): Promise<CalendarEvent[]> {
  const owned = and(eq(event.userId, userId), isNull(event.deletedAt));

  const rows =
    period === "past"
      ? await getDb()
          .select()
          .from(event)
          .where(and(owned, lt(event.endDate, today)))
          .orderBy(
            sql`${event.startDate} desc`,
            sql`${event.startTime} desc nulls last`,
            sql`${event.createdAt} desc`,
          )
      : await getDb()
          .select()
          .from(event)
          .where(and(owned, gte(event.endDate, today)))
          .orderBy(
            sql`${event.startDate} asc`,
            sql`${event.startTime} asc nulls first`,
            sql`${event.createdAt} asc`,
          );

  return withReminders(getDb(), rows);
}

// Eventos que ocupam algum dia entre `from` e `to`, inclusive: começam até `to` e
// terminam a partir de `from` (sobreposição do ADR 0006). Usado pela agenda (SPEC-17).
export async function listEventsInRange(
  userId: string,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const rows = await getDb()
    .select()
    .from(event)
    .where(
      and(
        eq(event.userId, userId),
        isNull(event.deletedAt),
        lte(event.startDate, to),
        gte(event.endDate, from),
      ),
    )
    .orderBy(
      sql`${event.startDate} asc`,
      sql`${event.startTime} asc nulls first`,
      sql`${event.createdAt} asc`,
    );
  return withReminders(getDb(), rows);
}

export function updateEvent(
  userId: string,
  id: string,
  input: CreateEventInput,
): Promise<CalendarEvent | null> {
  return getDb().transaction(async (tx) => {
    const row = await updateActive(tx, userId, id, columns(input));
    if (!row) return null;
    const reminders = await saveReminders(tx, userId, row, input.reminders);
    return toEvent(row, reminders);
  });
}

// O evento excluído deixa de disparar os lembretes, que ficam no banco com ele (ADR 0004).
export async function deleteEvent(
  userId: string,
  id: string,
): Promise<CalendarEvent | null> {
  const db = getDb();
  const row = await updateActive(db, userId, id, { deletedAt: sql`now()` });
  if (!row) return null;
  const [deleted] = await withReminders(db, [row]);
  return deleted;
}
