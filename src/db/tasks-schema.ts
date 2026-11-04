import { sql } from "drizzle-orm";
import {
  check,
  date,
  index,
  pgTable,
  text,
  time,
  timestamp,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";
import { taskList } from "./lists-schema";

// Vencimento em data e hora locais (America/Sao_Paulo), sem fuso; instantes em timestamptz.
// Exclusão lógica por deleted_at e updated_at renovado em toda escrita (docs/adr/0004-padrao-de-dados-e-mutacoes.md).
export const task = pgTable(
  "task",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    description: text("description"),
    // Opcional: a tarefa fica em no máximo uma lista (F11). A exclusão da lista é lógica e
    // solta as tarefas no serviço; o set null só protege contra um delete físico.
    listId: text("list_id").references(() => taskList.id, {
      onDelete: "set null",
    }),
    dueDate: date("due_date", { mode: "string" }),
    dueTime: time("due_time"),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("task_user_id_idx").on(table.userId),
    index("task_list_id_idx").on(table.listId),
    // Tarefas por intervalo de vencimento e atrasadas, na agenda (SPEC-17).
    index("task_user_due_date_idx").on(table.userId, table.dueDate),
    check(
      "task_due_time_requires_date",
      sql`${table.dueTime} is null or ${table.dueDate} is not null`,
    ),
  ],
);
