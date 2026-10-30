import { expect, test as setup } from "@playwright/test";

import { AUTH_FILE, E2E_USER } from "./test-user";

// Um login por execução, pela tela, salvo para os testes do projeto `chromium` (ADR 0005).
setup("faz login e salva a sessão", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(E2E_USER.email);
  await page.getByLabel("Senha").fill(E2E_USER.password);
  await page.getByRole("button", { name: "Entrar" }).click();

  // Só salva depois de chegar em `/`, quando o cookie de sessão já foi gravado.
  await expect(page).toHaveURL("/");
  await page.context().storageState({ path: AUTH_FILE });
});
