import { sql } from "drizzle-orm";

import { getDb } from "@/db";

// Limpa as tabelas do Better Auth no banco de teste (kairo_test).
export async function resetAuthTables() {
  await getDb().execute(
    sql`truncate table "verification", "session", "account", "user" cascade`,
  );
}
