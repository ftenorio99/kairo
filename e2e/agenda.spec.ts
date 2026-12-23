import { expect, test, type Page } from "@playwright/test";

import { addDays } from "@/lib/agenda/dates";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { createEvent, createTask, uniqueTitle } from "./helpers";

// Os testes dividem o banco (ADR 0005): cada um usa datas próprias em 2099 e procura só
// os itens que criou, pelo título único.

function dayItems(page: Page) {
  return page
    .getByRole("region", { name: "Itens do dia" })
    .getByRole("listitem");
}

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

test("mostra os itens do dia em ordem e atualiza o progresso ao concluir", async ({
  page,
}) => {
  const day = "2099-05-12";
  const timedTask = uniqueTitle("Tarefa 10h");
  const untimedTask = uniqueTitle("Tarefa sem hora");
  const timedEvent = uniqueTitle("Evento 9h");
  const allDayEvent = uniqueTitle("Evento dia inteiro");

  await page.goto("/tarefas");
  await createTask(page, { title: timedTask, dueDate: day, dueTime: "10:00" });
  await createTask(page, { title: untimedTask, dueDate: day });

  await page.goto("/eventos");
  await createEvent(page, {
    title: timedEvent,
    startDate: day,
    startTime: "09:00",
  });
  await createEvent(page, { title: allDayEvent, startDate: day });

  await page.goto(`/?dia=${day}`);
  await expect(
    page.getByRole("heading", { level: 1, name: "ter., 12 de mai. de 2099" }),
  ).toBeVisible();

  const texts = await dayItems(page).allInnerTexts();
  const position = (title: string) =>
    texts.findIndex((text) => text.includes(title));
  expect(
    [allDayEvent, timedTask, untimedTask, timedEvent].map(position),
  ).toEqual([0, 1, 2, 3]);
  await expect(dayItems(page).nth(0)).toContainText("Dia inteiro");
  await expect(dayItems(page).nth(3)).toContainText("09:00–10:00");

  await expect(page.getByText("0 de 2 tarefas concluídas")).toBeVisible();
  await page.getByRole("checkbox", { name: `Concluir ${untimedTask}` }).click();
  await expect(page.getByText("1 de 2 tarefas concluídas")).toBeVisible();
  await expect(
    page.getByRole("checkbox", { name: `Reabrir ${untimedTask}` }),
  ).toBeVisible();
});

test("uma tarefa aberta de ontem aparece nas atrasadas de hoje e não em outro dia", async ({
  page,
}) => {
  const today = todayInSaoPaulo();
  const title = uniqueTitle("Atrasada");

  await page.goto("/tarefas");
  await createTask(page, { title, dueDate: addDays(today, -1) });

  await page.goto("/");
  const overdue = page.getByRole("region", { name: "Atrasadas" });
  await expect(overdue.getByText(title)).toBeVisible();
  await expect(overdue.locator('[data-slot="time-cell"]')).toHaveCount(0);
  await expect(
    overdue.getByRole("heading", { name: /^Atrasadas \(\d+\)$/ }),
  ).toBeVisible();

  await page.goto(`/?dia=${addDays(today, 1)}`);
  await expect(page.getByText(title)).toHaveCount(0);
});

test("um evento de 3 dias aparece em cada um dos 3 dias da semana", async ({
  page,
}) => {
  const title = uniqueTitle("Viagem");

  await page.goto("/eventos");
  await createEvent(page, {
    title,
    startDate: "2099-05-20",
    endDate: "2099-05-22",
  });

  await page.goto("/semana?dia=2099-05-20");
  await expect(
    page.getByRole("heading", { level: 1, name: "18 a 24 de mai. de 2099" }),
  ).toBeVisible();
  for (const day of [
    "qua., 20 de mai. de 2099",
    "qui., 21 de mai. de 2099",
    "sex., 22 de mai. de 2099",
  ]) {
    await expect(
      page.getByRole("region", { name: day }).getByText(title),
    ).toBeVisible();
  }
  await expect(
    page
      .getByRole("region", { name: "sáb., 23 de mai. de 2099" })
      .getByText(title),
  ).toHaveCount(0);

  await page.getByRole("link", { name: "qui., 21 de mai. de 2099" }).click();
  await expect(page).toHaveURL("/?dia=2099-05-21");
  await expect(dayItems(page).filter({ hasText: title })).toContainText(
    "Dia inteiro",
  );
});

// SPEC-52, CA8: o mês mostra o evento e a tarefa no dia, e o dia leva à visão do dia.
test("o mês mostra os itens no dia certo e navega", async ({ page }) => {
  const event = uniqueTitle("Consulta");
  const task = uniqueTitle("Renovar");

  await page.goto("/eventos");
  await createEvent(page, {
    title: event,
    startDate: "2099-08-05",
    startTime: "10:00",
  });
  await page.goto("/tarefas");
  await createTask(page, { title: task, dueDate: "2099-08-05" });

  await page.goto("/mes?dia=2099-08-20");
  await expect(
    page.getByRole("heading", { level: 1, name: "agosto de 2099" }),
  ).toBeVisible();
  const day = page.getByRole("link", { name: /^qua\., 5 de ago\. de 2099/ });
  await expect(day).toContainText(event);
  await expect(day).toContainText(task);

  await day.click();
  await expect(page).toHaveURL("/?dia=2099-08-05");
  await expect(dayItems(page).filter({ hasText: event })).toBeVisible();

  // SPEC-112, CA5: alternar entre Dia, Semana e Mês pelo seletor preservando a data.
  const switcher = page.getByRole("navigation", { name: "Visão da agenda" });
  await expect(switcher.getByRole("link", { name: "Dia" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await switcher.getByRole("link", { name: "Mês" }).click();
  await expect(page).toHaveURL("/mes?dia=2099-08-05");
  await expect(
    page
      .getByRole("navigation", { name: "Visão da agenda" })
      .getByRole("link", { name: "Mês" }),
  ).toHaveAttribute("aria-current", "page");

  // #219: voltar de Mês/Semana para Dia preserva a data em foco, não volta para hoje.
  await switcher.getByRole("link", { name: "Semana" }).click();
  await expect(page).toHaveURL("/semana?dia=2099-08-05");
  await switcher.getByRole("link", { name: "Dia" }).click();
  await expect(page).toHaveURL("/?dia=2099-08-05");

  await page.goto("/mes?dia=2099-08-20");
  await page.getByRole("link", { name: "Próximo mês", exact: true }).click();
  await expect(
    page.getByRole("heading", { level: 1, name: "setembro de 2099" }),
  ).toBeVisible();
});

// SPEC-93, CA1: com e sem horário, os títulos começam na mesma posição horizontal.
test("os títulos do dia ficam alinhados, com e sem horário", async ({
  page,
}) => {
  const day = "2099-08-20";
  const timed = uniqueTitle("Alinhada com hora");
  const untimed = uniqueTitle("Alinhada sem hora");
  await page.goto("/tarefas");
  await createTask(page, { title: timed, dueDate: day, dueTime: "08:00" });
  await createTask(page, { title: untimed, dueDate: day });

  await page.goto(`/?dia=${day}`);
  const items = page.getByRole("region", { name: "Itens do dia" });
  const left = async (title: string) =>
    (await items.getByText(title, { exact: true }).boundingBox())!.x;
  expect(await left(timed)).toBeCloseTo(await left(untimed), 0);
  await expect(
    items
      .getByRole("listitem")
      .filter({ hasText: timed })
      .locator('[data-slot="time-cell"]'),
  ).toHaveText("08:00");
});

test.describe("em 360 px de largura", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("o dia e a semana não têm rolagem horizontal", async ({ page }) => {
    const title = `${uniqueTitle("Longo")} ${"x".repeat(150)}`;
    await page.goto("/tarefas");
    await createTask(page, { title, dueDate: "2099-06-02", dueTime: "08:00" });

    await page.goto("/?dia=2099-06-02");
    await expect(page.getByText(title)).toBeVisible();
    // SPEC-113, CA3: em 360 px o horário fica acima do título (mesma coluna, y menor).
    const row = page
      .getByRole("region", { name: "Itens do dia" })
      .getByRole("listitem")
      .filter({ hasText: title });
    const timeBox = (await row
      .locator('[data-slot="time-cell"]')
      .boundingBox())!;
    const titleBox = (await row.getByText(title).boundingBox())!;
    expect(timeBox.y + timeBox.height).toBeLessThanOrEqual(titleBox.y + 1);
    await expectNoHorizontalScroll(page);

    await page.goto("/semana?dia=2099-06-02");
    await expect(page.getByText(title)).toBeVisible();
    await expectNoHorizontalScroll(page);

    // SPEC-52, CA9: no mês, a célula estreita mostra só a quantidade.
    await page.goto("/mes?dia=2099-06-02");
    await expect(
      page.getByRole("link", { name: /^ter\., 2 de jun\. de 2099, \d+ ite/ }),
    ).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("/semana leva para o login", async ({ page }) => {
    await page.goto("/semana");
    await expect(page).toHaveURL("/login");
  });

  test("/mes leva para o login", async ({ page }) => {
    await page.goto("/mes");
    await expect(page).toHaveURL("/login");
  });
});
