import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import {
  closeListManager,
  createList,
  createTask,
  listFilterLink,
  managedList,
  openTask,
  openTasks,
  uniqueTitle,
} from "./helpers";

test.beforeEach(async ({ page }) => {
  await page.goto("/tarefas");
});

test("cria, filtra, renomeia e exclui uma lista sem perder a tarefa", async ({
  page,
}) => {
  const list = uniqueTitle("Casa");
  const inList = uniqueTitle("Na lista");
  const loose = uniqueTitle("Solta");

  // Com "Todas" no filtro, a tarefa nasce sem lista.
  await createTask(page, { title: loose });
  await createList(page, list);

  // Com a lista no filtro, a tarefa nasce nela só com o título.
  await listFilterLink(page, list).click();
  await expect(page).toHaveURL(/\/tarefas\?lista=/);
  await expect(listFilterLink(page, list)).toHaveAttribute(
    "aria-current",
    "page",
  );
  await createTask(page, { title: inList });
  await expect(openTask(page, inList)).toContainText(list);
  await expect(openTasks(page).getByText(loose)).toHaveCount(0);

  // O filtro sobrevive ao recarregar.
  await page.reload();
  await expect(openTask(page, inList)).toBeVisible();
  await expect(openTasks(page).getByText(loose)).toHaveCount(0);

  // "Sem lista" mostra a solta e esconde a da lista.
  await listFilterLink(page, "Sem lista").click();
  await expect(page).toHaveURL(/\?lista=sem-lista$/);
  await expect(openTask(page, loose)).toBeVisible();
  await expect(openTasks(page).getByText(inList)).toHaveCount(0);

  // Renomear: o nome novo aparece no filtro e na tarefa.
  const renamed = uniqueTitle("Lar");
  await (
    await managedList(page, list)
  )
    .getByRole("button", { name: "Renomear" })
    .click();
  // Só um item fica em modo de renomeação por vez.
  await page.getByLabel("Nome da lista").fill(renamed);
  await page.getByRole("button", { name: "Salvar" }).click();
  await closeListManager(page);
  await expect(listFilterLink(page, renamed)).toBeVisible();
  await expect(listFilterLink(page, list)).toHaveCount(0);

  await listFilterLink(page, renamed).click();
  await expect(openTask(page, inList)).toContainText(renamed);

  // Excluir com a lista no filtro: o aviso conta a tarefa, e a tela volta para "Todas".
  const row = await managedList(page, renamed);
  await row.getByRole("button", { name: "Excluir" }).click();
  await expect(row).toContainText("1 tarefa vai ficar sem lista.");
  await row.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(page).toHaveURL(/\/tarefas$/);
  await closeListManager(page);
  await expect(listFilterLink(page, renamed)).toHaveCount(0);

  // A tarefa continua lá, agora sem lista.
  await page.reload();
  await listFilterLink(page, "Sem lista").click();
  await expect(openTask(page, inList)).toBeVisible();
  await expect(openTask(page, inList)).not.toContainText(renamed);
});

// #146: o número de pendentes muda sem recarregar a página.
test("o filtro mostra quantas tarefas pendentes a lista tem", async ({
  page,
}) => {
  const list = uniqueTitle("Pendentes");
  const title = uniqueTitle("Contada");
  await createList(page, list);
  await expect(listFilterLink(page, list)).toHaveAccessibleName(list);

  await listFilterLink(page, list).click();
  await expect(listFilterLink(page, list)).toHaveAttribute(
    "aria-current",
    "page",
  );
  await createTask(page, { title });
  await expect(listFilterLink(page, list)).toHaveAccessibleName(
    `${list}, 1 pendente`,
  );

  await page.getByRole("checkbox", { name: `Concluir ${title}` }).click();
  await expect(listFilterLink(page, list)).toHaveAccessibleName(list);
});

test("um filtro de lista inválido mostra 'Lista não encontrada.'", async ({
  page,
}) => {
  await page.goto("/tarefas?lista=nao-existe");

  // O Next também tem um role="alert" (o anunciador de rotas), então a busca é pelo texto.
  await expect(page.getByText("Lista não encontrada.")).toBeVisible();
  await expect(openTasks(page)).toHaveCount(0);

  await page.getByRole("link", { name: "Ver todas" }).click();
  await expect(page).toHaveURL(/\/tarefas$/);
  await expect(listFilterLink(page, "Todas")).toHaveAttribute(
    "aria-current",
    "page",
  );
});

test.describe("em 360 px de largura", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  async function expectNoHorizontalScroll(page: Page) {
    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  }

  test("o filtro e a gestão de listas cabem, com um nome de 50 caracteres", async ({
    page,
  }) => {
    // 50 caracteres sem espaços, únicos por execução.
    const name = "L".repeat(42) + randomUUID().slice(0, 8);
    await createList(page, name);
    await listFilterLink(page, name).click();
    // Trocar de filtro recria o formulário: espera a navegação antes de digitar.
    await expect(listFilterLink(page, name)).toHaveAttribute(
      "aria-current",
      "page",
    );
    await createTask(page, { title: uniqueTitle("Celular") });

    const filterBox = await listFilterLink(page, name).boundingBox();
    expect(filterBox).not.toBeNull();
    expect(filterBox!.x).toBeGreaterThanOrEqual(0);
    expect(filterBox!.x + filterBox!.width).toBeLessThanOrEqual(360);

    const row = await managedList(page, name);
    await expectNoHorizontalScroll(page);

    const buttons = [
      row.getByRole("button", { name: "Renomear" }),
      row.getByRole("button", { name: "Excluir" }),
      page.getByRole("button", { name: "Criar lista" }),
    ];
    for (const control of buttons) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    }

    await row.getByRole("button", { name: "Renomear" }).click();
    await expect(page.getByLabel("Nome da lista")).toBeVisible();
    await expectNoHorizontalScroll(page);
  });
});
