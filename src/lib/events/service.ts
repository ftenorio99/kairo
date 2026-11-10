import {
  and,
  asc,
  eq,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  lt,
  lte,
  notInArray,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { PgUpdateSetSource } from "drizzle-orm/pg-core";

import { getDb } from "@/db";
import { event, eventException } from "@/db/schema";
import type { ApiEvent } from "@/lib/api/types";
import { addDays } from "@/lib/agenda/dates";
import { reminderScheduleError } from "@/lib/reminders/schema";
import { matches } from "@/lib/search/normalize";
import {
  loadReminders,
  setItemReminders,
  type Executor,
} from "@/lib/reminders/service";
import type { ReminderValue } from "@/lib/reminders/types";

import {
  expandOccurrences,
  isOccurrence,
  lastOccurrence,
  nextOccurrence,
} from "./recurrence";
import type {
  CreateEventInput,
  DeleteOccurrenceInput,
  EventPeriod,
  UpdateOccurrenceFollowingInput,
  UpdateOccurrenceThisInput,
} from "./schema";
import type { CalendarEvent, EventException } from "./types";

// Camada de serviço dos eventos: recebe o userId e não conhece sessão (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
// Toda consulta filtra pelo dono e pelos não excluídos; toda escrita renova updated_at.
// As funções que buscam um evento devolvem null quando ele não existe, é de outro usuário ou foi excluído.

type EventRow = typeof event.$inferSelect;
type ExceptionRow = typeof eventException.$inferSelect;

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

function toException(row: ExceptionRow): EventException {
  return {
    occurrenceDate: row.occurrenceDate,
    cancelled: row.cancelled,
    title: row.title,
    description: row.description,
    location: row.location,
    allDay: row.startTime === null,
    startDate: row.startDate,
    startTime: shortTime(row.startTime),
    endDate: row.endDate,
    endTime: shortTime(row.endTime),
    updatedAt: row.updatedAt,
  };
}

// Exceções ativas das séries, por id da série (SPEC-50, ADR 0013).
export async function loadExceptions(
  db: Executor,
  eventIds: string[],
): Promise<Map<string, EventException[]>> {
  const result = new Map<string, EventException[]>();
  if (eventIds.length === 0) return result;
  const rows = await db
    .select()
    .from(eventException)
    .where(
      and(
        inArray(eventException.eventId, eventIds),
        isNull(eventException.deletedAt),
      ),
    );
  for (const row of rows) {
    result.set(row.eventId, [
      ...(result.get(row.eventId) ?? []),
      toException(row),
    ]);
  }
  return result;
}

// Séries ativas do usuário com uma ocorrência editada cujas datas ocupam o intervalo, além
// das `known`: a ocorrência pode ter sido movida para longe da data original (SPEC-50).
export async function seriesWithEditedInRange(
  db: Executor,
  userId: string,
  from: string,
  to: string,
  known: string[],
): Promise<EventRow[]> {
  const rows = await db
    .selectDistinct({ event })
    .from(eventException)
    .innerJoin(event, eq(eventException.eventId, event.id))
    .where(
      and(
        eq(eventException.userId, userId),
        isNull(eventException.deletedAt),
        eq(eventException.cancelled, false),
        lte(eventException.startDate, to),
        gte(eventException.endDate, from),
        eq(event.userId, userId),
        isNull(event.deletedAt),
        isNotNull(event.repeat),
        known.length > 0 ? notInArray(event.id, known) : undefined,
      ),
    );
  return rows.map((row) => row.event);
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
  return eventsInPeriod(userId, { period, today });
}

// Busca (SPEC-72): eventos do usuário com o texto, já normalizado por normalizeSearch, no
// título ou na descrição (o local não conta), divididos em próximos e passados pela mesma
// regra de /eventos. Uma série recorrente aparece uma vez, pelo texto da série.
export async function searchEvents(
  userId: string,
  { query, today }: { query: string; today: string },
): Promise<{ upcoming: CalendarEvent[]; past: CalendarEvent[] }> {
  const match = or(
    matches(event.title, query),
    matches(event.description, query),
  );
  const [upcoming, past] = await Promise.all([
    eventsInPeriod(userId, { period: "upcoming", today, where: match }),
    eventsInPeriod(userId, { period: "past", today, where: match }),
  ]);
  return { upcoming, past };
}

// Próximos ou passados de /eventos, com um filtro a mais opcional (a busca).
async function eventsInPeriod(
  userId: string,
  { period, today, where }: { period: EventPeriod; today: string; where?: SQL },
): Promise<CalendarEvent[]> {
  const owned = and(eq(event.userId, userId), isNull(event.deletedAt), where);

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

  const exceptions = await loadExceptions(
    getDb(),
    rows.filter((row) => row.repeat).map((row) => row.id),
  );
  const events = (await withReminders(getDb(), rows)).flatMap((item) => {
    if (!item.repeat) return [item];
    // As datas canceladas não contam como próxima nem como última (SPEC-50, CA11).
    const own = exceptions.get(item.id) ?? [];
    const next = nextOccurrence(item, today, own);
    if (period === "upcoming")
      return next ? [{ ...item, occurrenceDate: next.occurrenceDate }] : [];
    if (next) return [];
    const last = lastOccurrence(item, own);
    return last ? [{ ...item, occurrenceDate: last.occurrenceDate }] : [];
  });

  events.sort(byOccurrence);
  if (period === "past") events.reverse();
  return events;
}

// Linhas dos eventos ativos do usuário que podem ocupar algum dia entre `from` e `to`:
// eventos comuns que ocupam o intervalo, séries com ocorrência possível nele e séries com
// uma ocorrência editada movida para ele (SPEC-50).
async function eventRowsInRange(
  db: Executor,
  userId: string,
  from: string,
  to: string,
): Promise<EventRow[]> {
  const ruled = await db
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
  const moved = await seriesWithEditedInRange(
    db,
    userId,
    from,
    to,
    ruled.map((row) => row.id),
  );
  return [...ruled, ...moved];
}

function seriesIds(rows: EventRow[]) {
  return rows.filter((row) => row.repeat).map((row) => row.id);
}

// Eventos que ocupam algum dia entre `from` e `to`, inclusive: começam até `to` e
// terminam a partir de `from` (sobreposição do ADR 0006). Usado pela agenda (SPEC-17).
// As séries voltam como uma entrada por ocorrência no intervalo (SPEC-49), com as exceções
// aplicadas, inclusive as ocorrências editadas que foram movidas para o intervalo (SPEC-50).
export async function listEventsInRange(
  userId: string,
  from: string,
  to: string,
): Promise<CalendarEvent[]> {
  const db = getDb();
  const rows = await eventRowsInRange(db, userId, from, to);
  const exceptions = await loadExceptions(db, seriesIds(rows));
  const events = (await withReminders(db, rows)).flatMap((item) =>
    expandOccurrences(item, from, to, exceptions.get(item.id) ?? []),
  );
  return events.sort(byOccurrence);
}

// Ordem da API: data da ocorrência, sem hora antes de com hora, e o id (SPEC-80).
function byApiOccurrence(a: ApiEvent, b: ApiEvent) {
  return (
    a.occurrenceDate.localeCompare(b.occurrenceDate) ||
    (a.startTime ?? "").localeCompare(b.startTime ?? "") ||
    a.id.localeCompare(b.id)
  );
}

function toApiEvent(
  occurrence: Omit<CalendarEvent, "reminders">,
  deletedAt: Date | null,
): ApiEvent {
  return {
    id: occurrence.id,
    title: occurrence.title,
    description: occurrence.description,
    location: occurrence.location,
    allDay: occurrence.allDay,
    startDate: occurrence.startDate,
    startTime: occurrence.startTime,
    endDate: occurrence.endDate,
    endTime: occurrence.endTime,
    repeat: occurrence.repeat,
    repeatUntil: occurrence.repeatUntil,
    occurrenceDate: occurrence.occurrenceDate,
    createdAt: occurrence.createdAt,
    updatedAt: occurrence.updatedAt,
    deletedAt,
  };
}

// Ocorrências para a API de leitura (F20, SPEC-80, ADR 0016), sem os lembretes.
// Sem `since`: as ocorrências ativas no intervalo, como a agenda, e changedEventIds null.
// Com `since`: changedEventIds são todos os eventos do usuário com updated_at > since,
// inclusive excluídos e sem ocorrência no intervalo, e data traz só as ocorrências deles
// no intervalo: as canceladas com o updatedAt da exceção em deletedAt, e as de um evento
// excluído com o deletedAt dele. Toda escrita numa exceção renova o updated_at da série
// (saveException), então o do evento basta.
export async function listEventsForApi(
  userId: string,
  since: Date | null,
  { from, to }: { from: string; to: string },
): Promise<{ data: ApiEvent[]; changedEventIds: string[] | null }> {
  const db = getDb();
  if (!since) {
    const rows = await eventRowsInRange(db, userId, from, to);
    const exceptions = await loadExceptions(db, seriesIds(rows));
    const data = rows
      .flatMap((row) =>
        expandOccurrences(toEvent(row), from, to, exceptions.get(row.id) ?? []),
      )
      .map((occurrence) => toApiEvent(occurrence, null));
    return { data: data.sort(byApiOccurrence), changedEventIds: null };
  }

  const rows = await db
    .select()
    .from(event)
    .where(and(eq(event.userId, userId), gt(event.updatedAt, since)))
    .orderBy(asc(event.id));
  const exceptions = await loadExceptions(db, seriesIds(rows));
  const data = rows.flatMap((row) =>
    expandOccurrences(toEvent(row), from, to, exceptions.get(row.id) ?? [], {
      includeCancelled: true,
    }).map((occurrence) =>
      toApiEvent(occurrence, row.deletedAt ?? occurrence.cancelledAt),
    ),
  );
  return {
    data: data.sort(byApiOccurrence),
    changedEventIds: rows.map((row) => row.id),
  };
}

export async function getEvent(
  userId: string,
  id: string,
): Promise<CalendarEvent | null> {
  const db = getDb();
  const [row] = await db.select().from(event).where(activeEvent(userId, id));
  if (!row) return null;
  const [found] = await withReminders(db, [row]);
  return found;
}

export function updateEvent(
  userId: string,
  id: string,
  input: CreateEventInput,
): Promise<CalendarEvent | null> {
  return getDb().transaction((tx) => updateSeries(tx, userId, id, input));
}

async function updateSeries(
  tx: Executor,
  userId: string,
  id: string,
  input: CreateEventInput,
): Promise<CalendarEvent | null> {
  const row = await updateActive(tx, userId, id, columns(input));
  if (!row) return null;
  const reminders = await saveReminders(tx, userId, row, input.reminders);
  await keepValidExceptions(tx, row, row.id);
  return toEvent(row, reminders);
}

// Exclusão lógica das exceções de uma série a partir de uma data (ADR 0004).
async function discardExceptions(tx: Executor, ids: string[]) {
  if (ids.length === 0) return;
  await tx
    .update(eventException)
    .set({ deletedAt: sql`now()`, updatedAt: sql`now()` })
    .where(inArray(eventException.id, ids));
}

// Regra de sobrevivência (SPEC-50, CA7; ADR 0013): as exceções da série `sourceId` (todas,
// ou a partir de `fromDate`) ficam, ou passam para `target`, quando a data delas ainda é uma
// ocorrência da regra de `target`; as outras são descartadas.
async function keepValidExceptions(
  tx: Executor,
  target: EventRow,
  sourceId: string,
  fromDate?: string,
) {
  const rows = await tx
    .select()
    .from(eventException)
    .where(
      and(
        eq(eventException.eventId, sourceId),
        isNull(eventException.deletedAt),
        fromDate ? gte(eventException.occurrenceDate, fromDate) : undefined,
      ),
    );
  const series = toEvent(target);
  const valid = rows.filter((row) => isOccurrence(series, row.occurrenceDate));
  const invalid = rows.filter((row) => !valid.includes(row));

  await discardExceptions(
    tx,
    invalid.map((row) => row.id),
  );
  if (target.id !== sourceId && valid.length > 0) {
    await tx
      .update(eventException)
      .set({ eventId: target.id, updatedAt: sql`now()` })
      .where(
        inArray(
          eventException.id,
          valid.map((row) => row.id),
        ),
      );
  }
}

// A série ativa do usuário e as exceções dela, se `date` for uma ocorrência válida (não
// cancelada) da série; senão, null (SPEC-50, CA9).
async function findOccurrence(
  tx: Executor,
  userId: string,
  id: string,
  date: string,
) {
  const [row] = await tx.select().from(event).where(activeEvent(userId, id));
  if (!row) return null;
  const exceptions = (await loadExceptions(tx, [row.id])).get(row.id) ?? [];
  if (!isOccurrence(toEvent(row), date, exceptions)) return null;
  return row;
}

async function activeException(tx: Executor, eventId: string, date: string) {
  const [row] = await tx
    .select()
    .from(eventException)
    .where(
      and(
        eq(eventException.eventId, eventId),
        eq(eventException.occurrenceDate, date),
        isNull(eventException.deletedAt),
      ),
    );
  return row ?? null;
}

// Grava a exceção da data (uma por ocorrência): atualiza a ativa ou cria uma nova. Toda
// escrita numa exceção renova o updated_at da série (ADR 0004, ADR 0013).
async function saveException(
  tx: Executor,
  userId: string,
  eventId: string,
  date: string,
  values: Partial<typeof eventException.$inferInsert>,
) {
  const current = await activeException(tx, eventId, date);
  const [saved] = current
    ? await tx
        .update(eventException)
        .set({ ...values, updatedAt: sql`now()` })
        .where(eq(eventException.id, current.id))
        .returning()
    : await tx
        .insert(eventException)
        .values({ userId, eventId, occurrenceDate: date, ...values })
        .returning();
  await updateActive(tx, userId, eventId, {});
  return saved;
}

// Edita uma ocorrência de série (SPEC-50). "Só este" grava uma exceção e devolve a ocorrência
// editada. "Este e os próximos" encerra a série na véspera e cria uma série nova, que é
// devolvida; na primeira ocorrência, é a própria série que muda. Null quando a ocorrência
// não existe (série de outro usuário, excluída, data cancelada ou fora da regra).
export function updateEventOccurrence(
  userId: string,
  input: UpdateOccurrenceThisInput | UpdateOccurrenceFollowingInput,
): Promise<CalendarEvent | null> {
  return getDb().transaction(async (tx) => {
    const { id, occurrenceDate, scope, ...fields } = input;
    const row = await findOccurrence(tx, userId, id, occurrenceDate);
    if (!row) return null;

    if (scope === "this") {
      const saved = await saveException(tx, userId, row.id, occurrenceDate, {
        cancelled: false,
        title: fields.title,
        description: fields.description ?? null,
        location: fields.location ?? null,
        startDate: fields.startDate,
        startTime: fields.allDay ? null : fields.startTime,
        endDate: fields.endDate,
        endTime: fields.allDay ? null : fields.endTime,
      });
      const reminders =
        (await loadReminders(tx, "event", [row.id])).get(row.id) ?? [];
      const exception = toException(saved);
      return {
        ...toEvent(row, reminders),
        title: exception.title!,
        description: exception.description,
        location: exception.location,
        allDay: exception.allDay,
        startDate: exception.startDate!,
        startTime: exception.startTime,
        endDate: exception.endDate!,
        endTime: exception.endTime,
        occurrenceDate,
      };
    }

    const seriesInput = fields as CreateEventInput;
    // A ocorrência clicada passa a ter os campos do formulário: uma exceção dela não
    // sobrevive, senão o salvar não mudaria o que o usuário vê.
    const own = await activeException(tx, row.id, occurrenceDate);
    if (own) await discardExceptions(tx, [own.id]);

    if (occurrenceDate === row.startDate)
      return updateSeries(tx, userId, row.id, seriesInput);

    await updateActive(tx, userId, row.id, {
      repeatUntil: addDays(occurrenceDate, -1),
    });
    const [created] = await tx
      .insert(event)
      .values({ userId, ...columns(seriesInput) })
      .returning();
    const reminders = await saveReminders(
      tx,
      userId,
      created,
      seriesInput.reminders ??
        (await loadReminders(tx, "event", [row.id])).get(row.id) ??
        [],
    );
    await keepValidExceptions(tx, created, row.id, occurrenceDate);
    return toEvent(created, reminders);
  });
}

// Exclui uma ocorrência de série (SPEC-50). "Só este" grava uma exceção cancelada. "Este e
// os próximos" encurta a série até a véspera ou, na primeira ocorrência, exclui a série.
// Devolve false quando a ocorrência não existe.
export function deleteEventOccurrence(
  userId: string,
  { id, occurrenceDate, scope }: DeleteOccurrenceInput,
): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const row = await findOccurrence(tx, userId, id, occurrenceDate);
    if (!row) return false;

    // Um evento comum só tem uma ocorrência: excluí-la é excluir o evento.
    if (
      !row.repeat ||
      (scope === "following" && occurrenceDate === row.startDate)
    ) {
      await updateActive(tx, userId, row.id, { deletedAt: sql`now()` });
      return true;
    }

    if (scope === "this") {
      await saveException(tx, userId, row.id, occurrenceDate, {
        cancelled: true,
      });
      return true;
    }

    await updateActive(tx, userId, row.id, {
      repeatUntil: addDays(occurrenceDate, -1),
    });
    const later = await tx
      .select({ id: eventException.id })
      .from(eventException)
      .where(
        and(
          eq(eventException.eventId, row.id),
          isNull(eventException.deletedAt),
          gte(eventException.occurrenceDate, occurrenceDate),
        ),
      );
    await discardExceptions(
      tx,
      later.map((item) => item.id),
    );
    return true;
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
