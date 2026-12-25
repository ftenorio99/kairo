import { expect, test, type Page } from "@playwright/test";

import { openTask, taskDialog, uniqueTitle } from "./helpers";

// SPEC-71: captura rápida e caixa de entrada em /tarefas. Desde a #105, o campo só
// aparece em Hoje e Semana.

const WITH_CAPTURE: ReadonlyArray<{ path: string; heading: string | RegExp }> =
  [
    { path: "/", heading: /^Hoje · / },
    { path: "/semana", heading: /\d/ },
  ];

const WITHOUT_CAPTURE: ReadonlyArray<{
  path: string;
  heading: string | RegExp;
}> = [
  { path: "/mes", heading: / de \d{4}$/ },
  { path: "/tarefas", heading: "Tarefas" },
  { path: "/eventos", heading: "Eventos" },
  { path: "/busca", heading: "Buscar" },
  { path: "/ajustes", heading: "Ajustes" },
];

function captureField(page: Page) {
  return page.getByRole("textbox", { name: "Captura rápida" });
}

// Com a F14 (SPEC-74), a API da Claude simulada interpreta a frase como tarefa sem data, e a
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

// CA1, ajustado pela #105.
test("o campo aparece só em Hoje e Semana", async ({ page }) => {
  for (const screen of WITH_CAPTURE) {
    await page.goto(screen.path);
    await expect(
      page.getByRole("heading", { level: 1, name: screen.heading }),
    ).toBeVisible();
    await expect(captureField(page)).toBeVisible();
  }
  for (const screen of WITHOUT_CAPTURE) {
    await page.goto(screen.path);
    await expect(
      page.getByRole("heading", { level: 1, name: screen.heading }),
    ).toBeVisible();
    await expect(captureField(page)).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Adicionar", exact: true }),
    ).toHaveCount(0);
  }
});

test("o texto digitado continua ao ir de Hoje para Semana", async ({
  page,
}) => {
  await page.goto("/");
  // Sem esperar a hidratação, o clique no link pode virar navegação completa e perder o
  // rascunho (teste instável, #195).
  await page.waitForLoadState("networkidle");
  await captureField(page).fill("rascunho da captura");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Semana" })
    .click();
  await expect(page).toHaveURL(/\/semana$/);
  await expect(captureField(page)).toHaveValue("rascunho da captura");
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
  const editForm = taskDialog(page, "Editar tarefa");
  await editForm.getByLabel("Data").fill("2099-05-20");
  await editForm.getByRole("button", { name: "Salvar" }).click();
  await expect(openTask(page, title)).toHaveCount(0);

  await filter.getByRole("link", { name: "Todas" }).click();
  await expect(openTask(page, title)).toBeVisible();
});
