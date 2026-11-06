import { and, eq, gte, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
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

import {
  expandOccurrences,
  lastOccurrence,
  nextOccurrence,
} from "./recurrence";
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
    repeat: row.repeat,
    repeatUntil: row.repeatUntil,
    occurrenceDate: row.startDate,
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
    repeat: input.repeat ?? null,
    repeatUntil: input.repeat ? (input.repeatUntil ?? null) : null,
  };
}

// Ordem da agenda e da lista: data da ocorrência, sem hora antes de com hora, e a criação.
function byOccurrence(a: CalendarEvent, b: CalendarEvent) {
  return (
    a.occurrenceDate.localeCompare(b.occurrenceDate) ||
    (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
    a.createdAt.getTime() - b.createdAt.getTime()
  );
}

// Séries que podem ter ocorrência terminando em `from` ou depois: sem fim, ou com a última
// ocorrência possível (repeat_until + duração) a partir de `from` (ADR 0012).
function seriesEndingFrom(from: string) {
  return and(
    isNotNull(event.repeat),
    or(
      isNull(event.repeatUntil),
      sql`${event.repeatUntil} + (${event.endDate} - ${event.startDate}) >= ${from}::date`,
    ),
  );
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
// Uma série aparece uma vez, com as datas originais (as do formulário) e occurrenceDate na
// próxima ocorrência; sem próxima, vai para Passados com a última (SPEC-49).
export async function listEvents(
  userId: string,
  { period, today }: { period: EventPeriod; today: string },
): Promise<CalendarEvent[]> {
  const owned = and(eq(event.userId, userId), isNull(event.deletedAt));

  const rows = await getDb()
    .select()
    .from(event)
    .where(
      and(
        owned,
        period === "past"
          ? or(
              and(isNull(event.repeat), lt(event.endDate, today)),
              isNotNull(event.repeatUntil),
            )
          : or(
              and(isNull(event.repeat), gte(event.endDate, today)),
              seriesEndingFrom(today),
            ),
      ),
    );

  const events = (await withReminders(getDb(), rows)).flatMap((item) => {
    if (!item.repeat) return [item];
    const next = nextOccurrence(item, today);
    if (period === "upcoming")
      return next ? [{ ...item, occurrenceDate: next.occurrenceDate }] : [];
    if (next) return [];
    const last = lastOccurrence(item);
    return last ? [{ ...item, occurrenceDate: last.occurrenceDate }] : [];
  });

  events.sort(byOccurrence);
  if (period === "past") events.reverse();
  return events;
}

// Eventos que ocupam algum dia entre `from` e `to`, inclusive: começam até `to` e
// terminam a partir de `from` (sobreposição do ADR 0006). Usado pela agenda (SPEC-17).
// As séries voltam como uma entrada por ocorrência no intervalo (SPEC-49).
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
        or(
          and(isNull(event.repeat), gte(event.endDate, from)),
          seriesEndingFrom(from),
        ),
      ),
    );

  const events = (await withReminders(getDb(), rows)).flatMap((item) =>
    expandOccurrences(item, from, to),
  );
  return events.sort(byOccurrence);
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
