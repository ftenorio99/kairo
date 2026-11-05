import { expect, test, type Page } from "@playwright/test";

import { createEvent, createTask, uniqueTitle } from "./helpers";

// SPEC-24: telas em 360 px (celular) e em 1280 px (computador), com a navegação
// principal como barra inferior ou barra lateral.

const MOBILE = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };

const SCREENS = [
  { path: "/", heading: "kairo" },
  { path: "/semana", heading: "kairo" },
  { path: "/tarefas", heading: "Tarefas" },
  { path: "/eventos", heading: "Eventos" },
];

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

async function expectNoHorizontalScroll(page: Page) {
  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
}

// Pelo menos uma tarefa e um evento, para as telas não estarem vazias (CA4).
async function createSampleItems(page: Page) {
  await page.goto("/tarefas");
  await createTask(page, {
    title: uniqueTitle("Tarefa responsiva"),
    dueDate: "2099-07-14",
  });
  await page.goto("/eventos");
  await createEvent(page, {
    title: uniqueTitle("Evento responsivo"),
    startDate: "2099-07-14",
    startTime: "09:00",
  });
}

for (const [name, viewport] of [
  ["360 px", MOBILE],
  ["1280 px", DESKTOP],
] as const) {
  test.describe(`em ${name}`, () => {
    test.use({ viewport });

    test("as telas logadas não têm rolagem horizontal e mostram o nav", async ({
      page,
    }) => {
      await createSampleItems(page);

      for (const screen of SCREENS) {
        await page.goto(screen.path);
        await expect(
          page.getByRole("heading", { level: 1, name: screen.heading }),
        ).toBeVisible();
        await expect(mainNav(page)).toBeVisible();
        await expectNoHorizontalScroll(page);
      }
    });

    test.describe("sem sessão", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("o login não tem rolagem horizontal nem nav", async ({ page }) => {
        await page.goto("/login");
        await expect(
          page.getByRole("button", { name: "Entrar" }),
        ).toBeVisible();
        await expect(mainNav(page)).toHaveCount(0);
        await expectNoHorizontalScroll(page);
      });
    });
  });
}

test.describe("navegação no celular", () => {
  test.use({ viewport: MOBILE });

  test("o nav fica no rodapé, com alvos de 44 px, sem cobrir o conteúdo", async ({
    page,
  }) => {
    await page.goto("/tarefas");
    await createTask(page, { title: uniqueTitle("Última tarefa") });

    const nav = await mainNav(page).boundingBox();
    expect(nav).not.toBeNull();
    expect(nav!.x).toBe(0);
    expect(nav!.width).toBe(MOBILE.width);
    expect(nav!.y + nav!.height).toBeCloseTo(MOBILE.height, 0);

    const items = mainNav(page).locator("a, button");
    await expect(items).toHaveCount(5);
    for (const item of await items.all()) {
      const box = await item.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // Rolando até o fim, o conteúdo termina acima da barra.
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const main = await page.getByRole("main").boundingBox();
    const navAfterScroll = await mainNav(page).boundingBox();
    expect(main!.y + main!.height).toBeLessThanOrEqual(navAfterScroll!.y);
  });

  test("os links do nav levam a cada tela e marcam a atual", async ({
    page,
  }) => {
    await page.goto("/");

    for (const [label, path, heading] of [
      ["Semana", "/semana", "kairo"],
      ["Tarefas", "/tarefas", "Tarefas"],
      ["Eventos", "/eventos", "Eventos"],
      ["Hoje", "/", "kairo"],
    ]) {
      const link = mainNav(page).getByRole("link", { name: label });
      await link.click();
      await expect(page).toHaveURL(path);
      await expect(
        page.getByRole("heading", { level: 1, name: heading }),
      ).toBeVisible();
      await expect(link).toHaveAttribute("aria-current", "page");
    }
  });
});

test.describe("navegação no computador", () => {
  test.use({ viewport: DESKTOP });

  test("o nav fica à esquerda, com 260 px, e o conteúdo começa depois dele", async ({
    page,
  }) => {
    await page.goto("/");

    const nav = await mainNav(page).boundingBox();
    expect(nav).toEqual({ x: 0, y: 0, width: 260, height: DESKTOP.height });

    const main = await page.getByRole("main").boundingBox();
    expect(main!.x).toBeGreaterThanOrEqual(260);
  });
});
