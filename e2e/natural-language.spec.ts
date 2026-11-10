import { expect, test, type Page } from "@playwright/test";

import { openTask, uniqueTitle } from "./helpers";

// SPEC-74: linguagem natural na captura rápida, com o OpenRouter simulado
// (e2e/mocks/openrouter-server.ts), que nunca chama a API real.

function captureField(page: Page) {
  return page.getByRole("textbox", { name: "Captura rápida" });
}

function panel(page: Page) {
  return page.getByRole("group", { name: "Confirmar captura" });
}

async function send(page: Page, phrase: string) {
  await captureField(page).fill(phrase);
  await captureField(page).press("Enter");
}

// Amanhã em America/Sao_Paulo, como o app calcula "hoje".
function tomorrowInSaoPaulo() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  const value = new Date(`${today}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + 1);
  return value.toISOString().slice(0, 10);
}

// CA10.
test("uma frase com data e hora vira um evento depois do Salvar", async ({
  page,
}) => {
  const title = uniqueTitle("Dentista");
  await page.goto("/");

  await send(page, `${title.toLowerCase()} amanhã 15h`);
  await expect(panel(page)).toContainText("Evento");
  await expect(panel(page)).toContainText(title);
  await expect(panel(page)).toContainText("15:00–16:00");

  await panel(page).getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Evento adicionado.")).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(captureField(page)).toHaveValue("");

  await page.goto(`/?dia=${tomorrowInSaoPaulo()}`);
  await expect(page.getByText(title).first()).toBeVisible();
});

// CA10.
test("Cancelar não grava a tarefa e mantém a frase", async ({ page }) => {
  const phrase = uniqueTitle("comprar pão");
  await page.goto("/");

  await send(page, phrase);
  await expect(panel(page)).toContainText("Tarefa");
  await expect(panel(page)).toContainText("sem data");

  await panel(page).getByRole("button", { name: "Cancelar" }).click();
  await expect(panel(page)).toHaveCount(0);
  await expect(captureField(page)).toHaveValue(phrase);

  await page.goto("/tarefas?lista=entrada");
  await expect(openTask(page, phrase)).toHaveCount(0);
});

// CA11.
test("com o provedor em erro, a frase vira tarefa na caixa de entrada", async ({
  page,
}) => {
  const phrase = uniqueTitle("falha-simulada");
  await page.goto("/");

  await send(page, phrase);
  await expect(
    page.getByText(
      "Não deu para interpretar a frase: ela foi salva como tarefa na caixa de entrada.",
    ),
  ).toBeVisible();
  await expect(panel(page)).toHaveCount(0);
  await expect(captureField(page)).toHaveValue("");
  await page.goto("/tarefas?lista=entrada");
  await expect(openTask(page, phrase)).toBeVisible();
});
