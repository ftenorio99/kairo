import { expect, test, type Page } from "@playwright/test";

import { openTask, openTasks, uniqueTitle } from "./helpers";

// SPEC-71: captura rápida em todas as telas logadas e caixa de entrada em /tarefas.

const SCREENS = [
  { path: "/", heading: "kairo" },
  { path: "/semana", heading: "kairo" },
  { path: "/mes", heading: "kairo" },
  { path: "/tarefas", heading: "Tarefas" },
  { path: "/eventos", heading: "Eventos" },
  { path: "/ajustes", heading: "Ajustes" },
];

function captureField(page: Page) {
  return page.getByRole("textbox", { name: "Captura rápida" });
}

// Com a F14 (SPEC-74), o OpenRouter simulado interpreta a frase como tarefa sem data, e a
// captura pede a confirmação antes de salvar.
async function capture(page: Page, title: string) {
  await captureField(page).fill(title);
  await captureField(page).press("Enter");
  const panel = page.getByRole("group", { name: "Confirmar captura" });
  await expect(panel).toContainText("Tarefa");
  await expect(panel).toContainText("sem data");
  await panel.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Tarefa adicionada.")).toBeVisible();
}

// CA1.
test("o campo aparece nas telas logadas", async ({ page }) => {
  for (const screen of SCREENS) {
    await page.goto(screen.path);
    await expect(
      page.getByRole("heading", { level: 1, name: screen.heading }),
    ).toBeVisible();
    await expect(captureField(page)).toBeVisible();
  }
});

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("o login não tem o campo", async ({ page }) => {
    await page.goto("/login");
    await expect(page.getByRole("button", { name: "Entrar" })).toBeVisible();
    await expect(captureField(page)).toHaveCount(0);
  });
});

// CA2, CA6 e CA7.
test("captura na visão do dia, mostra na caixa de entrada e sai dela com uma data", async ({
  page,
}) => {
  const title = uniqueTitle("Capturada");
  await page.goto("/");

  await capture(page, title);
  await expect(page).toHaveURL(/\/$/);
  await expect(captureField(page)).toHaveValue("");
  await expect(captureField(page)).toBeFocused();

  // O filtro leva à caixa de entrada.
  await page.goto("/tarefas");
  const filter = page.getByRole("navigation", { name: "Filtrar por lista" });
  await filter.getByRole("link", { name: "Caixa de entrada" }).click();
  await expect(page).toHaveURL(/\/tarefas\?lista=entrada$/);
  await expect(
    filter.getByRole("link", { name: "Caixa de entrada" }),
  ).toHaveAttribute("aria-current", "page");
  await expect(openTask(page, title)).toBeVisible();

  // Com uma data, a tarefa sai da caixa de entrada e continua em "Todas".
  await openTask(page, title).getByRole("button", { name: "Editar" }).click();
  const editForm = openTasks(page)
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Salvar" }) });
  await editForm.getByLabel("Data").fill("2099-05-20");
  await editForm.getByRole("button", { name: "Salvar" }).click();
  await expect(openTask(page, title)).toHaveCount(0);

  await filter.getByRole("link", { name: "Todas" }).click();
  await expect(openTask(page, title)).toBeVisible();
});

test("em /tarefas, a tarefa capturada aparece sem recarregar", async ({
  page,
}) => {
  const title = uniqueTitle("Capturada aqui");
  await page.goto("/tarefas?lista=entrada");

  await capture(page, title);
  await expect(openTask(page, title)).toBeVisible();
});
