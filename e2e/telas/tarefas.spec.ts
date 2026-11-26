import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { createTask, openTasks, uniqueTitle } from "../helpers";

async function shot(
  page: Page,
  testInfo: TestInfo,
  screen: string,
  state: string,
) {
  await page.screenshot({
    path: `screenshots/${screen}--${state}--${testInfo.project.name}.png`,
    fullPage: true,
  });
}

// Cria o estado padrão: três tarefas no mesmo dia futuro (15:00, sem hora, 08:00) e uma sem data.
async function setupPadrao(page: Page) {
  const day = "2099-09-10";
  const t15 = uniqueTitle("Reunião 15h");
  const tSem = uniqueTitle("Revisar pauta");
  const t08 = uniqueTitle("Enviar relatório 08h");
  const tSemData = uniqueTitle("Sem data");

  await page.goto("/tarefas");
  await createTask(page, { title: t15, dueDate: day, dueTime: "15:00" });
  await createTask(page, { title: tSem, dueDate: day });
  await createTask(page, { title: t08, dueDate: day, dueTime: "08:00" });
  await createTask(page, { title: tSemData });
  return { t15, tSem, t08, tSemData };
}

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-01-15T10:00:00-03:00"));
});

test("tarefas padrao", async ({ page }, testInfo) => {
  await setupPadrao(page);
  await shot(page, testInfo, "tarefas", "padrao");
});

test("tarefas ordenada", async ({ page }, testInfo) => {
  const { t15, tSem, t08 } = await setupPadrao(page);

  await page.getByRole("button", { name: "Ordenar por data/hora" }).click();
  await expect
    .poll(async () => {
      const texts = await openTasks(page).getByRole("listitem").allInnerTexts();
      const pos = (t: string) => texts.findIndex((text) => text.includes(t));
      return [t15, tSem, t08].sort((a, b) => pos(a) - pos(b));
    })
    .toEqual([t08, t15, tSem]);

  await shot(page, testInfo, "tarefas", "ordenada");
});

test("tarefas erro", async ({ page }, testInfo) => {
  await setupPadrao(page);

  await page.route("**/tarefas", (route) => {
    if (route.request().method() === "POST") {
      return route.abort();
    }
    return route.continue();
  });

  await page.getByRole("button", { name: "Ordenar por data/hora" }).click();
  await expect(openTasks(page).getByRole("alert")).toHaveText(
    "Não foi possível ordenar as tarefas.",
  );

  await shot(page, testInfo, "tarefas", "erro");
});
