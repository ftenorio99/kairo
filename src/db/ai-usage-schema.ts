import { index, numeric, pgTable, text, timestamp } from "drizzle-orm/pg-core";

// Gasto com a IA da captura rápida (F14, SPEC-74, ADR 0017): uma linha por resposta do
// OpenRouter, com o custo em dólares. O teto mensal soma as linhas do mês. Sem user_id,
// porque o teto é do servidor (a chave é uma só), e sem updated_at nem deleted_at, porque
// a linha nunca muda nem sai.
export const aiUsage = pgTable(
  "ai_usage",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),
    costUsd: numeric("cost_usd", { precision: 12, scale: 8 }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("ai_usage_created_at_idx").on(table.createdAt)],
);
