import { expect, test, type Page } from "@playwright/test";

import { createTask, uniqueTitle } from "./helpers";

// SPEC-69, CA1, CA4, CA5 e CA6: gerar, copiar, ver na lista, não ver de novo e revogar.
// O banco é dividido entre os testes (ADR 0005), então cada token tem um nome próprio.

function section(page: Page) {
  return page.getByRole("region", { name: "Tokens de API" });
}

function tokenRow(page: Page, name: string) {
  return section(page)
    .getByRole("list", { name: "Tokens ativos" })
    .getByRole("listitem")
    .filter({ hasText: name });
}

test("gera, copia, lista e revoga um token de API", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const name = uniqueTitle("App de leitura");
  await page.goto("/ajustes");

  // CA1: o token inteiro aparece uma vez, com o aviso e o botão Copiar.
  await section(page).getByLabel("Nome do token").fill(name);
  await section(page).getByRole("button", { name: "Gerar token" }).click();
  const box = section(page).getByRole("region", { name: "Token gerado" });
  await expect(
    box.getByText("Copie agora: este token não será mostrado de novo."),
  ).toBeVisible();
  const token = (await box.getByTestId("created-token").textContent()) ?? "";
  expect(token).toMatch(/^kairo_[A-Za-z0-9_-]{43}$/);

  await box.getByRole("button", { name: "Copiar" }).click();
  await expect(box.getByRole("button", { name: "Copiado" })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(token);

  // CA4: o token entra na lista com o prefixo, a criação e "nunca".
  const row = tokenRow(page, name);
  await expect(row).toContainText(`${token.slice(0, 11)}…`);
  await expect(row).toContainText(/Criado em \d{2}\/\d{2}\/\d{4} \d{2}:\d{2}/);
  await expect(row).toContainText("Último uso: nunca");

  // CA5: fechar e recarregar não mostram mais o token inteiro.
  await box.getByRole("button", { name: "Fechar" }).click();
  await expect(page.getByText(token)).toHaveCount(0);
  await page.reload();
  await expect(tokenRow(page, name)).toBeVisible();
  await expect(page.getByText(token)).toHaveCount(0);
  expect(await page.content()).not.toContain(token);

  // CA6: cancelar mantém; confirmar tira da lista, também depois de recarregar.
  await tokenRow(page, name).getByRole("button", { name: "Revogar" }).click();
  await tokenRow(page, name).getByRole("button", { name: "Cancelar" }).click();
  await expect(tokenRow(page, name)).toBeVisible();

  await tokenRow(page, name).getByRole("button", { name: "Revogar" }).click();
  await expect(tokenRow(page, name)).toContainText(
    `Revogar o token "${name}"? O outro app perde o acesso.`,
  );
  await tokenRow(page, name)
    .getByRole("button", { name: "Confirmar revogação" })
    .click();
  await expect(tokenRow(page, name)).toHaveCount(0);
  await page.reload();
  await expect(section(page)).toBeVisible();
  await expect(tokenRow(page, name)).toHaveCount(0);
});

test("recusa nome vazio sem criar token", async ({ page }) => {
  await page.goto("/ajustes");

  await section(page).getByLabel("Nome do token").fill("   ");
  await section(page).getByRole("button", { name: "Gerar token" }).click();

  await expect(section(page).getByText("Informe um nome")).toBeVisible();
  await expect(
    section(page).getByRole("region", { name: "Token gerado" }),
  ).toHaveCount(0);
});

// SPEC-121, CA3: o grupo Escopo começa em Leitura, o escolhido aparece na linha do token e
// o grupo volta para Leitura depois de gerar.
test("gera tokens com escopo leitura e leitura e conclusão", async ({
  page,
}) => {
  const reader = uniqueTitle("Escopo leitura");
  const completer = uniqueTitle("Escopo conclusão");
  await page.goto("/ajustes");
  const scope = section(page).getByRole("group", { name: "Escopo" });
  const read = scope.getByRole("radio", { name: "Leitura", exact: true });
  const complete = scope.getByRole("radio", { name: "Leitura e conclusão" });
  await expect(read).toBeChecked();

  await section(page).getByLabel("Nome do token").fill(completer);
  await complete.check();
  await section(page).getByRole("button", { name: "Gerar token" }).click();
  await expect(tokenRow(page, completer)).toContainText(
    "Escopo: leitura e conclusão",
  );
  await expect(read).toBeChecked();

  await section(page).getByLabel("Nome do token").fill(reader);
  await section(page).getByRole("button", { name: "Gerar token" }).click();
  await expect(tokenRow(page, reader)).toContainText("Escopo: leitura");
  await expect(tokenRow(page, reader)).not.toContainText(
    "Escopo: leitura e conclusão",
  );
});

// SPEC-121, CA16: um token "Leitura e conclusão" conclui pela API, sem o cookie de sessão,
// e a tarefa aparece concluída na tela depois de recarregar.
test("conclui uma tarefa pela API com token de leitura e conclusão", async ({
  page,
  playwright,
  baseURL,
}) => {
  const name = uniqueTitle("App de tarefas");
  const title = uniqueTitle("Tarefa concluída pela API");

  await page.goto("/ajustes");
  await section(page).getByLabel("Nome do token").fill(name);
  await section(page)
    .getByRole("group", { name: "Escopo" })
    .getByRole("radio", { name: "Leitura e conclusão" })
    .check();
  await section(page).getByRole("button", { name: "Gerar token" }).click();
  const box = section(page).getByRole("region", { name: "Token gerado" });
  const token = (await box.getByTestId("created-token").textContent()) ?? "";
  expect(token).toMatch(/^kairo_[A-Za-z0-9_-]{43}$/);

  await page.goto("/tarefas");
  await createTask(page, { title });
  await expect(
    page.getByRole("checkbox", { name: `Concluir ${title}` }),
  ).toBeVisible();

  const api = await playwright.request.newContext({ baseURL });
  const auth = { authorization: `Bearer ${token}` };
  const listed = await (
    await api.get("/api/v1/tarefas", { headers: auth })
  ).json();
  const item = listed.data.find(
    (candidate: { title: string }) => candidate.title === title,
  );
  expect(item).toBeTruthy();

  const response = await api.post(`/api/v1/tarefas/${item.id}/concluir`, {
    headers: auth,
  });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.data.completedAt).not.toBeNull();
  expect(body.next).toBeNull();
  await api.dispose();

  // As concluídas ficam num <details> fechado, fora da região das abertas.
  await page.reload();
  await expect(
    page.getByRole("checkbox", { name: `Concluir ${title}` }),
  ).toHaveCount(0);
  const completed = page.locator("details").filter({
    has: page.locator("summary", { hasText: /^Concluídas \(\d+\)$/ }),
  });
  await completed.locator("summary").click();
  await expect(
    completed.getByRole("checkbox", { name: `Reabrir ${title}` }),
  ).toBeVisible();
});
