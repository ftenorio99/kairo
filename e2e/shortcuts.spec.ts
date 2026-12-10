import { expect, test, type Locator, type Page } from "@playwright/test";

import {
  createList,
  listFilterLink,
  openTask,
  taskDialog,
  uniqueTitle,
} from "./helpers";

// SPEC-133: atalhos de teclado no computador (F22).

// O listener só existe depois da hidratação: logo depois de carregar a página, a tecla é
// repetida até o efeito aparecer. Repetir não muda o resultado, porque cada atalho só leva
// a um endereço ou abre um único painel.
async function pressUntil(page: Page, key: string, done: () => Promise<void>) {
  await expect(async () => {
    await page.keyboard.press(key);
    await done();
  }).toPass({ intervals: [250, 500, 1000] });
}

// Marca a página atual, para saber se uma tecla a recarregou.
async function markPage(page: Page) {
  await page.evaluate(() => {
    (window as unknown as { __shortcutMark: boolean }).__shortcutMark = true;
  });
}

async function expectSamePage(page: Page) {
  expect(
    await page.evaluate(
      () =>
        (window as unknown as { __shortcutMark?: boolean }).__shortcutMark ??
        false,
    ),
  ).toBe(true);
}

function searchField(page: Page) {
  return page
    .getByRole("search")
    .getByRole("searchbox", { name: "Buscar tarefas e eventos" });
}

async function expectAllSelected(field: Locator, text: string) {
  await expect(field).toHaveValue(text);
  expect(
    await field.evaluate((input: HTMLInputElement) => [
      input.selectionStart,
      input.selectionEnd,
    ]),
  ).toEqual([0, text.length]);
}

// CA1 e CA7: N fora de /tarefas leva para lá com o painel aberto e vazio, e criar fecha o
// painel e mostra a tarefa na lista.
test("N abre o painel Nova tarefa de outra tela e cria a tarefa", async ({
  page,
}) => {
  const title = uniqueTitle("Atalho N");
  await page.goto("/mes");
  await expect(
    page.getByRole("heading", { level: 1, name: / de \d{4}$/ }),
  ).toBeVisible();

  const dialog = taskDialog(page, "Nova tarefa");
  await pressUntil(page, "n", async () => {
    await expect(dialog).toBeVisible({ timeout: 1000 });
  });
  await expect(page).toHaveURL(/\/tarefas$/);
  await expect(dialog.getByLabel("Título")).toHaveValue("");

  await dialog.getByLabel("Título").fill(title);
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(openTask(page, title)).toBeVisible();
});

// CA1, CA6 e CA7: em /tarefas?lista=, N fica na lista e o painel vem com ela; um Esc fecha
// só o painel, sem navegar e sem criar nada.
test("N em uma lista pré-seleciona a lista, e o Esc fecha sem criar", async ({
  page,
}) => {
  const list = uniqueTitle("Lista atalho");
  await page.goto("/tarefas");
  await createList(page, list);
  await listFilterLink(page, list).click();
  await expect(page).toHaveURL(/\/tarefas\?lista=/);
  const url = page.url();
  const openCount = await page
    .getByRole("region", { name: "Tarefas abertas" })
    .getByRole("listitem")
    .count();

  const dialog = taskDialog(page, "Nova tarefa");
  await page.keyboard.press("n");
  await expect(dialog).toBeVisible();
  expect(page.url()).toBe(url);
  await expect(dialog.getByLabel("Título")).toHaveValue("");
  await expect(dialog.getByLabel("Lista").locator("option:checked")).toHaveText(
    list,
  );

  await dialog.getByLabel("Título").fill("não deve ser criada");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(url);
  await expect(
    page.getByRole("region", { name: "Tarefas abertas" }).getByRole("listitem"),
  ).toHaveCount(openCount);

  // Com nada aberto, o Esc não faz nada.
  await page.keyboard.press("Escape");
  expect(page.url()).toBe(url);
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

// CA2: K leva à busca com o foco no campo; já na busca, só foca e seleciona o texto, sem
// recarregar; entrar pela navegação não foca.
test("K leva à busca com o foco no campo", async ({ page }) => {
  await page.goto("/tarefas");
  await expect(
    page.getByRole("heading", { level: 1, name: "Tarefas" }),
  ).toBeVisible();

  await pressUntil(page, "k", async () => {
    await expect(page).toHaveURL(/\/busca$/, { timeout: 1000 });
  });
  await expect(searchField(page)).toBeFocused();

  // Uma busca feita, o foco sai do campo, e o K volta a ele selecionando o texto.
  await searchField(page).fill("mercado");
  await searchField(page).press("Enter");
  await expect(page).toHaveURL(/\/busca\?q=mercado$/);
  await page.getByRole("heading", { level: 1, name: "Buscar" }).click();
  await expect(searchField(page)).not.toBeFocused();
  await pressUntil(page, "K", async () => {
    await expect(searchField(page)).toBeFocused({ timeout: 1000 });
  });
  await markPage(page);
  await page.getByRole("heading", { level: 1, name: "Buscar" }).click();
  await page.keyboard.press("K");
  await expect(searchField(page)).toBeFocused();
  await expectAllSelected(searchField(page), "mercado");
  await expect(page).toHaveURL(/\/busca\?q=mercado$/);
  await expectSamePage(page);

  // Pela navegação, o campo fica sem foco.
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Buscar" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Buscar" }),
  ).toBeVisible();
  await expect(searchField(page)).not.toBeFocused();
});

// CA3: T leva a Hoje sem ?dia= e M ao mês atual; na tela de destino, nada muda.
test("T leva a Hoje e M leva ao Mês", async ({ page }) => {
  await page.goto("/?dia=2099-01-15");
  await expect(
    page.getByRole("heading", { level: 1, name: "qui., 15 de jan. de 2099" }),
  ).toBeVisible();

  await pressUntil(page, "t", async () => {
    await expect(page).toHaveURL(/\/$/, { timeout: 1000 });
  });

  await page.keyboard.press("m");
  await expect(page).toHaveURL(/\/mes$/);
  await expect(
    page.getByRole("heading", { level: 1, name: / de \d{4}$/ }),
  ).toBeVisible();

  await markPage(page);
  await page.keyboard.press("M");
  await expect(page).toHaveURL(/\/mes$/);
  await expectSamePage(page);

  await page.keyboard.press("T");
  await expect(page).toHaveURL(/\/$/);
  await expect(
    page.getByRole("heading", { level: 1, name: /^Hoje · / }),
  ).toBeVisible();
});

// CA5: digitar nos campos grava o texto inteiro, sem trocar de tela nem abrir painel.
test("digitar nos campos não dispara os atalhos", async ({ page }) => {
  const phrase = "nota tarefa mês";

  // As telas são abertas pelos próprios atalhos, para o listener já estar ativo quando se
  // digita.
  await page.goto("/mes");
  await expect(
    page.getByRole("heading", { level: 1, name: / de \d{4}$/ }),
  ).toBeVisible();
  await pressUntil(page, "t", async () => {
    await expect(page).toHaveURL(/\/$/, { timeout: 1000 });
  });
  const capture = page.getByRole("textbox", { name: "Captura rápida" });
  await capture.click();
  await capture.pressSequentially(phrase);
  await expect(capture).toHaveValue(phrase);
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("heading", { level: 1, name: /^Hoje · / }).click();
  await page.keyboard.press("k");
  await expect(page).toHaveURL(/\/busca$/);
  await expect(searchField(page)).toBeFocused();
  await searchField(page).pressSequentially(phrase);
  await expect(searchField(page)).toHaveValue(phrase);
  await expect(page).toHaveURL(/\/busca$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("heading", { level: 1, name: "Buscar" }).click();
  await page.keyboard.press("n");
  await expect(taskDialog(page, "Nova tarefa")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/tarefas$/);
  const row = page.getByRole("region", { name: "Nova tarefa" });
  await row.getByLabel("Título").click();
  await row.getByLabel("Título").pressSequentially(phrase);
  await expect(row.getByLabel("Título")).toHaveValue(phrase);
  await expect(page).toHaveURL(/\/tarefas$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);

  // No painel do formulário de tarefa.
  await row.getByRole("button", { name: "Mais detalhes" }).click();
  const dialog = taskDialog(page, "Nova tarefa");
  await dialog.getByLabel("Título").fill("");
  await dialog.getByLabel("Título").pressSequentially(phrase);
  await expect(dialog.getByLabel("Título")).toHaveValue(phrase);
  await expect(page).toHaveURL(/\/tarefas$/);
  await expect(page.getByRole("dialog")).toHaveCount(1);
});

// SPEC-135, CA6: a partir de Hoje, S mostra a visão da semana e L a tela de tarefas.
test("S leva à Semana e L leva às Tarefas a partir de Hoje", async ({
  page,
}) => {
  // "10 a 16 de nov.", "27 de out. a 2 de nov." ou com o ano, na virada (formatWeekTitle).
  const weekHeading = page.getByRole("heading", {
    level: 1,
    name: /^\d{1,2}( de [^ ]+)?( de \d{4})? a \d{1,2} de [^ ]+( de \d{4})?$/,
  });
  const todayHeading = page.getByRole("heading", {
    level: 1,
    name: /^Hoje · /,
  });

  await page.goto("/");
  await expect(todayHeading).toBeVisible();
  await pressUntil(page, "s", async () => {
    await expect(page).toHaveURL(/\/semana$/, { timeout: 1000 });
  });
  await expect(weekHeading).toBeVisible();

  await page.keyboard.press("t");
  await expect(page).toHaveURL(/\/$/);
  await expect(todayHeading).toBeVisible();

  await page.keyboard.press("L");
  await expect(page).toHaveURL(/\/tarefas$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Tarefas" }),
  ).toBeVisible();
});

// SPEC-135, CA6: com o foco no campo da busca, s e l viram texto, sem trocar de tela.
test("digitar s e l na busca não dispara os atalhos", async ({ page }) => {
  const phrase = "sl salada leve SL";

  // A busca é aberta pelo próprio atalho, para o listener já estar ativo quando se digita.
  await page.goto("/");
  await expect(
    page.getByRole("heading", { level: 1, name: /^Hoje · / }),
  ).toBeVisible();
  await pressUntil(page, "k", async () => {
    await expect(page).toHaveURL(/\/busca$/, { timeout: 1000 });
  });
  await expect(searchField(page)).toBeFocused();

  await searchField(page).pressSequentially(phrase);
  await expect(searchField(page)).toHaveValue(phrase);
  await expect(page).toHaveURL(/\/busca$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Buscar" }),
  ).toBeVisible();
});

// SPEC-137, CA1, CA3 e CA5: o ? (Shift + /, como no teclado americano e no ABNT2) abre a
// lista de atalhos sem navegar; com ela aberta, T não troca de tela; Esc, o botão Fechar e
// o clique no véu fecham, e a URL continua a mesma.
test("? abre a lista de atalhos, que fecha com Esc, Fechar ou o véu", async ({
  page,
}) => {
  await page.goto("/mes");
  await expect(
    page.getByRole("heading", { level: 1, name: / de \d{4}$/ }),
  ).toBeVisible();
  const url = page.url();
  await markPage(page);

  const dialog = page.getByRole("dialog", { name: "Atalhos de teclado" });
  await pressUntil(page, "Shift+Slash", async () => {
    await expect(dialog).toBeVisible({ timeout: 1000 });
  });
  expect(page.url()).toBe(url);
  await expect(dialog.getByRole("listitem")).toHaveCount(7);

  // Com o painel aberto, os outros atalhos não disparam.
  await page.keyboard.press("t");
  await expect(dialog).toBeVisible();
  expect(page.url()).toBe(url);

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(url);

  await page.keyboard.press("Shift+Slash");
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Fechar" }).click();
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(url);

  // O painel fica à direita no computador: o clique à esquerda cai no véu.
  await page.keyboard.press("Shift+Slash");
  await expect(dialog).toBeVisible();
  await page.mouse.click(20, 300);
  await expect(dialog).toHaveCount(0);
  expect(page.url()).toBe(url);
  await expectSamePage(page);
});
