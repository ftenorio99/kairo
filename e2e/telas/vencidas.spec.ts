import { expect, test, type Page, type TestInfo } from "@playwright/test";

import { createTask, openTask, uniqueTitle } from "../helpers";

// Telas da SPEC-149. Datas fixas, longe das usadas pelos outros testes.
const PAST = "2020-04-14";

async function shot(page: Page, testInfo: TestInfo, screen: string) {
  await page.screenshot({
    path: `screenshots/${screen}--padrao--${testInfo.project.name}.png`,
    fullPage: true,
  });
}

test("tarefas-vencidas padrao", async ({ page }, testInfo) => {
  const timed = uniqueTitle("Enviar relatório");
  const untimed = uniqueTitle("Revisar pauta");
  const future = uniqueTitle("Planejar viagem");

  await page.goto("/tarefas");
  await createTask(page, { title: timed, dueDate: PAST, dueTime: "09:00" });
  await createTask(page, { title: untimed, dueDate: PAST });
  await createTask(page, { title: future, dueDate: "2099-04-14" });
  await expect(openTask(page, timed).getByText("Vencida")).toBeVisible();

  await shot(page, testInfo, "tarefas-vencidas");
});

test("dia-vencidas padrao", async ({ page }, testInfo) => {
  // Um dia por dispositivo, para um não aparecer na captura do outro.
  const day = testInfo.project.name === "celular" ? "2020-05-12" : "2020-05-13";
  const open = uniqueTitle("Pagar boleto");
  const done = uniqueTitle("Ligar para o contador");

  await page.goto("/tarefas");
  await createTask(page, { title: open, dueDate: day, dueTime: "10:00" });
  await createTask(page, { title: done, dueDate: day });
  await page.getByRole("checkbox", { name: `Concluir ${done}` }).click();
  await expect(openTask(page, done)).toHaveCount(0);

  await page.goto(`/?dia=${day}`);
  await expect(page.getByText("Vencida")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: `Reabrir ${done}` }),
  ).toBeVisible();

  await shot(page, testInfo, "dia-vencidas");
});
