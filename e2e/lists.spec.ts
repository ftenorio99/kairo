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
  taskDialog,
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

// #182: arquivar tira a lista do filtro sem perder as tarefas, e desarquivar a traz de volta.
test("arquiva e desarquiva uma lista sem perder a tarefa", async ({ page }) => {
  const list = uniqueTitle("Antiga");
  const title = uniqueTitle("Guardada");

  await createList(page, list);
  await listFilterLink(page, list).click();
  await expect(listFilterLink(page, list)).toHaveAttribute(
    "aria-current",
    "page",
  );
  await createTask(page, { title });

  // Arquivar com a lista no filtro: a tela volta para "Todas".
  await (
    await managedList(page, list)
  )
    .getByRole("button", { name: "Arquivar", exact: true })
    .click();
  await expect(page).toHaveURL(/\/tarefas$/);
  await closeListManager(page);
  await expect(listFilterLink(page, list)).toHaveCount(0);
  await expect(openTask(page, title)).toContainText(list);

  // Editar e salvar a tarefa não a tira da lista arquivada.
  await openTask(page, title).getByRole("button", { name: "Editar" }).click();
  const editForm = taskDialog(page, "Editar tarefa");
  await editForm.getByRole("button", { name: "Salvar" }).click();
  await expect(editForm).toHaveCount(0);
  await page.reload();
  await expect(openTask(page, title)).toContainText(list);

  await (
    await managedList(page, list)
  )
    .getByRole("button", { name: "Desarquivar" })
    .click();
  await closeListManager(page);
  await listFilterLink(page, list).click();
  await expect(openTask(page, title)).toBeVisible();
});

// #147, CA7: o número de pendentes de cada lista acompanha as mudanças feitas na tela.
test("as pendentes de cada lista acompanham criar, concluir, reabrir, mover e excluir", async ({
  page,
}) => {
  const casa = uniqueTitle("Casa");
  const trabalho = uniqueTitle("Trabalho");
  const first = uniqueTitle("Varrer");
  const second = uniqueTitle("Lavar");

  // O link pelo nome acessível completo, com ou sem o número.
  const filterLink = (name: string) =>
    page
      .getByRole("navigation", { name: "Filtrar por lista" })
      .getByRole("link", { name, exact: true });

  await createList(page, casa);
  await createList(page, trabalho);
  await expect(filterLink(casa)).toBeVisible();
  await expect(filterLink(trabalho)).toBeVisible();

  // Criar: com a lista no filtro, as tarefas nascem nela.
  await listFilterLink(page, casa).click();
  await expect(listFilterLink(page, casa)).toHaveAttribute(
    "aria-current",
    "page",
  );
  await createTask(page, { title: first });
  await expect(filterLink(`${casa}, 1 pendente`)).toBeVisible();
  await createTask(page, { title: second });
  await expect(filterLink(`${casa}, 2 pendentes`)).toBeVisible();
  await expect(filterLink(`${casa}, 2 pendentes`)).toHaveAttribute(
    "aria-current",
    "page",
  );

  // Concluir e reabrir.
  await page.getByRole("checkbox", { name: `Concluir ${first}` }).click();
  await expect(openTask(page, first)).toHaveCount(0);
  await expect(filterLink(`${casa}, 1 pendente`)).toBeVisible();

  await page
    .locator("details")
    .filter({
      has: page.locator("summary", { hasText: /^Concluídas \(\d+\)$/ }),
    })
    .locator("summary")
    .click();
  await page.getByRole("checkbox", { name: `Reabrir ${first}` }).click();
  await expect(openTask(page, first)).toBeVisible();
  await expect(filterLink(`${casa}, 2 pendentes`)).toBeVisible();

  // Mover para outra lista pelo painel de edição.
  await openTask(page, second).getByRole("button", { name: "Editar" }).click();
  const editForm = taskDialog(page, "Editar tarefa");
  await editForm.getByLabel("Lista").selectOption({ label: trabalho });
  await editForm.getByRole("button", { name: "Salvar" }).click();
  await expect(editForm).toHaveCount(0);
  await expect(filterLink(`${casa}, 1 pendente`)).toBeVisible();
  await expect(filterLink(`${trabalho}, 1 pendente`)).toBeVisible();

  // Excluir a última pendente da lista: o número some.
  const item = openTask(page, first);
  await item.getByRole("button", { name: "Excluir" }).click();
  await item.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(item).toHaveCount(0);
  await expect(filterLink(casa)).toBeVisible();
  await expect(filterLink(casa)).toHaveText(casa);
  await expect(filterLink(`${trabalho}, 1 pendente`)).toBeVisible();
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
      row.getByRole("button", { name: "Arquivar" }),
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
