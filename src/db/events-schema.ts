import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  pgTable,
  text,
  time,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

// Início e fim em data e hora locais (America/Sao_Paulo), sem fuso: evento sem hora é de
// dia inteiro, e a data de fim dele é o último dia (docs/adr/0006-modelo-de-horario-dos-eventos.md).
// Exclusão lógica por deleted_at e updated_at renovado em toda escrita (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
export const event = pgTable(
  "event",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    location: text("location"),
    startDate: date("start_date", { mode: "string" }).notNull(),
    startTime: time("start_time"),
    endDate: date("end_date", { mode: "string" }).notNull(),
    endTime: time("end_time"),
    // Repetição (F7, ADR 0012): null não repete; repeat_until é o último dia em que uma
    // ocorrência pode começar (inclusivo), e null é sem fim.
    repeat: text("repeat", { enum: ["daily", "weekly", "monthly", "yearly"] }),
    repeatUntil: date("repeat_until", { mode: "string" }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("event_user_id_idx").on(table.userId),
    // Eventos que ocupam algum dia de um intervalo, na agenda (SPEC-17).
    index("event_user_dates_idx").on(
      table.userId,
      table.startDate,
      table.endDate,
    ),
    // As duas horas existem juntas (evento com hora) ou faltam juntas (dia inteiro).
    check(
      "event_times_together",
      sql`(${table.startTime} is null) = (${table.endTime} is null)`,
    ),
    // Com hora, o fim é estritamente depois do início; no dia inteiro, o fim pode ser o mesmo dia.
    check(
      "event_end_after_start",
      sql`${table.endDate} > ${table.startDate} or (${table.endDate} = ${table.startDate} and (${table.startTime} is null or ${table.endTime} > ${table.startTime}))`,
    ),
    check(
      "event_repeat_valid",
      sql`${table.repeat} in ('daily', 'weekly', 'monthly', 'yearly')`,
    ),
    // O fim da repetição só existe com uma repetição e não vem antes do início.
    check(
      "event_repeat_until_valid",
      sql`${table.repeatUntil} is null or (${table.repeat} is not null and ${table.repeatUntil} >= ${table.startDate})`,
    ),
  ],
);

// Exceções de uma série (F7, SPEC-50, ADR 0013): uma ocorrência cancelada ("excluir só este")
// ou editada ("editar só este"), presa à data original dela na série (occurrence_date). A
// editada guarda todos os campos da ocorrência, com as mesmas regras de horário do evento.
export const eventException = pgTable(
  "event_exception",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id")
      .notNull()
      .references(() => event.id, { onDelete: "cascade" }),
    occurrenceDate: date("occurrence_date", { mode: "string" }).notNull(),
    cancelled: boolean("cancelled").notNull().default(false),
    title: text("title"),
    description: text("description"),
    location: text("location"),
    startDate: date("start_date", { mode: "string" }),
    startTime: time("start_time"),
    endDate: date("end_date", { mode: "string" }),
    endTime: time("end_time"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    // Uma exceção ativa por ocorrência.
    uniqueIndex("event_exception_event_date_key")
      .on(table.eventId, table.occurrenceDate)
      .where(sql`${table.deletedAt} is null`),
    // Ocorrências editadas que caem num intervalo, mesmo movidas para longe da data original.
    index("event_exception_user_dates_idx").on(
      table.userId,
      table.startDate,
      table.endDate,
    ),
    // A editada tem título e datas; a cancelada não precisa de campos.
    check(
      "event_exception_fields",
      sql`${table.cancelled} or (${table.title} is not null and ${table.startDate} is not null and ${table.endDate} is not null)`,
    ),
    check(
      "event_exception_times_together",
      sql`(${table.startTime} is null) = (${table.endTime} is null)`,
    ),
    check(
      "event_exception_end_after_start",
      sql`${table.cancelled} or ${table.endDate} > ${table.startDate} or (${table.endDate} = ${table.startDate} and (${table.startTime} is null or ${table.endTime} > ${table.startTime}))`,
    ),
  ],
);
