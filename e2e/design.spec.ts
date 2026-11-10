import { expect, test, type Page } from "@playwright/test";

import { createEvent, createTask, uniqueTitle } from "./helpers";

// SPEC-91: identidade de folha de dados técnica, com cantos retos, sem sombras,
// Archivo no texto e JetBrains Mono nos horários.

const PAGES = [
  "/",
  "/tarefas",
  "/semana",
  "/mes",
  "/eventos",
  "/busca",
  "/ajustes",
];

// Elementos visíveis com canto arredondado ou sombra, descritos pela tag e pelas classes.
async function offenders(page: Page) {
  return page.evaluate(() => {
    const found: string[] = [];
    for (const element of document.querySelectorAll("body *")) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      if (rect.width === 0 || rect.height === 0) continue;
      if (style.visibility === "hidden" || style.display === "none") continue;
      const rounded = style.borderRadius
        .split(" ")
        .some((value) => value !== "0px");
      const shadow = style.boxShadow !== "none";
      if (rounded || shadow) {
        const name = `${element.tagName.toLowerCase()}.${String(element.getAttribute("class") ?? "").replace(/\s+/g, ".")}`;
        found.push(
          `${name} (${rounded ? `border-radius ${style.borderRadius}` : ""}${rounded && shadow ? ", " : ""}${shadow ? `box-shadow ${style.boxShadow}` : ""})`,
        );
      }
    }
    return found;
  });
}

for (const colorScheme of ["light", "dark"] as const) {
  test.describe(`no esquema ${colorScheme === "light" ? "claro" : "escuro"}`, () => {
    test.use({ colorScheme });

    // CA4 e CA5.
    test("as páginas não têm cantos arredondados nem sombras", async ({
      page,
    }) => {
      for (const path of PAGES) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        expect(await offenders(page), path).toEqual([]);
      }
    });

    // SPEC-92, CA14: o painel de tarefa também, e o véu sem desfoque.
    test("o painel de tarefa não tem cantos nem sombras", async ({ page }) => {
      const title = uniqueTitle("Painel sem sombra");
      await page.goto("/tarefas");
      await createTask(page, { title });
      await page
        .getByRole("region", { name: "Tarefas abertas" })
        .getByRole("listitem")
        .filter({ hasText: title })
        .getByRole("button", { name: "Editar" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Editar tarefa" }),
      ).toBeVisible();
      await page.waitForTimeout(300);

      expect(await offenders(page), "/tarefas com o painel").toEqual([]);
      await expect(page.locator('[data-slot="sheet-backdrop"]')).toHaveCSS(
        "background-color",
        "rgba(18, 18, 18, 0.4)",
      );
    });

    // SPEC-93, CA12: o painel de evento também.
    test("o painel de evento não tem cantos nem sombras", async ({ page }) => {
      const title = uniqueTitle("Evento sem sombra");
      await page.goto("/eventos");
      await createEvent(page, {
        title,
        startDate: "2099-07-15",
        startTime: "10:00",
      });
      await page
        .getByRole("region", { name: "Próximos eventos" })
        .getByRole("listitem")
        .filter({ hasText: title })
        .getByRole("button", { name: "Editar" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Editar evento" }),
      ).toBeVisible();
      await page.waitForTimeout(300);

      expect(await offenders(page), "/eventos com o painel").toEqual([]);
      await page.keyboard.press("Escape");

      // O mesmo painel, aberto pela lista do dia.
      await page.goto("/?dia=2099-07-15");
      await page
        .getByRole("region", { name: "Itens do dia" })
        .getByRole("listitem")
        .filter({ hasText: title })
        .getByRole("button", { name: "Editar" })
        .click();
      await expect(
        page.getByRole("dialog", { name: "Editar evento" }),
      ).toBeVisible();
      await page.waitForTimeout(300);
      expect(await offenders(page), "/ com o painel").toEqual([]);
    });

    test.describe("sem sessão", () => {
      test.use({ storageState: { cookies: [], origins: [] } });

      test("o login não tem cantos arredondados nem sombras", async ({
        page,
      }) => {
        await page.goto("/login");
        await page.waitForLoadState("networkidle");
        expect(await offenders(page), "/login").toEqual([]);
      });
    });
  });
}

// CA6: o texto usa a Archivo carregada pelo next/font.
test("o texto usa a Archivo", async ({ page }) => {
  await page.goto("/");
  const family = await page.evaluate(
    () => getComputedStyle(document.body).fontFamily,
  );
  expect(family).toMatch(/^['"]?Archivo/);
});

// CA7: horários e datas em JetBrains Mono, na visão do dia e na do mês.
test("horários e datas usam a JetBrains Mono", async ({ page }) => {
  const day = "2099-07-14";
  const title = uniqueTitle("Tarefa mono");
  await page.goto("/tarefas");
  await createTask(page, { title, dueDate: day, dueTime: "10:00" });

  await page.goto(`/?dia=${day}`);
  const item = page.getByRole("listitem").filter({ hasText: title });
  await expect(item.getByText("10:00", { exact: true })).toHaveCSS(
    "font-family",
    /JetBrains Mono/,
  );

  await page.goto(`/mes?dia=${day}`);
  const cell = page.getByRole("link", { name: /^ter\., 14 de jul\. de 2099/ });
  await expect(cell.getByTestId("day-number")).toHaveCSS(
    "font-family",
    /JetBrains Mono/,
  );
});

test.describe("erro de formulário", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  // CA8: uma tentativa só, para não gastar o limite de logins por minuto. O tema
  // muda pela classe do <html>, com a mensagem já na tela.
  test("a mensagem de erro usa a cor de erro do tema", async ({ page }) => {
    await page.goto("/login");
    await page.getByLabel("E-mail").fill("ninguem@kairo.invalid");
    await page.getByLabel("Senha").fill("senha-errada-123");
    await page.getByRole("button", { name: "Entrar" }).click();

    // O Next também põe um role="alert" vazio na página (o anunciador de rotas).
    const alert = page
      .getByRole("alert")
      .filter({ hasText: "E-mail ou senha inválidos." });
    await expect(alert).toBeVisible();

    await page.evaluate(() =>
      document.documentElement.classList.remove("dark"),
    );
    await expect(alert).toHaveCSS("color", "rgb(200, 16, 46)");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await expect(alert).toHaveCSS("color", "rgb(255, 107, 127)");
  });
});
