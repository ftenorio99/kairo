import { expect, test, type Locator, type Page } from "@playwright/test";

import { addDays } from "@/lib/agenda/dates";
import { formatDue, nowInSaoPaulo, todayInSaoPaulo } from "@/lib/tasks/format";

import {
  createList,
  createTask,
  listFilterLink,
  openNewTaskDialog,
  openTask,
  openTasks,
  taskDialog,
  uniqueTitle,
} from "./helpers";
import { E2E_USER } from "./test-user";

// As tarefas concluídas ficam num <details> fechado, fora da região das abertas.
function completedSection(page: Page) {
  return page.locator("details").filter({
    has: page.locator("summary", { hasText: /^Concluídas \(\d+\)$/ }),
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto("/tarefas");
});

test("cria, edita, conclui, reabre e exclui uma tarefa", async ({ page }) => {
  const title = uniqueTitle("Fluxo");
  await createTask(page, { title });

  // Editar: título novo, data e hora.
  const edited = uniqueTitle("Fluxo editado");
  await openTask(page, title).getByRole("button", { name: "Editar" }).click();
  const editForm = taskDialog(page, "Editar tarefa");
  await editForm.getByLabel("Título").fill(edited);
  await editForm.getByLabel("Data").fill("2099-03-10");
  await editForm.getByLabel("Hora").fill("09:30");
  await editForm.getByRole("button", { name: "Salvar" }).click();

  const item = openTask(page, edited);
  await expect(item).toBeVisible();
  await expect(item).toContainText(
    formatDue("2099-03-10", "09:30", todayInSaoPaulo())!,
  );
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);

  // Concluir: sai das abertas e aparece em "Concluídas".
  await page.getByRole("checkbox", { name: `Concluir ${edited}` }).click();
  await expect(item).toHaveCount(0);
  const completed = completedSection(page);
  await completed.locator("summary").click();
  const completedItem = completed
    .getByRole("listitem")
    .filter({ hasText: edited });
  await expect(completedItem).toBeVisible();
  await expect(completedItem).toContainText("concluída hoje");

  // Reabrir: volta para as abertas.
  await page.getByRole("checkbox", { name: `Reabrir ${edited}` }).click();
  await expect(item).toBeVisible();
  await expect(completedItem).toHaveCount(0);

  // Excluir: o primeiro clique só pede confirmação.
  await item.getByRole("button", { name: "Excluir" }).click();
  await expect(item).toBeVisible();
  await expect(
    item.getByRole("button", { name: "Confirmar exclusão" }),
  ).toBeVisible();
  await item.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(item).toHaveCount(0);

  // Depois de recarregar, a tarefa não aparece em lugar nenhum: foi excluída no servidor.
  await page.reload();
  await expect(openTasks(page)).toBeVisible();
  await expect(page.getByText(edited)).toHaveCount(0);
});

// SPEC-51, CA8: concluir uma tarefa semanal cria a próxima, 7 dias depois.
test("concluir uma tarefa recorrente cria a próxima da série", async ({
  page,
}) => {
  const title = uniqueTitle("Semanal");
  const today = todayInSaoPaulo();
  const form = await openNewTaskDialog(page, title);
  await form.getByLabel("Data").fill(today);
  await form.getByLabel("Repetir", { exact: true }).selectOption("weekly");
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();

  const current = openTask(page, title);
  await expect(current).toContainText("Repete toda semana");
  // SPEC-92, CA8: a tarefa de hoje mostra "Hoje" no chip, no lugar da data.
  await expect(current.locator('[data-slot="due-chip"]')).toHaveText("Hoje");

  await page.getByRole("checkbox", { name: `Concluir ${title}` }).click();

  // A próxima nasce nas abertas, com a data da semana seguinte e a mesma regra.
  const next = openTask(page, title);
  const nextDue = formatDue(addDays(today, 7), null, today)!;
  await expect(next).toContainText(nextDue);
  await expect(next).toHaveCount(1);
  await expect(next).toContainText("Repete toda semana");

  // A concluída vai para "Concluídas", sem a regra.
  const completed = completedSection(page);
  await completed.locator("summary").click();
  const completedItem = completed
    .getByRole("listitem")
    .filter({ hasText: title });
  await expect(completedItem).toHaveCount(1);
  await expect(completedItem).not.toContainText("Repete");
});

test("ordena as abertas por data, com as sem data no fim", async ({ page }) => {
  // Datas em 2099, para o resultado não depender do dia em que o teste roda.
  const a = uniqueTitle("Ordem A sem data");
  const b = uniqueTitle("Ordem B dia 2 sem hora");
  const c = uniqueTitle("Ordem C dia 2 9h");
  const d = uniqueTitle("Ordem D dia 1 18h");

  await createTask(page, { title: a });
  await createTask(page, { title: b, dueDate: "2099-01-02" });
  await createTask(page, { title: c, dueDate: "2099-01-02", dueTime: "09:00" });
  await createTask(page, { title: d, dueDate: "2099-01-01", dueTime: "18:00" });

  // Outros testes podem ter deixado tarefas: confere só a ordem relativa destas quatro.
  const texts = await openTasks(page).getByRole("listitem").allInnerTexts();
  const position = (title: string) =>
    texts.findIndex((text) => text.includes(title));
  const order = [a, b, c, d].sort((x, y) => position(x) - position(y));

  expect(order).toEqual([d, b, c, a]);
});

// SPEC-125: ordem manual das abertas, dentro do mesmo vencimento.
test.describe("reordenar arrastando", () => {
  // Ordem relativa das tarefas indicadas na região das abertas.
  async function relativeOrder(page: Page, titles: string[]) {
    const texts = await openTasks(page).getByRole("listitem").allInnerTexts();
    const position = (title: string) =>
      texts.findIndex((text) => text.includes(title));
    return [...titles].sort((x, y) => position(x) - position(y));
  }

  function handle(page: Page, title: string) {
    return page.getByRole("button", { name: `Reordenar ${title}` });
  }

  // A Server Action de reordenar é um POST para /tarefas.
  function saved(page: Page) {
    return page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/tarefas",
    );
  }

  async function createGroup(page: Page, prefix: string, dueDate: string) {
    const titles = ["1", "2", "3"].map((n) => uniqueTitle(`${prefix} ${n}`));
    for (const title of titles) await createTask(page, { title, dueDate });
    return titles;
  }

  // CA2.
  test("com o mouse, pela alça, e a ordem continua ao recarregar", async ({
    page,
  }) => {
    // Data distante e própria, para o grupo ter só estas três tarefas.
    const [a, b, c] = await createGroup(page, "Mouse", "2099-06-15");
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([a, b, c]);

    // As caixas são medidas na janela: o grupo precisa estar visível antes.
    await handle(page, c).scrollIntoViewIfNeeded();
    const from = await handle(page, c).boundingBox();
    const to = await openTask(page, a).boundingBox();
    const save = saved(page);
    await page.mouse.move(
      from!.x + from!.width / 2,
      from!.y + from!.height / 2,
    );
    await page.mouse.down();
    // Passos intermediários: o arrasto só começa depois de alguns pixels.
    await page.mouse.move(from!.x + from!.width / 2, to!.y + 4, { steps: 20 });
    await page.mouse.up();
    await save;

    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([c, a, b]);
    await page.reload();
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([c, a, b]);
  });

  // CA3.
  test("com o teclado, e Esc cancela sem salvar", async ({ page }) => {
    const [a, b, c] = await createGroup(page, "Teclado", "2099-06-16");

    const save = saved(page);
    await handle(page, a).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Space");
    await save;
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([b, a, c]);

    await page.reload();
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([b, a, c]);

    // Esc durante o movimento devolve a tarefa ao lugar, e nada é salvo.
    await handle(page, a).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Escape");
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([b, a, c]);

    await page.reload();
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([b, a, c]);
  });

  // SPEC-128, CA7: a ordem manual aparece no dia, na semana e na busca.
  test("a nova ordem aparece no dia, na semana e na busca", async ({
    page,
  }) => {
    const day = "2099-07-20";
    const [a, b, c] = await createGroup(page, "Ordem global", day);
    // Posição relativa dos títulos no texto da página.
    const order = async () => {
      const text = await page.locator("main").innerText();
      return [a, b, c].sort((x, y) => text.indexOf(x) - text.indexOf(y));
    };

    // Arrasta a última para o topo pelo teclado.
    const save = saved(page);
    await handle(page, c).focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await save;
    await expect.poll(() => relativeOrder(page, [a, b, c])).toEqual([c, a, b]);

    for (const url of [
      `/?dia=${day}`,
      `/semana?dia=${day}`,
      `/busca?q=${encodeURIComponent("Ordem global")}`,
    ]) {
      await page.goto(url);
      await expect(page.getByText(a).first()).toBeVisible();
      expect(await order()).toEqual([c, a, b]);
    }
  });
});

// SPEC-92, CA3 e CA5: o painel fecha com Esc sem gravar e, ao salvar, grava e fecha; nos
// dois casos o foco volta ao "Editar" do item.
test("o painel de edição fecha com Esc ou ao salvar e devolve o foco", async ({
  page,
}) => {
  const title = uniqueTitle("Foco");
  await createTask(page, { title });
  const edit = openTask(page, title).getByRole("button", { name: "Editar" });
  const dialog = taskDialog(page, "Editar tarefa");

  await edit.click();
  await expect(dialog).toBeVisible();
  await dialog.getByLabel("Título").fill(uniqueTitle("Descartado"));
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(openTask(page, title)).toBeVisible();
  await expect(edit).toBeFocused();

  const edited = uniqueTitle("Foco salvo");
  await edit.click();
  await dialog.getByLabel("Título").fill(edited);
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    openTask(page, edited).getByRole("button", { name: "Editar" }),
  ).toBeFocused();
});

// #180, CA3, CA6 e CA13.
test("quebra uma tarefa em itens de checklist e mostra o progresso", async ({
  page,
}) => {
  const title = uniqueTitle("Checklist");
  await createTask(page, { title });
  const item = openTask(page, title);
  const progress = item.locator('[data-slot="checklist-progress"]');
  const dialog = taskDialog(page, "Editar tarefa");
  await expect(progress).toHaveCount(0);

  await item.getByRole("button", { name: "Editar" }).click();
  // O que não foi salvo no formulário da tarefa fica depois do Enter no checklist.
  await dialog.getByLabel("Título").fill("Título não salvo");
  const field = dialog.getByLabel("Novo item");
  for (const text of ["Um", "Dois", "Três"]) {
    await field.fill(text);
    await field.press("Enter");
    await expect(
      dialog.getByRole("checkbox", { name: `Marcar ${text}` }),
    ).toBeVisible();
    await expect(field).toHaveValue("");
    await expect(field).toBeFocused();
  }
  await expect(dialog.getByLabel("Título")).toHaveValue("Título não salvo");
  for (const text of ["Um", "Dois"]) {
    await dialog.getByRole("checkbox", { name: `Marcar ${text}` }).click();
    await expect(
      dialog.getByRole("checkbox", { name: `Desmarcar ${text}` }),
    ).toBeChecked();
  }
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(progress).toContainText("2/3");
  await expect(progress).toContainText("2 de 3 itens concluídos");

  await item.getByRole("button", { name: "Editar" }).click();
  await dialog.getByRole("button", { name: "Excluir item Um" }).click();
  await expect(dialog.getByText("Um", { exact: true })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(progress).toContainText("1/2");

  await item.getByRole("button", { name: "Excluir" }).click();
  await item.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(item).toHaveCount(0);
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

  // A caixa inteira do controle fica entre 0 e 360 px.
  async function expectInsideViewport(controls: Locator[]) {
    for (const control of controls) {
      const box = await control.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(360);
    }
  }

  test("não tem rolagem horizontal, em leitura e em edição", async ({
    page,
  }) => {
    // Título de 200 caracteres sem espaços, o máximo aceito.
    const title = uniqueTitle("Largo").replace(" ", "-").padEnd(200, "x");
    await createTask(page, { title });

    const item = openTask(page, title);
    await expectNoHorizontalScroll(page);
    await expectInsideViewport([
      item.getByRole("button", { name: "Editar" }),
      item.getByRole("button", { name: "Excluir" }),
    ]);

    await item.getByRole("button", { name: "Editar" }).click();
    const editForm = taskDialog(page, "Editar tarefa");
    await expect(editForm).toBeVisible();
    await expectNoHorizontalScroll(page);
    await expectInsideViewport([
      editForm.getByRole("button", { name: "Salvar" }),
      editForm.getByRole("button", { name: "Cancelar" }),
    ]);
  });
});

// SPEC-131, CA10 a CA14: botão "Ordenar por data/hora".
test.describe("ordenar por data e hora", () => {
  async function relativeOrder(page: Page, titles: string[]) {
    const texts = await openTasks(page).getByRole("listitem").allInnerTexts();
    const position = (title: string) =>
      texts.findIndex((text) => text.includes(title));
    return [...titles].sort((x, y) => position(x) - position(y));
  }

  function sortButton(page: Page) {
    return page.getByRole("button", { name: "Ordenar por data/hora" });
  }

  function saved(page: Page) {
    return page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        new URL(response.url()).pathname === "/tarefas",
    );
  }

  // CA10.
  test("ordena o dia por hora, mantém ao recarregar e reflete no dia e no mês", async ({
    page,
  }) => {
    const day = "2099-08-10";
    const t15 = uniqueTitle("Hora 15h");
    const tSem = uniqueTitle("Hora sem");
    const t08 = uniqueTitle("Hora 08h");

    await createTask(page, { title: t15, dueDate: day, dueTime: "15:00" });
    await createTask(page, { title: tSem, dueDate: day });
    await createTask(page, { title: t08, dueDate: day, dueTime: "08:00" });
    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([t15, tSem, t08]);

    const save = saved(page);
    await sortButton(page).click();
    await save;

    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([t08, t15, tSem]);

    await page.reload();
    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([t08, t15, tSem]);

    for (const url of [`/?dia=${day}`, `/mes?dia=${day}`]) {
      await page.goto(url);
      await expect(page.getByText(t08).first()).toBeVisible();
      const text = await page.locator("main").innerText();
      const visible = [t08, t15, tSem].filter((t) => text.includes(t));
      if (url.startsWith("/?")) {
        expect(visible).toEqual([t08, t15, tSem]);
      }
      const ordered = [...visible].sort(
        (x, y) => text.indexOf(x) - text.indexOf(y),
      );
      expect(ordered).toEqual(visible);
    }
  });

  // CA11.
  test("arrastar depois de ordenar continua funcionando e persiste ao recarregar", async ({
    page,
  }) => {
    const day = "2099-08-11";
    const t15 = uniqueTitle("DragSort 15h");
    const tSem = uniqueTitle("DragSort sem");
    const t08 = uniqueTitle("DragSort 08h");

    await createTask(page, { title: t15, dueDate: day, dueTime: "15:00" });
    await createTask(page, { title: tSem, dueDate: day });
    await createTask(page, { title: t08, dueDate: day, dueTime: "08:00" });

    const sorted = saved(page);
    await sortButton(page).click();
    await sorted;
    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([t08, t15, tSem]);

    const handle = page.getByRole("button", { name: `Reordenar ${tSem}` });
    const reordered = saved(page);
    await handle.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("ArrowUp");
    await page.keyboard.press("Space");
    await reordered;

    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([tSem, t08, t15]);
    await page.reload();
    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([tSem, t08, t15]);
  });

  // CA12.
  test("com filtro por lista ativo, ordena também a tarefa escondida", async ({
    page,
  }) => {
    const day = "2099-08-12";
    const listName = uniqueTitle("ListaOrdenar");
    const hidden15 = uniqueTitle("Escondida 15h");
    const hidden08 = uniqueTitle("Escondida 08h");
    const visible18 = uniqueTitle("Visível 18h");
    const visible10 = uniqueTitle("Visível 10h");

    await createList(page, listName);
    await createTask(page, { title: hidden15, dueDate: day, dueTime: "15:00" });
    await createTask(page, { title: hidden08, dueDate: day, dueTime: "08:00" });

    await listFilterLink(page, listName).click();
    await expect(openTask(page, hidden15)).toHaveCount(0);
    await createTask(page, {
      title: visible18,
      dueDate: day,
      dueTime: "18:00",
    });
    await createTask(page, {
      title: visible10,
      dueDate: day,
      dueTime: "10:00",
    });

    const save = saved(page);
    await sortButton(page).click();
    await save;

    await listFilterLink(page, "Todas").click();
    await expect(openTask(page, hidden08)).toBeVisible();
    await expect
      .poll(() =>
        relativeOrder(page, [hidden15, hidden08, visible18, visible10]),
      )
      .toEqual([hidden08, visible10, hidden15, visible18]);
  });

  // CA13.
  test("duplo envio deixa a mesma ordem e não mostra erro", async ({
    page,
  }) => {
    const day = "2099-08-13";
    const t15 = uniqueTitle("Duplo 15h");
    const tSem = uniqueTitle("Duplo sem");
    const t08 = uniqueTitle("Duplo 08h");

    await createTask(page, { title: t15, dueDate: day, dueTime: "15:00" });
    await createTask(page, { title: tSem, dueDate: day });
    await createTask(page, { title: t08, dueDate: day, dueTime: "08:00" });

    await sortButton(page).dblclick();

    await expect
      .poll(() => relativeOrder(page, [t15, tSem, t08]))
      .toEqual([t08, t15, tSem]);
    await expect(openTasks(page).getByRole("alert")).toHaveCount(0);
  });

  // CA14.
  test("com sessão expirada, mostra erro e não altera a ordem", async ({
    page,
  }) => {
    const day = "2099-08-14";
    const t15 = uniqueTitle("Sessão 15h");
    const t08 = uniqueTitle("Sessão 08h");

    await createTask(page, { title: t15, dueDate: day, dueTime: "15:00" });
    await createTask(page, { title: t08, dueDate: day, dueTime: "08:00" });
    await expect
      .poll(() => relativeOrder(page, [t15, t08]))
      .toEqual([t15, t08]);

    await page.context().clearCookies();
    await sortButton(page).click();

    await expect(openTasks(page).getByRole("alert")).toHaveText(
      "Não foi possível ordenar as tarefas.",
    );

    await page.goto("/login");
    await page.getByLabel("E-mail").fill(E2E_USER.email);
    await page.getByLabel("Senha").fill(E2E_USER.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL("/");

    await page.goto("/tarefas");
    await expect
      .poll(() => relativeOrder(page, [t15, t08]))
      .toEqual([t15, t08]);
  });
});

// #218: o filtro "Atrasadas". O banco é dividido entre os testes, então o teste olha só
// as tarefas que criou; a mensagem de filtro vazio é coberta pelo teste de componente.
test('o filtro "Atrasadas" mostra as vencidas, inclusive hoje, e avisa quando a criada fica fora', async ({
  page,
}) => {
  const late = uniqueTitle("Atrasada");
  const current = uniqueTitle("De hoje");
  const undated = uniqueTitle("Sem data");
  const today = todayInSaoPaulo();
  const now = nowInSaoPaulo();
  const nowMinutes =
    Number(now.time.slice(0, 2)) * 60 + Number(now.time.slice(3, 5));
  // Só existe hora de hoje já passada quando o relógio não está exatamente 00:00.
  const early = uniqueTitle("De hoje cedo");
  let earlyTime: string | null = null;
  if (nowMinutes > 0) {
    const before = nowMinutes - 1;
    earlyTime = `${String(Math.floor(before / 60)).padStart(2, "0")}:${String(before % 60).padStart(2, "0")}`;
  }

  await createTask(page, { title: late, dueDate: addDays(today, -1) });
  await createTask(page, { title: current, dueDate: today });
  await createTask(page, { title: undated });
  if (earlyTime) {
    await createTask(page, {
      title: early,
      dueDate: today,
      dueTime: earlyTime,
    });
  }

  await listFilterLink(page, "Atrasadas").click();
  await expect(page).toHaveURL(/\?lista=atrasadas$/);
  await expect(openTask(page, late)).toBeVisible();
  if (earlyTime) await expect(openTask(page, early)).toBeVisible();
  await expect(openTasks(page).getByText(current)).toHaveCount(0);
  await expect(openTasks(page).getByText(undated)).toHaveCount(0);

  // Criar no filtro Atrasadas deixa a tarefa na caixa de entrada; o aviso explica.
  const createdHere = uniqueTitle("Criada em Atrasadas");
  const row = page.getByRole("region", { name: "Nova tarefa" });
  await row.getByLabel("Título").fill(createdHere);
  await row.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(row.getByRole("status")).toHaveText(
    "Tarefa adicionada, mas não aparece no filtro Atrasadas.",
  );
  await expect(openTask(page, createdHere)).toHaveCount(0);

  // Concluída, sai do filtro.
  await page.getByRole("checkbox", { name: `Concluir ${late}` }).click();
  await expect(openTask(page, late)).toHaveCount(0);
  await expect(completedSection(page)).toHaveCount(0);
});
