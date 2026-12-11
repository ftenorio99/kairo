import { expect, test } from "@playwright/test";

import { createTask, openTask, uniqueTitle } from "./helpers";

// O relógio do servidor não é controlado pelo teste: um dia bem no passado está sempre
// vencido, e um em 2099 nunca (SPEC-149). Datas próprias, porque o banco é dividido.
const PAST = "2020-03-17";
const FUTURE = "2099-03-17";

function dayItem(page: import("@playwright/test").Page, title: string) {
  return page
    .getByRole("region", { name: "Itens do dia" })
    .getByRole("listitem")
    .filter({ hasText: title });
}

test("SPEC-149 CA9: destaca a vencida nas duas telas até ela ser concluída", async ({
  page,
}) => {
  const late = uniqueTitle("Prazo antigo");
  const later = uniqueTitle("Prazo distante");

  await page.goto("/tarefas");
  await createTask(page, { title: late, dueDate: PAST });
  await createTask(page, { title: later, dueDate: FUTURE });
  await expect(openTask(page, late).getByText("Vencida")).toBeVisible();
  await expect(openTask(page, later).getByText("Vencida")).toHaveCount(0);

  await page.goto(`/?dia=${FUTURE}`);
  await expect(dayItem(page, later)).toBeVisible();
  await expect(dayItem(page, later).getByText("Vencida")).toHaveCount(0);

  await page.goto(`/?dia=${PAST}`);
  await expect(dayItem(page, late).getByText("Vencida")).toBeVisible();
  await page.getByRole("checkbox", { name: `Concluir ${late}` }).click();
  await expect(
    page.getByRole("checkbox", { name: `Reabrir ${late}` }),
  ).toBeEnabled();
  await expect(dayItem(page, late).getByText("Vencida")).toHaveCount(0);

  await page.goto("/tarefas");
  await page.getByText(/^Concluídas \(\d+\)$/).click();
  const done = page.getByRole("listitem").filter({ hasText: late });
  await expect(done).toBeVisible();
  await expect(done.getByText("Vencida")).toHaveCount(0);
});

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("SPEC-149 CA10: as duas telas levam ao login", async ({ page }) => {
    for (const path of ["/tarefas", `/?dia=${PAST}`]) {
      await page.goto(path);
      await expect(page).toHaveURL("/login");
      await expect(page.getByText("Vencida")).toHaveCount(0);
    }
  });
});

test("SPEC-149 CA11: um ?dia= com script abre o dia de hoje sem executá-lo", async ({
  page,
}) => {
  let dialogs = 0;
  page.on("dialog", async (dialog) => {
    dialogs += 1;
    await dialog.dismiss();
  });

  await page.goto(`/?dia=${encodeURIComponent("<script>alert(1)</script>")}`);

  await expect(
    page.getByRole("heading", { level: 1, name: /^Hoje · / }),
  ).toBeVisible();
  expect(dialogs).toBe(0);
});
