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
  await expect(page.getByRole("heading", { name: "kairo" })).toBeVisible();

  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/login");

  // A sessão encerrada não vale mais: a página inicial volta a levar para o login.
  await page.goto("/");
  await expect(page).toHaveURL("/login");
});
