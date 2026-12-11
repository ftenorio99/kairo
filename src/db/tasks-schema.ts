import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  date,
  index,
  integer,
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
    // Repetição (F10, ADR 0014), com as opções dos eventos (ADR 0012) e a regra partindo do
    // vencimento. Só a tarefa aberta da série tem a regra: concluir a passa para a próxima.
    repeat: text("repeat", { enum: ["daily", "weekly", "monthly", "yearly"] }),
    repeatUntil: date("repeat_until", { mode: "string" }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    // Prioridade (F12). O padrão cobre as tarefas já existentes e as criadas sem ela.
    priority: text("priority", { enum: ["high", "medium", "low"] })
      .default("medium")
      .notNull(),
    // Ordem manual dentro do grupo de vencimento em /tarefas (SPEC-125): só vale entre as
    // abertas e não excluídas do usuário com a mesma due_date (ou todas sem data).
    position: integer("position").default(0).notNull(),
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
    check(
      "task_repeat_valid",
      sql`${table.repeat} in ('daily', 'weekly', 'monthly', 'yearly')`,
    ),
    check(
      "task_priority_valid",
      sql`${table.priority} in ('high', 'medium', 'low')`,
    ),
    // A regra parte do vencimento: sem data, não há repetição.
    check(
      "task_repeat_requires_date",
      sql`${table.repeat} is null or ${table.dueDate} is not null`,
    ),
    // O fim da repetição só existe com uma repetição e não vem antes do vencimento.
    check(
      "task_repeat_until_valid",
      sql`${table.repeatUntil} is null or (${table.repeat} is not null and ${table.repeatUntil} >= ${table.dueDate})`,
    ),
  ],
);

// Itens do checklist de uma tarefa (#180). A ordem é a de criação, guardada em position: a
// cópia da próxima tarefa de uma série insere todos com o mesmo now().
export const taskChecklistItem = pgTable(
  "task_checklist_item",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    taskId: text("task_id")
      .notNull()
      .references(() => task.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    done: boolean("done").default(false).notNull(),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [index("task_checklist_item_task_id_idx").on(table.taskId)],
);
