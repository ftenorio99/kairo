import { sql } from "drizzle-orm";
import { check, index, pgTable, text, timestamp } from "drizzle-orm/pg-core";

import { user } from "./auth-schema";

// Tokens da API de leitura (F20, SPEC-69, ADR 0015). O token inteiro nunca é gravado: só o
// hash SHA-256 (único, para a #70 achar o token pelo hash) e um prefixo para a tela. A
// revogação é a exclusão lógica do ADR 0004 (deleted_at), e um token revogado não volta.
export const apiToken = pgTable(
  "api_token",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    prefix: text("prefix").notNull(),
    tokenHash: text("token_hash").notNull().unique(),
    // Escopo escolhido na criação e fixo depois (SPEC-121, ADR 0020): "read" só lê;
    // "read_complete" também conclui tarefas. Os tokens anteriores ficam "read" pelo default.
    scope: text("scope", { enum: ["read", "read_complete"] })
      .notNull()
      .default("read"),
    // Nulo até a #70 registrar o primeiro uso.
    lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
    deletedAt: timestamp("deleted_at", { withTimezone: true }),
  },
  (table) => [
    index("api_token_user_id_idx").on(table.userId),
    check(
      "api_token_scope_valid",
      sql`${table.scope} in ('read', 'read_complete')`,
    ),
  ],
);
