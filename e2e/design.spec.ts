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
      // A família usa raio de 4 px; qualquer outro valor é um desvio.
      const rounded = style.borderRadius
        .split(" ")
        .some((value) => value !== "0px" && value !== "4px");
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
        // SPEC-112, CA4: as visões da agenda têm um único h1 em peso 800 com tracking negativo.
        if (["/", "/semana", "/mes"].includes(path)) {
          const h1 = page.getByRole("heading", { level: 1 });
          await expect(h1).toHaveCount(1);
          await expect(h1).toHaveCSS("font-weight", "800");
          await expect(h1).toHaveCSS("letter-spacing", /^-/);
        }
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

    // Spec curta da #94, CA1, CA4 e CA6: a captura, o bloco de confirmação e a busca com
    // resultados, sem cantos nem sombras, no celular e no computador.
    test("a captura e a busca seguem a folha de dados", async ({ page }) => {
      const title = uniqueTitle("Busca folha");
      const suffix = title.split(" ").at(-1)!;
      await page.goto("/tarefas");
      await createTask(page, { title });
      await page.goto("/eventos");
      await createEvent(page, {
        title: `Evento folha ${suffix}`,
        startDate: "2099-08-10",
      });

      const ink =
        colorScheme === "light" ? "rgb(18, 18, 18)" : "rgb(242, 242, 238)";
      for (const width of [360, 1280]) {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/busca?q=${suffix}`);
        await expect(
          page.getByRole("region", { name: "Tarefas", exact: true }),
        ).toContainText(title);
        await expect(
          page.getByRole("heading", { level: 1, name: "Buscar" }),
        ).toHaveCSS("font-weight", "800");
        await expect(
          page.getByRole("heading", { level: 2, name: "Tarefas" }),
        ).toHaveCSS("font-weight", "700");
        await page.waitForLoadState("networkidle");
        expect(await offenders(page), `/busca em ${width} px`).toEqual([]);

        // A captura só aparece em Hoje e Semana (#105). Em repouso, o campo não tem
        // contorno; com o cursor, ganha o --ring.
        await page.goto("/");
        const field = page.getByRole("textbox", { name: "Captura rápida" });
        await expect(field).toHaveCSS("border-top-color", "rgba(0, 0, 0, 0)");
        await field.focus();
        await expect(field).toHaveCSS("border-top-color", ink);

        // O bloco de confirmação, com a API da Claude simulada (tarefa sem data).
        await field.fill(`anotar ${suffix}`);
        await field.press("Enter");
        const panel = page.getByRole("group", { name: "Confirmar captura" });
        await expect(panel).toContainText("sem data");
        await expect(panel).toHaveCSS("border-top-color", ink);

        await page.waitForLoadState("networkidle");
        expect(await offenders(page), `/ em ${width} px`).toEqual([]);
        await panel.getByRole("button", { name: "Cancelar" }).click();
        await expect(panel).toHaveCount(0);
      }
    });

    // SPEC-95, CA5, CA6 e CA12: títulos e fios dos Ajustes, e o token gerado sem cantos
    // nem sombras.
    test("os Ajustes seguem a folha de dados", async ({ page }) => {
      await page.goto("/ajustes");
      await expect(
        page.getByRole("heading", { level: 1, name: "Ajustes" }),
      ).toHaveCSS("font-weight", "800");
      await expect(
        page.getByRole("heading", { level: 1, name: "Ajustes" }),
      ).toHaveCSS("letter-spacing", /^-/);
      for (const name of [
        "Aparência",
        "Notificações",
        "Lembretes",
        "Tokens de API",
        "Conta",
      ]) {
        await expect(page.getByRole("heading", { level: 2, name })).toHaveCSS(
          "font-weight",
          "700",
        );
      }

      // Espera o conteúdo em Suspense carregar antes de medir a distância entre seções.
      await expect(
        page.getByRole("button", { name: "Gerar token" }),
      ).toBeVisible();

      // As seções 2 a 5 têm o fio em --border em cima, a 32 px da anterior.
      const border =
        colorScheme === "light" ? "rgb(201, 201, 194)" : "rgb(61, 61, 58)";
      const sections = page.locator("main > section");
      await expect(sections).toHaveCount(5);
      await expect(sections.nth(0)).toHaveCSS("border-top-width", "0px");
      for (const index of [1, 2, 3, 4]) {
        const section = sections.nth(index);
        await expect(section).toHaveCSS("border-top-width", "1px");
        await expect(section).toHaveCSS("border-top-color", border);
        await expect(section).toHaveCSS("padding-top", "32px");
        // 32 px entre o fim da seção anterior e o fio desta.
        const previous = await sections.nth(index - 1).boundingBox();
        const current = await section.boundingBox();
        expect(Math.round(current!.y - (previous!.y + previous!.height))).toBe(
          32,
        );
      }

      const tokens = page.getByRole("region", { name: "Tokens de API" });
      await tokens.getByLabel("Nome do token").fill(uniqueTitle("Folha"));
      await tokens.getByRole("button", { name: "Gerar token" }).click();
      const box = tokens.getByRole("region", { name: "Token gerado" });
      await expect(box).toBeVisible();
      await expect(box).toHaveCSS(
        "border-top-color",
        colorScheme === "light" ? "rgb(18, 18, 18)" : "rgb(242, 242, 238)",
      );
      expect(await offenders(page), "/ajustes com o token gerado").toEqual([]);
      await box.getByRole("button", { name: "Fechar" }).click();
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
    await expect(alert).toHaveCSS("color", "rgb(179, 38, 30)");

    await page.evaluate(() => document.documentElement.classList.add("dark"));
    await expect(alert).toHaveCSS("color", "rgb(255, 138, 122)");
  });
});
