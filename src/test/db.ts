import { sql } from "drizzle-orm";

import { getDb } from "@/db";

// Limpa as tabelas do Better Auth e as de dados do usuário no banco de teste (kairo_test).
export async function resetAuthTables() {
  await getDb().execute(
    sql`truncate table "event", "task", "task_list", "verification", "session", "account", "user" cascade`,
  );
}
