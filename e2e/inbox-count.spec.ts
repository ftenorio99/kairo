import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

import { createTask, uniqueTitle } from "./helpers";
import { E2E_USER } from "./test-user";

// #140: o número da caixa de entrada ao lado de "Tarefas" no menu.

// Os testes dividem o banco e o usuário (ADR 0005), e os anteriores deixam tarefas na
// caixa de entrada. Para a contagem partir de zero, as tarefas abertas sem lista e sem
// data do usuário de teste são excluídas (exclusão lógica) antes de cada teste.
async function emptyInbox() {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) {
    throw new Error(
      "E2E_DATABASE_URL não definida: copie .env.example para .env",
    );
  }
  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`
      update task set deleted_at = now(), updated_at = now()
      where user_id = (select id from "user" where email = ${E2E_USER.email})
        and list_id is null and due_date is null
        and completed_at is null and deleted_at is null`;
  } finally {
    await sql.end();
  }
}

test.beforeEach(emptyInbox);

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: "Principal" });
}

function tasksLink(page: Page) {
  return mainNav(page).getByRole("link", { name: /^Tarefas/ });
}

function captureField(page: Page) {
  return page.getByRole("textbox", { name: "Captura rápida" });
}

// A API da Claude simulada interpreta a frase como tarefa sem data (SPEC-74): ela vai para a
// caixa de entrada depois da confirmação.
async function capture(page: Page, title: string) {
  await captureField(page).fill(title);
  await captureField(page).press("Enter");
  const panel = page.getByRole("group", { name: "Confirmar captura" });
  await expect(panel).toContainText("sem data");
  await panel.getByRole("button", { name: "Salvar" }).click();
  await expect(page.getByText("Tarefa adicionada.")).toBeVisible();
}

// CA6: o número muda depois das ações feitas no app, sem recarregar a página.
test("o número acompanha a captura e a conclusão, sem recarregar a página", async ({
  page,
}) => {
  const first = uniqueTitle("Na entrada");
  const second = uniqueTitle("Na entrada");
  await page.goto("/");
  await expect(tasksLink(page)).toHaveAccessibleName("Tarefas");
  // Uma marca na janela some se a página recarregar.
  await page.evaluate(() => {
    (window as unknown as { kairoNoReload: boolean }).kairoNoReload = true;
  });

  await capture(page, first);
  await expect(tasksLink(page)).toHaveAccessibleName(
    "Tarefas, 1 na caixa de entrada",
  );
  await capture(page, second);
  await expect(tasksLink(page)).toHaveAccessibleName(
    "Tarefas, 2 na caixa de entrada",
  );
  // No computador, o número fica no fim da linha do item.
  await expect(
    tasksLink(page).getByText("2", { exact: true }).filter({ visible: true }),
  ).toHaveCount(1);

  await tasksLink(page).click();
  await expect(page).toHaveURL(/\/tarefas$/);
  await page.getByRole("checkbox", { name: `Concluir ${first}` }).click();
  await expect(tasksLink(page)).toHaveAccessibleName(
    "Tarefas, 1 na caixa de entrada",
  );
  await page.getByRole("checkbox", { name: `Concluir ${second}` }).click();
  await expect(tasksLink(page)).toHaveAccessibleName("Tarefas");
  await expect(tasksLink(page)).toHaveText("Tarefas");

  expect(
    await page.evaluate(
      () => (window as unknown as { kairoNoReload?: boolean }).kairoNoReload,
    ),
  ).toBe(true);
});

// CA5: em 360 px, o número é um selo sobre o ícone e a barra continua com 7 itens numa linha.
test.describe("no celular", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("o selo cabe sem quebrar a barra nem aumentar os itens", async ({
    page,
  }) => {
    await page.goto("/tarefas");
    await createTask(page, { title: uniqueTitle("Selo") });
    await expect(tasksLink(page)).toHaveAccessibleName(
      "Tarefas, 1 na caixa de entrada",
    );

    const badge = tasksLink(page)
      .getByText("1", { exact: true })
      .filter({ visible: true });
    await expect(badge).toHaveCount(1);
    await expect(badge).toBeInViewport();
    await expect(badge).toHaveCSS("font-variant-numeric", "tabular-nums");

    const items = mainNav(page).locator("a:visible");
    await expect(items).toHaveCount(7);
    const boxes = await Promise.all(
      (await items.all()).map(async (item) => (await item.boundingBox())!),
    );
    // Todos na mesma linha e com a mesma altura dos itens sem número.
    for (const box of boxes) {
      expect(box.y).toBeCloseTo(boxes[0].y, 0);
      expect(box.height).toBeCloseTo(boxes[0].height, 0);
      expect(box.height).toBeGreaterThanOrEqual(56);
    }

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});
