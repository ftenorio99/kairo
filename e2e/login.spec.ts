import { expect, test } from "@playwright/test";

import { E2E_USER } from "./test-user";

// Este teste cobre o próprio login: começa sem a sessão salva pelo projeto `auth`.
test.use({ storageState: { cookies: [], origins: [] } });

test("entra, vê a página inicial e sai", async ({ page }) => {
  // Sem sessão, a página inicial leva para o login.
  await page.goto("/");
  await expect(page).toHaveURL("/login");

  await page.getByLabel("E-mail").fill(E2E_USER.email);
  await page.getByLabel("Senha").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page).toHaveURL("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /^Hoje · / }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/login");

  // A sessão encerrada não vale mais: a página inicial volta a levar para o login.
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});

// SPEC-112, CA3: no celular, o botão Sair fica na seção Conta em /ajustes.
test("no celular, sai pela seção Conta em /ajustes", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(E2E_USER.email);
  await page.getByLabel("Senha").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL("/");

  await page.goto("/ajustes");
  await page
    .getByRole("region", { name: "Conta" })
    .getByRole("button", { name: "Sair" })
    .click();
  await expect(page).toHaveURL("/login");
});

// SPEC-128, CA8: sem sessão, o dia, a semana e a busca levam ao login.
test("sem sessão, dia, semana e busca levam ao login", async ({ page }) => {
  for (const url of [
    "/?dia=2099-07-20",
    "/semana?dia=2099-07-20",
    "/busca?q=teste",
  ]) {
    await page.goto(url);
    await expect(page).toHaveURL("/login");
  }
});
