import { readFileSync } from "node:fs";
import path from "node:path";

import { sql } from "drizzle-orm";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { describe, expect, it } from "vitest";

import { getDb } from "@/db";
import {
  aiUsage,
  apiToken,
  event,
  reminder,
  reminderDelivery,
  user,
} from "@/db/schema";
import { resetAuthTables } from "@/test/db";
import { migrationsFolder } from "@/test/db-global-setup";

async function countMigrations() {
  const rows = await getDb().execute<{ count: number }>(
    sql`select count(*)::int as count from drizzle.__drizzle_migrations`,
  );
  return rows[0].count;
}

describe("migrações", () => {
  it("registram cada migração uma única vez", async () => {
    expect(await countMigrations()).toBe(17);

    await migrate(getDb(), { migrationsFolder });

    expect(await countMigrations()).toBe(17);
  });
});

// #180: a tabela dos itens de checklist.
describe("tabela do checklist", () => {
  it("tem as colunas do item", async () => {
    const rows = await getDb().execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'task_checklist_item' order by column_name`,
    );

    expect(rows.map((row) => row.column_name)).toEqual([
      "created_at",
      "deleted_at",
      "done",
      "id",
      "position",
      "task_id",
      "text",
      "updated_at",
      "user_id",
    ]);
  });
});

// #176, CA1: a coluna da prioridade, o preenchimento das tarefas existentes e o check.
describe("prioridade da tarefa", () => {
  it("deixa as tarefas existentes como médias e recusa outro valor", async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: "u1", name: "Dono", email: "dono@exemplo.com" });
    const statements = readFileSync(
      path.join(migrationsFolder, "0015_task_priority.sql"),
      "utf8",
    ).split("--> statement-breakpoint");
    const rollback = new Error("rollback");

    // Volta a tabela ao que era, grava as tarefas e aplica a migração; o rollback desfaz tudo.
    await expect(
      getDb().transaction(async (tx) => {
        await tx.execute(sql`alter table task drop column priority`);
        await tx.execute(
          sql`insert into task (id, user_id, title, completed_at, deleted_at) values
            ('aberta', 'u1', 'Aberta', null, null),
            ('concluida', 'u1', 'Concluída', now(), null),
            ('excluida', 'u1', 'Excluída', null, now())`,
        );
        for (const statement of statements) {
          await tx.execute(sql.raw(statement));
        }
        const rows = await tx.execute<{ priority: string }>(
          sql`select priority from task`,
        );
        expect(rows.map((row) => row.priority)).toEqual([
          "medium",
          "medium",
          "medium",
        ]);
        throw rollback;
      }),
    ).rejects.toBe(rollback);

    await expect(
      getDb().execute(
        sql`insert into task (id, user_id, title, priority) values ('x', 'u1', 'X', 'urgent')`,
      ),
    ).rejects.toThrow();
  });
});

// SPEC-26, CA1: as tabelas dos lembretes e as restrições delas.
describe("tabelas dos lembretes", () => {
  async function columns(table: string) {
    const rows = await getDb().execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = ${table} order by column_name`,
    );
    return rows.map((row) => row.column_name);
  }

  async function seedEvent() {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: "u1", name: "Dono", email: "dono@exemplo.com" });
    const [row] = await getDb()
      .insert(event)
      .values({
        userId: "u1",
        title: "Dentista",
        startDate: "2026-11-10",
        endDate: "2026-11-10",
      })
      .returning();
    return row.id;
  }

  it("criam reminder, reminder_delivery e user_preference com as colunas da spec", async () => {
    expect(await columns("reminder")).toEqual([
      "created_at",
      "deleted_at",
      "event_id",
      "id",
      "offset_minutes",
      "task_id",
      "updated_at",
      "user_id",
    ]);
    expect(await columns("reminder_delivery")).toEqual([
      "created_at",
      "failed",
      "id",
      "reminder_id",
      "removed",
      "scheduled_for",
      "sent",
      "sent_at",
      "status",
      "user_id",
    ]);
    expect(await columns("user_preference")).toEqual([
      "all_day_reminder_time",
      "created_at",
      "updated_at",
      "user_id",
    ]);
  });

  it("o lembrete é de exatamente um item e não tem antecedência negativa", async () => {
    const eventId = await seedEvent();
    await expect(
      getDb().insert(reminder).values({ userId: "u1", offsetMinutes: 15 }),
    ).rejects.toThrow();
    await expect(
      getDb()
        .insert(reminder)
        .values({ userId: "u1", eventId, offsetMinutes: -1 }),
    ).rejects.toThrow();
  });

  it("o log aceita uma linha por lembrete e horário previsto, com status válido", async () => {
    const eventId = await seedEvent();
    const [row] = await getDb()
      .insert(reminder)
      .values({ userId: "u1", eventId, offsetMinutes: 15 })
      .returning();
    const delivery = {
      reminderId: row.id,
      userId: "u1",
      scheduledFor: new Date("2026-11-10T12:45:00Z"),
      status: "pending" as const,
    };
    await getDb().insert(reminderDelivery).values(delivery);
    await expect(
      getDb().insert(reminderDelivery).values(delivery),
    ).rejects.toThrow();
    await expect(
      getDb().execute(
        sql`insert into reminder_delivery (id, reminder_id, user_id, scheduled_for, status) values ('x', ${row.id}, 'u1', now(), 'enviado')`,
      ),
    ).rejects.toThrow();
  });
});

// SPEC-69, CA9: a tabela dos tokens de API, com o hash único.
describe("tabela dos tokens de API", () => {
  it("cria api_token com as colunas da spec e recusa hash repetido", async () => {
    const rows = await getDb().execute<{ column_name: string }>(
      sql`select column_name from information_schema.columns where table_name = 'api_token' order by column_name`,
    );
    expect(rows.map((row) => row.column_name)).toEqual([
      "created_at",
      "deleted_at",
      "id",
      "last_used_at",
      "name",
      "prefix",
      "scope",
      "token_hash",
      "updated_at",
      "user_id",
    ]);

    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: "u1", name: "Dono", email: "dono@exemplo.com" });
    const token = {
      userId: "u1",
      name: "App",
      prefix: "kairo_AbCdE",
      tokenHash: "a".repeat(64),
    };
    await getDb().insert(apiToken).values(token);
    await expect(getDb().insert(apiToken).values(token)).rejects.toThrow();
  });
});

// SPEC-74, CA13: a tabela do gasto com a IA.
describe("tabela ai_usage", () => {
  it("cria ai_usage com as colunas da spec e o custo com 8 casas", async () => {
    const rows = await getDb().execute<{
      column_name: string;
      data_type: string;
      is_nullable: string;
    }>(
      sql`select column_name, data_type, is_nullable from information_schema.columns where table_name = 'ai_usage' order by column_name`,
    );
    expect(
      rows.map((row) => [row.column_name, row.data_type, row.is_nullable]),
    ).toEqual([
      ["cost_usd", "numeric", "NO"],
      ["created_at", "timestamp with time zone", "NO"],
      ["id", "text", "NO"],
    ]);

    await resetAuthTables();
    const [row] = await getDb()
      .insert(aiUsage)
      .values({ costUsd: "0.00012345" })
      .returning();
    expect(row.costUsd).toBe("0.00012345");
    expect(row.createdAt).toBeInstanceOf(Date);
  });
});
