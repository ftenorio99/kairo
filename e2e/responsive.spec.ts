import { expect, test, type Page } from "@playwright/test";

import { createEvent, createTask, openTasks, uniqueTitle } from "./helpers";

// SPEC-24: telas em 360 px (celular) e em 1280 px (computador), com a navegação
// principal como barra inferior ou barra lateral.

const MOBILE = { width: 360, height: 740 };
const DESKTOP = { width: 1280, height: 800 };

const SCREENS: ReadonlyArray<{ path: string; heading: string | RegExp }> = [
  { path: "/", heading: /^Hoje · / },
  { path: "/semana", heading: /\d/ },
  // O mês dos itens de exemplo (SPEC-52, CA9).
  { path: "/mes?dia=2099-07-14", heading: "julho de 2099" },
  { path: "/tarefas", heading: "Tarefas" },
  { path: "/eventos", heading: "Eventos" },
  // SPEC-72, CA8: a busca, com resultados dos itens de exemplo.
  { path: "/busca?q=responsiv", heading: "Buscar" },
  // SPEC-112, CA7 + SPEC-114, CA2: /ajustes também entra na checagem de padding responsivo e rolagem.
  { path: "/ajustes", heading: "Ajustes" },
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
        // SPEC-114, CA2: padding horizontal de 16 px no celular e 32 px no computador.
        const expectedPadding = viewport === MOBILE ? "16px" : "32px";
        await expect(page.getByRole("main")).toHaveCSS(
          "padding-left",
          expectedPadding,
        );
        await expect(page.getByRole("main")).toHaveCSS(
          "padding-right",
          expectedPadding,
        );
        await expectNoHorizontalScroll(page);
      }
    });

    // SPEC-71, CA8: a captura rápida cabe na tela, acima do título, sem cobrir o nav. Desde
    // a #105, ela só aparece em Hoje e Semana.
    test("a captura rápida cabe sem cobrir o nav nem o título", async ({
      page,
    }) => {
      for (const screen of SCREENS.filter(({ path }) =>
        ["/", "/semana"].includes(path),
      )) {
        await page.goto(screen.path);
        const field = page.getByRole("textbox", { name: "Captura rápida" });
        const button = page.getByRole("button", {
          name: "Adicionar",
          exact: true,
        });
        const heading = page.getByRole("heading", {
          level: 1,
          name: screen.heading,
        });
        await expect(field).toBeInViewport();
        await expect(button.first()).toBeInViewport();
        await expectNoHorizontalScroll(page);

        const fieldBox = (await field.boundingBox())!;
        const buttonBox = (await button.first().boundingBox())!;
        const headingBox = (await heading.boundingBox())!;
        const navBox = (await mainNav(page).boundingBox())!;
        expect(buttonBox.x + buttonBox.width).toBeLessThanOrEqual(
          viewport.width,
        );
        expect(fieldBox.y + fieldBox.height).toBeLessThanOrEqual(headingBox.y);
        if (viewport === MOBILE) {
          expect(buttonBox.y + buttonBox.height).toBeLessThanOrEqual(navBox.y);
        } else {
          expect(fieldBox.x).toBeGreaterThanOrEqual(navBox.x + navBox.width);
        }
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
    // Tarefas suficientes para a página rolar em 740 px de altura.
    await page.goto("/tarefas");
    for (let i = 0; i < 12; i++) {
      await createTask(page, { title: uniqueTitle(`Tarefa ${i}`) });
    }

    const nav = await mainNav(page).boundingBox();
    expect(nav).not.toBeNull();
    expect(nav!.x).toBe(0);
    expect(nav!.width).toBe(MOBILE.width);
    expect(nav!.y + nav!.height).toBeCloseTo(MOBILE.height, 0);

    const items = mainNav(page).locator("a:visible, button:visible");
    // SPEC-112, CA1 (revisado pela #131): 7 links principais no celular, incluindo Mês, sem o botão Sair na barra inferior.
    await expect(items).toHaveCount(7);
    await expect(
      mainNav(page).getByRole("button", { name: "Sair" }),
    ).toBeHidden();
    await expect(
      mainNav(page).getByRole("link", { name: "Ajustes" }),
    ).toBeVisible();
    for (const item of await items.all()) {
      const box = await item.boundingBox();
      expect(box!.width).toBeGreaterThanOrEqual(44);
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // Rolando até o fim, o último item da lista fica visível acima da barra.
    const scrollable = await page.evaluate(
      () =>
        document.documentElement.scrollHeight >
        document.documentElement.clientHeight,
    );
    expect(scrollable).toBe(true);
    await page.evaluate(() =>
      window.scrollTo(0, document.documentElement.scrollHeight),
    );
    const lastItem = openTasks(page).getByRole("listitem").last();
    await expect(lastItem).toBeInViewport();
    const last = await lastItem.boundingBox();
    const navAfterScroll = await mainNav(page).boundingBox();
    expect(last!.y + last!.height).toBeLessThanOrEqual(navAfterScroll!.y);
  });

  test("os links do nav levam a cada tela e marcam a atual", async ({
    page,
  }) => {
    await page.goto("/");

    for (const [label, path, heading] of [
      ["Semana", "/semana", /\d/],
      ["Mês", "/mes", /de \d{4}$/i],
      ["Tarefas", "/tarefas", "Tarefas"],
      ["Eventos", "/eventos", "Eventos"],
      ["Hoje", "/", /^Hoje · /],
    ] as const) {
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
    await expect(
      mainNav(page).getByRole("img", { name: "kairo" }),
    ).toBeVisible();
    await expect(
      mainNav(page).getByRole("button", { name: "Sair" }),
    ).toBeVisible();
    const linkTexts = await mainNav(page).getByRole("link").allInnerTexts();
    expect(linkTexts.slice(0, 3)).toEqual(["Hoje", "Semana", "Mês"]);
  });

  test("o aviso sem internet não cobre a barra lateral", async ({
    page,
    context,
  }) => {
    await page.goto("/tarefas");
    await context.setOffline(true);

    const notice = page.getByRole("status").filter({
      hasText: "Sem conexão com a internet.",
    });
    await expect(notice).toBeVisible();
    const box = await notice.boundingBox();
    expect(box!.x).toBeGreaterThanOrEqual(260);
    await expect(
      mainNav(page).getByRole("link", { name: "Hoje" }),
    ).toBeVisible();

    await context.setOffline(false);
  });
});

// SPEC-92, CA2: o painel de edição fica à direita no computador e preso à base no celular.
for (const [name, viewport] of [
  ["computador", DESKTOP],
  ["celular", MOBILE],
] as const) {
  test.describe(`painel de tarefa no ${name}`, () => {
    test.use({ viewport });

    test("fica na posição certa, sem rolagem horizontal", async ({ page }) => {
      const title = uniqueTitle("Painel");
      await page.goto("/tarefas");
      await createTask(page, { title });

      await openTasks(page)
        .getByRole("listitem")
        .filter({ hasText: title })
        .getByRole("button", { name: "Editar" })
        .click();
      const dialog = page.getByRole("dialog", { name: "Editar tarefa" });
      await expect(dialog).toBeVisible();
      // Espera a animação de entrada terminar antes de medir.
      await expect(dialog).not.toHaveAttribute("data-starting-style");
      await page.waitForTimeout(300);

      const box = (await dialog.boundingBox())!;
      if (viewport === DESKTOP) {
        expect(box.width).toBeGreaterThanOrEqual(380);
        expect(box.width).toBeLessThanOrEqual(440);
        expect(box.x + box.width).toBeCloseTo(viewport.width, 0);
        expect(box.y).toBeCloseTo(0, 0);
        expect(box.height).toBeCloseTo(viewport.height, 0);
      } else {
        expect(box.x).toBeCloseTo(0, 0);
        expect(box.width).toBeCloseTo(viewport.width, 0);
        expect(box.y + box.height).toBeCloseTo(viewport.height, 0);
      }
      await expectNoHorizontalScroll(page);
      // SPEC-114, CA4: botão explícito Fechar no cabeçalho do Sheet.
      await dialog.getByRole("button", { name: "Fechar" }).click();
      await expect(dialog).toHaveCount(0);
    });
  });
}

// SPEC-95, CA10: o fio da navegação em --rule, em cima no celular e à direita no computador.
for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`fio da navegação no tema ${colorScheme === "light" ? "claro" : "escuro"}`, () => {
    test.use({ colorScheme });
    const rule =
      colorScheme === "light" ? "rgb(18, 18, 18)" : "rgb(242, 242, 238)";

    test("no celular, o fio fica em cima", async ({ page }) => {
      await page.setViewportSize(MOBILE);
      await page.goto("/");
      const nav = mainNav(page);
      await expect(nav).toHaveCSS("border-top-width", "1px");
      await expect(nav).toHaveCSS("border-top-color", rule);
      await expect(nav).toHaveCSS("border-right-width", "0px");
    });

    test("no computador, o fio fica à direita", async ({ page }) => {
      await page.setViewportSize(DESKTOP);
      await page.goto("/");
      const nav = mainNav(page);
      await expect(nav).toHaveCSS("border-right-width", "1px");
      await expect(nav).toHaveCSS("border-right-color", rule);
      await expect(nav).toHaveCSS("border-top-width", "0px");
    });
  });
}
