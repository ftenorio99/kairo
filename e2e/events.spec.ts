import { expect, test, type Page } from "@playwright/test";

import { addDays } from "@/lib/agenda/dates";
import { formatEventRange } from "@/lib/events/format";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { uniqueTitle } from "./helpers";

function upcoming(page: Page) {
  return page.getByRole("region", { name: "Próximos eventos" });
}

function past(page: Page) {
  return page.getByRole("region", { name: "Eventos passados" });
}

// O item de um evento em modo de leitura, dentro de uma das listas.
function eventItem(list: ReturnType<typeof upcoming>, title: string) {
  return list.getByRole("listitem").filter({ hasText: title });
}

type NewEvent = {
  title: string;
  startDate: string;
  startTime: string;
  endDate?: string;
  endTime?: string;
};

// Cria um evento com hora pelo formulário de `/eventos`.
async function createEvent(page: Page, event: NewEvent) {
  const form = page.getByRole("region", { name: "Novo evento" });
  await form.getByLabel("Título").fill(event.title);
  await form.getByLabel("Data de início").fill(event.startDate);
  // A hora de início preenche o fim com início + 1 hora; o teste pode trocar depois.
  await form.getByLabel("Hora de início").fill(event.startTime);
  if (event.endDate) await form.getByLabel("Data de fim").fill(event.endDate);
  if (event.endTime) await form.getByLabel("Hora de fim").fill(event.endTime);
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/eventos");
});

test("cria, edita para dia inteiro de vários dias e exclui um evento", async ({
  page,
}) => {
  const today = todayInSaoPaulo();
  const title = uniqueTitle("Consulta");
  await createEvent(page, {
    title,
    startDate: "2099-03-10",
    startTime: "09:00",
  });

  const created = eventItem(upcoming(page), title);
  await expect(created).toContainText(
    formatEventRange(
      {
        allDay: false,
        startDate: "2099-03-10",
        startTime: "09:00",
        endDate: "2099-03-10",
        endTime: "10:00",
      },
      today,
    ),
  );

  // Editar: título novo, dia inteiro de 10 a 12 de março.
  const edited = uniqueTitle("Congresso");
  await created.getByRole("button", { name: "Editar" }).click();
  const editForm = page.getByRole("dialog", { name: "Editar evento" });
  await editForm.getByLabel("Título").fill(edited);
  await editForm.getByRole("checkbox", { name: "Dia inteiro" }).click();
  await editForm.getByLabel("Data de fim").fill("2099-03-12");
  await editForm.getByRole("button", { name: "Salvar" }).click();

  const updated = eventItem(upcoming(page), edited);
  await expect(updated).toContainText(
    formatEventRange(
      {
        allDay: true,
        startDate: "2099-03-10",
        startTime: null,
        endDate: "2099-03-12",
        endTime: null,
      },
      today,
    ),
  );
  await expect(eventItem(upcoming(page), title)).toHaveCount(0);

  // Excluir pede confirmação.
  await updated.getByRole("button", { name: "Excluir" }).click();
  await updated.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(eventItem(upcoming(page), edited)).toHaveCount(0);

  await page.reload();
  await expect(eventItem(upcoming(page), edited)).toHaveCount(0);
});

test("um evento que terminou antes de hoje fica só nos passados", async ({
  page,
}) => {
  const title = uniqueTitle("Antigo");
  await createEvent(page, {
    title,
    startDate: "2020-01-15",
    startTime: "14:00",
  });

  // O formulário é limpo quando a criação dá certo.
  await expect(
    page.getByRole("region", { name: "Novo evento" }).getByLabel("Título"),
  ).toHaveValue("");
  await expect(eventItem(upcoming(page), title)).toHaveCount(0);

  await page.getByRole("link", { name: "Ver eventos passados" }).click();
  await expect(page).toHaveURL("/eventos?periodo=passados");
  await expect(eventItem(past(page), title)).toBeVisible();
  await expect(page.getByRole("region", { name: "Novo evento" })).toHaveCount(
    0,
  );

  await page.getByRole("link", { name: "Ver próximos eventos" }).click();
  await expect(page).toHaveURL("/eventos");
});

test("a página inicial leva para os eventos", async ({ page }) => {
  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Eventos" })
    .click();
  await expect(page).toHaveURL("/eventos");
  await expect(
    page.getByRole("heading", { name: "Eventos", exact: true }),
  ).toBeVisible();
});

// SPEC-93, CA6 e CA8: em /eventos, o painel fecha com Esc sem gravar e devolve o foco.
test("o painel de edição de evento fecha com Esc e devolve o foco", async ({
  page,
}) => {
  const title = uniqueTitle("Foco evento");
  await createEvent(page, {
    title,
    startDate: "2099-05-01",
    startTime: "08:00",
  });
  const edit = eventItem(upcoming(page), title).getByRole("button", {
    name: "Editar",
  });
  const dialog = page.getByRole("dialog", { name: "Editar evento" });

  await edit.click();
  await expect(dialog.getByLabel("Título")).toHaveValue(title);
  await dialog.getByLabel("Título").fill(uniqueTitle("Descartado"));
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(eventItem(upcoming(page), title)).toBeVisible();
  await expect(edit).toBeFocused();
});

test.describe("em 360 px de largura", () => {
  test.use({ viewport: { width: 360, height: 800 } });

  test("não tem rolagem horizontal, com um título longo e a edição aberta", async ({
    page,
  }) => {
    const title = `${uniqueTitle("Longo")} ${"x".repeat(150)}`;
    await createEvent(page, {
      title,
      startDate: "2099-04-01",
      startTime: "22:00",
      endDate: "2099-04-02",
      endTime: "02:00",
    });
    const item = eventItem(upcoming(page), title);
    await expect(item).toBeVisible();
    await item.getByRole("button", { name: "Editar" }).click();
    const dialog = page.getByRole("dialog", { name: "Editar evento" });
    await expect(dialog.getByRole("button", { name: "Salvar" })).toBeVisible();

    const { scrollWidth, clientWidth } = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
    }));
    expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
  });
});

// SPEC-49, CA10: uma série semanal com fim aparece uma vez na lista e em cada semana até o fim.
test("um evento semanal com fim aparece uma vez na lista e na semana certa", async ({
  page,
}) => {
  const title = uniqueTitle("Feira");

  await page.goto("/eventos");
  const form = page.getByRole("region", { name: "Novo evento" });
  await form.getByLabel("Título").fill(title);
  await form.getByRole("checkbox", { name: "Dia inteiro" }).click();
  // 04/03/2099 é uma quarta-feira.
  await form.getByLabel("Data de início").fill("2099-03-04");
  await form
    .getByLabel("Repetir", { exact: true })
    .selectOption({ label: "Toda semana" });
  await form.getByLabel("Até", { exact: true }).fill("2099-03-18");
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(form.getByLabel("Título")).toHaveValue("");

  const item = eventItem(upcoming(page), title);
  await expect(item).toHaveCount(1);
  await expect(item).toContainText("Repete toda semana, até 18/03/2099");

  await page.goto("/semana?dia=2099-03-11");
  await expect(
    page
      .getByRole("region", { name: "qua., 11 de mar. de 2099" })
      .getByText(title),
  ).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(1);

  await page.goto("/semana?dia=2099-03-25");
  await expect(
    page.getByRole("heading", { level: 2, name: "23 a 29 de mar. de 2099" }),
  ).toBeVisible();
  await expect(page.getByText(title)).toHaveCount(0);
});

// SPEC-50, CA12: editar e excluir ocorrências pela visão do dia.
test("edita só uma ocorrência e exclui uma série dali em diante pela visão do dia", async ({
  page,
}) => {
  const today = todayInSaoPaulo();
  const title = uniqueTitle("Aula");
  const renamed = `${title} extra`;
  const dayItems = () => page.getByRole("region", { name: "Itens do dia" });
  const item = (text: string) =>
    dayItems().getByRole("listitem").filter({ hasText: text });

  const form = page.getByRole("region", { name: "Novo evento" });
  await form.getByLabel("Título").fill(title);
  await form.getByRole("checkbox", { name: "Dia inteiro" }).click();
  await form.getByLabel("Data de início").fill(today);
  await form
    .getByLabel("Repetir", { exact: true })
    .selectOption({ label: "Toda semana" });
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(form.getByLabel("Título")).toHaveValue("");

  // Na semana seguinte, "só este" muda o título só nesse dia.
  await page.goto(`/?dia=${addDays(today, 7)}`);
  await item(title).getByRole("button", { name: "Editar" }).click();
  await item(title).getByRole("button", { name: "Só este" }).click();
  // SPEC-93, CA7: o alcance é escolhido no item, e o formulário abre no painel.
  const dialog = page.getByRole("dialog", { name: "Editar evento" });
  await expect(dialog.getByLabel("Título")).toHaveValue(title);
  await expect(dialog.getByLabel("Repetir")).toHaveCount(0);
  await dialog.getByLabel("Título").fill(renamed);
  await dialog.getByRole("button", { name: "Salvar" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(item(renamed)).toBeVisible();

  await page.goto(`/?dia=${addDays(today, 14)}`);
  await expect(item(title)).toBeVisible();
  await expect(dayItems().getByText(renamed)).toHaveCount(0);

  // Na semana depois, "este e os próximos" encerra a série.
  await item(title).getByRole("button", { name: "Excluir" }).click();
  await item(title).getByRole("button", { name: "Este e os próximos" }).click();
  await expect(dayItems().getByText(title)).toHaveCount(0);

  await page.goto(`/?dia=${addDays(today, 21)}`);
  await expect(
    page.getByRole("region", { name: "Itens do dia" }),
  ).toBeVisible();
  await expect(dayItems().getByText(title)).toHaveCount(0);

  await page.goto(`/?dia=${addDays(today, 7)}`);
  await expect(item(renamed)).toBeVisible();
  await page.goto("/");
  await expect(item(title)).toBeVisible();
  await expect(dayItems().getByText(renamed)).toHaveCount(0);
});

// SPEC-93, CA10: "Mais detalhes" leva o que já foi preenchido para o painel "Novo evento".
test('cria um evento pelo painel "Novo evento" com os valores da linha', async ({
  page,
}) => {
  const title = uniqueTitle("Detalhado");
  const row = page.getByRole("region", { name: "Novo evento" });
  await row.getByLabel("Título").fill(title);
  await row.getByLabel("Data de início").fill("2099-09-03");
  await row.getByLabel("Hora de início").fill("14:00");
  await row.getByRole("button", { name: "Mais detalhes" }).click();

  const dialog = page.getByRole("dialog", { name: "Novo evento" });
  await expect(dialog.getByLabel("Título")).toHaveValue(title);
  await expect(dialog.getByLabel("Data de início")).toHaveValue("2099-09-03");
  await expect(dialog.getByLabel("Hora de início")).toHaveValue("14:00");
  await expect(dialog.getByLabel("Hora de fim")).toHaveValue("15:00");
  await dialog.getByLabel("Local").fill("Sala 2");
  await dialog.getByRole("button", { name: "Adicionar", exact: true }).click();

  await expect(dialog).toHaveCount(0);
  await expect(row.getByLabel("Título")).toHaveValue("");
  const created = eventItem(upcoming(page), title);
  await expect(created).toBeVisible();
  await expect(created).toContainText("Sala 2");
});

// SPEC-93, CA6 e CA11: na visão do dia e em /eventos, o painel de um evento que não repete
// abre sem rolagem horizontal, no celular e no computador.
for (const [name, viewport] of [
  ["celular", { width: 360, height: 740 }],
  ["computador", { width: 1280, height: 800 }],
] as const) {
  test.describe(`painel de evento no ${name}`, () => {
    test.use({ viewport });

    async function expectNoHorizontalScroll(page: Page) {
      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    }

    test("abre na visão do dia e em /eventos sem rolagem horizontal", async ({
      page,
    }) => {
      const day = "2099-09-10";
      const title = uniqueTitle("Painel do dia");
      await createEvent(page, { title, startDate: day, startTime: "11:00" });
      const dialog = page.getByRole("dialog", { name: "Editar evento" });

      await page.goto(`/?dia=${day}`);
      await page
        .getByRole("region", { name: "Itens do dia" })
        .getByRole("listitem")
        .filter({ hasText: title })
        .getByRole("button", { name: "Editar" })
        .click();
      await expect(dialog.getByLabel("Título")).toHaveValue(title);
      await expect(page.getByText("Editar qual?")).toHaveCount(0);
      await expectNoHorizontalScroll(page);
      await dialog.getByRole("button", { name: "Cancelar" }).click();
      await expect(dialog).toHaveCount(0);

      await page.goto("/eventos");
      await eventItem(upcoming(page), title)
        .getByRole("button", { name: "Editar" })
        .click();
      await expect(dialog.getByLabel("Título")).toHaveValue(title);
      await expectNoHorizontalScroll(page);
    });
  });
}

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("/eventos leva para o login", async ({ page }) => {
    await page.goto("/eventos");
    await expect(page).toHaveURL("/login");
  });
});
