import { sql } from "drizzle-orm";
import {
  index,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

// Listas de tarefas (F11), no padrão do ADR 0004: exclusão lógica por deleted_at e
// updated_at renovado em toda escrita. O nome é único por usuário entre as listas não
// excluídas, sem diferença de maiúsculas.
export const taskList = pgTable(
  "task_list",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
    // Lista arquivada: sai do filtro, do seletor e da API, mas guarda as tarefas e o nome.
    archivedAt: timestamp("archived_at", { withTimezone: true }),
  },
  (table) => [
    index("task_list_user_id_idx").on(table.userId),
    uniqueIndex("task_list_user_name_unique")
      .on(table.userId, sql`lower(${table.name})`)
      .where(sql`${table.deletedAt} is null`),
  ],
);
