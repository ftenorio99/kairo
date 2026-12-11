import { randomUUID } from "node:crypto";

import { expect, test, type TestInfo, type Page } from "@playwright/test";
import postgres from "postgres";

import { listFilterLink } from "../helpers";
import { E2E_USER } from "../test-user";

// #148: o seletor de listas com as pendentes (tela tarefas-pendentes da SPEC-148).

type SeedList = { name: string; open: number; completed?: number };

// Troca as listas do usuário de teste pelas pedidas, para a captura ter dados fixos.
async function seedLists(lists: SeedList[]) {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error("E2E_DATABASE_URL não definida");
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    const [{ id: userId }] =
      await sql`select id from "user" where email = ${E2E_USER.email}`;
    await sql`update task set deleted_at = now()
      where user_id = ${userId} and deleted_at is null`;
    await sql`update task_list set deleted_at = now()
      where user_id = ${userId} and deleted_at is null`;
    for (const list of lists) {
      const listId = randomUUID();
      await sql`insert into task_list (id, user_id, name)
        values (${listId}, ${userId}, ${list.name})`;
      const total = list.open + (list.completed ?? 0);
      for (let index = 0; index < total; index += 1) {
        await sql`insert into task (id, user_id, title, list_id, position, completed_at)
          values (${randomUUID()}, ${userId}, ${`${list.name} ${index + 1}`},
            ${listId}, ${index}, ${index < list.open ? null : new Date()})`;
      }
    }
  } finally {
    await sql.end();
  }
}

async function shot(page: Page, testInfo: TestInfo, state: string) {
  await page.screenshot({
    path: `screenshots/tarefas-pendentes--${state}--${testInfo.project.name}.png`,
    fullPage: true,
  });
}

test("tarefas-pendentes padrao", async ({ page }, testInfo) => {
  await seedLists([
    { name: "Casa", open: 3 },
    { name: "Compras", open: 0, completed: 1 },
    { name: "Trabalho", open: 12 },
  ]);
  await page.goto("/tarefas");
  await listFilterLink(page, "Trabalho").click();
  await expect(listFilterLink(page, "Trabalho")).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(listFilterLink(page, "Casa")).toHaveAccessibleName(
    "Casa, 3 pendentes",
  );
  await shot(page, testInfo, "padrao");
});

test("tarefas-pendentes vazio", async ({ page }, testInfo) => {
  await seedLists([
    { name: "Casa", open: 0 },
    { name: "Compras", open: 0, completed: 1 },
    { name: "Trabalho", open: 0 },
  ]);
  await page.goto("/tarefas");
  await expect(listFilterLink(page, "Compras")).toHaveAccessibleName("Compras");
  await shot(page, testInfo, "vazio");
});
