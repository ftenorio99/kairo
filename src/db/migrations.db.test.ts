import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { migrationsFolder } from "@/test/db-global-setup";

async function countMigrations() {
  const rows = await getDb().execute<{ count: number }>(
    sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
  );
  return rows[0].count;
}

describe("migrações", () => {
  it("registram a migração inicial uma única vez", async () => {
    expect(await countMigrations()).toBe(1);

    await migrate(getDb(), { migrationsFolder });

    expect(await countMigrations()).toBe(1);
  });
});
