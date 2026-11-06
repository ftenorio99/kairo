import { sql } from "drizzle-orm";
import {
  check,
  index,
  integer,
  pgTable,
  text,
  time,
  timestamp,
  unique,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";
import { event } from "./events-schema";
import { task } from "./tasks-schema";

// Lembretes de eventos e tarefas (F5, SPEC-26, ADR 0011). Um item pode ter vários (1 para N,
// pronto para a #27). O instante do disparo não é guardado: o agendador o calcula a cada
// verificação a partir do item e das preferências atuais.
// offset_minutes é a antecedência em minutos; null é "no dia anterior", no horário dos
// Ajustes, e só vale para itens sem hora.
export const reminder = pgTable(
  "reminder",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    eventId: text("event_id").references(() => event.id, {
      onDelete: "cascade",
    }),
    taskId: text("task_id").references(() => task.id, { onDelete: "cascade" }),
    offsetMinutes: integer("offset_minutes"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("reminder_event_id_idx").on(table.eventId),
    index("reminder_task_id_idx").on(table.taskId),
    // O lembrete é de um evento ou de uma tarefa, nunca dos dois nem de nenhum.
    check(
      "reminder_one_target",
      sql`(${table.eventId} is null) <> (${table.taskId} is null)`,
    ),
    check(
      "reminder_offset_not_negative",
      sql`${table.offsetMinutes} is null or ${table.offsetMinutes} >= 0`,
    ),
  ],
);

// Log de envio dos lembretes (PRD, requisitos não funcionais): uma linha por disparo, com o
// horário previsto, o horário de envio e o resultado. O unique (lembrete, horário previsto)
// é a trava contra envio em dobro: só quem insere a linha envia.
export const reminderDelivery = pgTable(
  "reminder_delivery",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    reminderId: text("reminder_id")
      .notNull()
      .references(() => reminder.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    scheduledFor: timestamp("scheduled_for", { withTimezone: true }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    status: text("status", {
      enum: ["pending", "sent", "failed", "no_device", "missed"],
    }).notNull(),
    sent: integer("sent").notNull().default(0),
    removed: integer("removed").notNull().default(0),
    failed: integer("failed").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique("reminder_delivery_reminder_scheduled_key").on(
      table.reminderId,
      table.scheduledFor,
    ),
    index("reminder_delivery_user_id_idx").on(table.userId),
    check(
      "reminder_delivery_status_valid",
      sql`${table.status} in ('pending', 'sent', 'failed', 'no_device', 'missed')`,
    ),
  ],
);

// Preferências do usuário: uma linha por usuário, gravada por upsert. Não tem deleted_at:
// "apagar" uma preferência é gravar null (ADR 0011, exceção ao ADR 0004).
export const userPreference = pgTable("user_preference", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  // Horário do lembrete "no dia anterior" de eventos de dia inteiro e tarefas só com data.
  allDayReminderTime: time("all_day_reminder_time"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});
