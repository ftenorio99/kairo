import { expect, test, type Page } from "@playwright/test";

// SPEC-73: tema claro e escuro, seguindo o sistema por padrão.

const html = (page: Page) => page.locator("html");

async function bodyBackground(page: Page) {
  return page.evaluate(() => getComputedStyle(document.body).backgroundColor);
}

// #121212 em rgb, como o getComputedStyle devolve (SPEC-91).
const DARK_BACKGROUND = "rgb(18, 18, 18)";

function themeOption(page: Page, name: string) {
  return page.getByRole("group", { name: "Tema" }).getByRole("radio", { name });
}

test.describe("com o sistema escuro", () => {
  test.use({ colorScheme: "dark" });

  // CA4: a classe já vem antes de qualquer interação, sem piscar.
  test("a página chega escura, sem nada guardado", async ({ page }) => {
    for (const path of ["/", "/ajustes"]) {
      await page.goto(path);
      await expect(html(page)).toHaveClass(/\bdark\b/);
      expect(await bodyBackground(page)).toBe(DARK_BACKGROUND);
    }
  });

  // CA7: no escuro, o item ativo da navegação usa a variável escura.
  test("o item ativo da navegação usa a cor do tema escuro", async ({
    page,
  }) => {
    await page.goto("/tarefas");
    const active = page
      .getByRole("navigation", { name: "Principal" })
      .getByRole("link", { name: "Tarefas" });
    // --brand do escuro é o tom médio da família, #f08a9f (#215).
    await expect(active).toHaveCSS("color", "rgb(240, 138, 159)");
  });

  // #101: as opções do <select> nativo têm fundo e texto do tema, e não o cinza do navegador.
  test("as opções dos campos de seleção ficam legíveis", async ({ page }) => {
    await page.goto("/eventos");
    const option = page
      .getByRole("combobox", { name: "Repetir" })
      .first()
      .locator("option")
      .first();
    // --popover e --popover-foreground do tema escuro.
    await expect(option).toHaveCSS("background-color", "rgb(29, 29, 28)");
    await expect(option).toHaveCSS("color", "rgb(242, 242, 238)");
  });

  test.describe("sem sessão", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("o login também chega escuro", async ({ page }) => {
      await page.goto("/login");
      await expect(html(page)).toHaveClass(/\bdark\b/);
      expect(await bodyBackground(page)).toBe(DARK_BACKGROUND);
    });
  });
});

test.describe("com o sistema claro", () => {
  test.use({ colorScheme: "light" });

  // CA4: sem a classe no claro, em / e no login.
  test("a página chega clara", async ({ page }) => {
    await page.goto("/");
    await expect(html(page)).not.toHaveClass(/\bdark\b/);
  });

  test.describe("sem sessão", () => {
    test.use({ storageState: { cookies: [], origins: [] } });

    test("o login chega claro", async ({ page }) => {
      await page.goto("/login");
      await expect(html(page)).not.toHaveClass(/\bdark\b/);
    });
  });

  // CA5.
  test("escolher Escuro escurece sem recarregar e fica depois de recarregar", async ({
    page,
  }) => {
    await page.goto("/ajustes");
    await expect(themeOption(page, "Sistema")).toBeChecked();

    await themeOption(page, "Escuro").check();
    await expect(html(page)).toHaveClass(/\bdark\b/);

    await page.reload();
    await expect(html(page)).toHaveClass(/\bdark\b/);
    await expect(themeOption(page, "Escuro")).toBeChecked();
    await page.goto("/tarefas");
    await expect(html(page)).toHaveClass(/\bdark\b/);
    expect(await bodyBackground(page)).toBe(DARK_BACKGROUND);

    await page.goto("/ajustes");
    await themeOption(page, "Sistema").check();
    await expect(html(page)).not.toHaveClass(/\bdark\b/);
  });

  // CA6.
  test("com Sistema, acompanha o aparelho; com Claro fixado, não", async ({
    page,
  }) => {
    await page.goto("/ajustes");
    await expect(html(page)).not.toHaveClass(/\bdark\b/);

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).toHaveClass(/\bdark\b/);
    await page.emulateMedia({ colorScheme: "light" });
    await expect(html(page)).not.toHaveClass(/\bdark\b/);

    await themeOption(page, "Claro").check();
    await page.emulateMedia({ colorScheme: "dark" });
    await expect(html(page)).not.toHaveClass(/\bdark\b/);
  });
});
