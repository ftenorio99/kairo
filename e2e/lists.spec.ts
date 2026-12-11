import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";
import postgres from "postgres";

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

// #148: as pendentes ao lado de cada lista. Cada teste cria listas com nome único.

// O nome acessível do link da lista com `total` tarefas abertas.
async function expectPending(page: Page, list: string, total: number) {
  const suffix =
    total === 0 ? "" : `, ${total} ${total === 1 ? "pendente" : "pendentes"}`;
  await expect(listFilterLink(page, list)).toHaveAccessibleName(
    `${list}${suffix}`,
  );
}

async function selectFilter(page: Page, name: string) {
  await listFilterLink(page, name).click();
  // Trocar de filtro recria o formulário: espera a navegação antes de digitar.
  await expect(listFilterLink(page, name)).toHaveAttribute(
    "aria-current",
    "page",
  );
}

async function moveTask(page: Page, title: string, list: string) {
  await openTask(page, title).getByRole("button", { name: "Editar" }).click();
  const dialog = taskDialog(page, "Editar tarefa");
  await dialog.getByLabel("Lista").selectOption({ label: list });
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);
}

async function deleteOpenTask(page: Page, title: string) {
  const item = openTask(page, title);
  await item.getByRole("button", { name: "Excluir" }).click();
  await item.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(openTask(page, title)).toHaveCount(0);
}

// CA5.
test("o número acompanha criar, concluir, reabrir e excluir, sem recarregar", async ({
  page,
}) => {
  const list = uniqueTitle("Contagem");
  const first = uniqueTitle("Primeira");
  const second = uniqueTitle("Segunda");
  await createList(page, list);
  await selectFilter(page, list);
  // Uma marca na janela some se a página recarregar.
  await page.evaluate(() => {
    (window as unknown as { kairoNoReload: boolean }).kairoNoReload = true;
  });

  await createTask(page, { title: first });
  await expectPending(page, list, 1);
  await createTask(page, { title: second });
  await expectPending(page, list, 2);

  await page.getByRole("checkbox", { name: `Concluir ${first}` }).click();
  await expectPending(page, list, 1);
  // As concluídas ficam numa seção recolhida.
  await page.locator("summary", { hasText: "Concluídas" }).click();
  await page.getByRole("checkbox", { name: `Reabrir ${first}` }).click();
  await expectPending(page, list, 2);

  await deleteOpenTask(page, first);
  await expectPending(page, list, 1);
  await deleteOpenTask(page, second);
  await expectPending(page, list, 0);

  expect(
    await page.evaluate(
      () => (window as unknown as { kairoNoReload?: boolean }).kairoNoReload,
    ),
  ).toBe(true);
});

// CA6.
test("mover a tarefa atualiza a lista de origem e a de destino", async ({
  page,
}) => {
  const origin = uniqueTitle("Origem");
  const target = uniqueTitle("Destino");
  const moved = uniqueTitle("Movida");
  await createList(page, origin);
  await createList(page, target);
  await selectFilter(page, origin);
  await createTask(page, { title: moved });
  await createTask(page, { title: uniqueTitle("Fica") });
  await expectPending(page, origin, 2);
  await expectPending(page, target, 0);

  await moveTask(page, moved, target);
  await expectPending(page, origin, 1);
  await expectPending(page, target, 1);

  await selectFilter(page, target);
  await moveTask(page, moved, "Sem lista");
  await expectPending(page, origin, 1);
  await expectPending(page, target, 0);
});

// CA8.
test("o filtro selecionado não muda os números das listas", async ({
  page,
}) => {
  const one = uniqueTitle("Uma");
  const two = uniqueTitle("Duas");
  await createList(page, one);
  await createList(page, two);
  await selectFilter(page, one);
  await createTask(page, { title: uniqueTitle("A") });
  await expectPending(page, one, 1);
  await selectFilter(page, two);
  await createTask(page, { title: uniqueTitle("B") });
  await createTask(page, { title: uniqueTitle("C") });

  await expectPending(page, one, 1);
  await expectPending(page, two, 2);
  await selectFilter(page, "Caixa de entrada");
  await expectPending(page, one, 1);
  await expectPending(page, two, 2);
});

// CA9: o outro usuário é criado direto no banco, com uma lista e uma tarefa dele e uma
// tarefa dele apontando para a lista do usuário de teste.
test("listas e tarefas de outro usuário não aparecem nem contam", async ({
  page,
}) => {
  const url = process.env.E2E_DATABASE_URL;
  if (!url) throw new Error("E2E_DATABASE_URL não definida");
  const mine = uniqueTitle("Minha");
  const theirs = uniqueTitle("Alheia");
  const otherId = randomUUID();
  const theirListId = randomUUID();
  await createList(page, mine);
  await selectFilter(page, mine);
  await createTask(page, { title: uniqueTitle("Minha tarefa") });

  const sql = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await sql`insert into "user" (id, name, email)
      values (${otherId}, 'Outro', ${`${otherId}@kairo.test`})`;
    await sql`insert into task_list (id, user_id, name)
      values (${theirListId}, ${otherId}, ${theirs})`;
    await sql`insert into task (id, user_id, title, list_id)
      values (${randomUUID()}, ${otherId}, 'alheia', ${theirListId})`;
    await sql`insert into task (id, user_id, title, list_id)
      select ${randomUUID()}, ${otherId}, 'intrusa', id from task_list
      where name = ${mine}`;

    await page.goto("/tarefas");
    await expectPending(page, mine, 1);
    await expect(page.getByText(theirs)).toHaveCount(0);

    await page.goto(`/tarefas?lista=${theirListId}`);
    await expect(page.getByText("Lista não encontrada.")).toBeVisible();
    await expectPending(page, mine, 1);
    await expect(page.getByText(theirs)).toHaveCount(0);
  } finally {
    // As listas e tarefas dele saem em cascata.
    await sql`delete from "user" where id = ${otherId}`;
    await sql.end();
  }
});

// CA10.
test("nome com HTML aparece como texto e tarefa sem título não conta", async ({
  page,
}) => {
  const name = uniqueTitle("<img src=x onerror=alert(1)>");
  const dialogs: string[] = [];
  page.on("dialog", async (dialog) => {
    dialogs.push(dialog.message());
    await dialog.dismiss();
  });
  await createList(page, name);
  await selectFilter(page, name);
  await createTask(page, { title: uniqueTitle("Com título") });
  await expectPending(page, name, 1);
  await expect(page.locator('img[src="x"]')).toHaveCount(0);

  const form = page.getByRole("region", { name: "Nova tarefa" });
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(form.getByText("Informe o título.")).toBeVisible();
  await expectPending(page, name, 1);
  expect(dialogs).toEqual([]);
});

// CA12.
test("um duplo clique em Adicionar cria uma tarefa só", async ({ page }) => {
  const list = uniqueTitle("Duplo");
  const title = uniqueTitle("Uma vez");
  await createList(page, list);
  await selectFilter(page, list);

  const form = page.getByRole("region", { name: "Nova tarefa" });
  await form.getByLabel("Título").fill(title);
  await form.getByRole("button", { name: "Adicionar", exact: true }).dblclick();

  await expect(openTask(page, title)).toHaveCount(1);
  await expectPending(page, list, 1);
  await page.reload();
  await expect(openTask(page, title)).toHaveCount(1);
  await expectPending(page, list, 1);
});

// CA11.
test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("/tarefas leva para o login sem mostrar listas", async ({ page }) => {
    await page.goto("/tarefas");

    await expect(page).toHaveURL("/login");
    await expect(
      page.getByRole("navigation", { name: "Filtrar por lista" }),
    ).toHaveCount(0);
  });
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

    // #148, CA13: com o número ao lado do nome longo, nada rola para o lado.
    await expectPending(page, name, 1);
    await expectNoHorizontalScroll(page);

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
