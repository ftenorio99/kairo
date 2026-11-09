import { expect, test, type Page } from "@playwright/test";

import { addDays } from "@/lib/agenda/dates";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { createList, createTask, openTask, uniqueTitle } from "./helpers";

// SPEC-70: a API de leitura com um token gerado em /ajustes, chamada sem o cookie de
// sessão, como o outro app chamaria. O banco é dividido entre os testes (ADR 0005), então
// os itens têm nomes próprios e as conferências procuram só por eles.

function tokenSection(page: Page) {
  return page.getByRole("region", { name: "Tokens de API" });
}

function tokenRow(page: Page, name: string) {
  return tokenSection(page)
    .getByRole("list", { name: "Tokens ativos" })
    .getByRole("listitem")
    .filter({ hasText: name });
}

async function generateToken(page: Page, name: string) {
  await page.goto("/ajustes");
  await tokenSection(page).getByLabel("Nome do token").fill(name);
  await tokenSection(page).getByRole("button", { name: "Gerar token" }).click();
  const box = tokenSection(page).getByRole("region", { name: "Token gerado" });
  const token = (await box.getByTestId("created-token").textContent()) ?? "";
  expect(token).toMatch(/^kairo_[A-Za-z0-9_-]{43}$/);
  await box.getByRole("button", { name: "Fechar" }).click();
  return token;
}

type Item = { id: string; deletedAt: string | null } & Record<string, unknown>;

test("lê listas e tarefas pela API com o token de /ajustes", async ({
  page,
  playwright,
  baseURL,
}) => {
  const tokenName = uniqueTitle("App de leitura");
  const listName = uniqueTitle("Lista da API");
  const taskTitle = uniqueTitle("Tarefa da API");

  const token = await generateToken(page, tokenName);
  await expect(tokenRow(page, tokenName)).toContainText("Último uso: nunca");

  await page.goto("/tarefas");
  await createList(page, listName);
  await createTask(page, { title: taskTitle });

  // Sem storageState: nenhuma chamada abaixo leva o cookie de sessão.
  const api = await playwright.request.newContext({ baseURL });
  const auth = { authorization: `Bearer ${token}` };

  // CA1: sem token ou com token falso, 401 em JSON com WWW-Authenticate.
  const rejected: Record<string, string>[] = [
    {},
    { authorization: `Bearer kairo_${"a".repeat(43)}` },
  ];
  for (const headers of rejected) {
    const response = await api.get("/api/v1/tarefas", { headers });
    expect(response.status()).toBe(401);
    expect(response.headers()["www-authenticate"]).toBe("Bearer");
    expect((await response.json()).error).toBe("unauthorized");
  }

  // CA3: a lista criada aparece, ativa.
  const lists = await api.get("/api/v1/listas", { headers: auth });
  expect(lists.status()).toBe(200);
  expect(lists.headers()["cache-control"]).toBe("no-store");
  const listsBody = await lists.json();
  const list = listsBody.data.find((item: Item) => item.name === listName);
  expect(list).toMatchObject({ name: listName, deletedAt: null });

  // CA4: a tarefa criada aparece, com os campos da API.
  const tasks = await api.get("/api/v1/tarefas", { headers: auth });
  expect(tasks.status()).toBe(200);
  const tasksBody = await tasks.json();
  const task = tasksBody.data.find((item: Item) => item.title === taskTitle);
  expect(task).toMatchObject({
    title: taskTitle,
    completedAt: null,
    deletedAt: null,
  });
  expect(task).not.toHaveProperty("reminders");

  // CA5: depois de excluir a tarefa, o syncedAt como desde a traz com deletedAt.
  await page.reload();
  const item = openTask(page, taskTitle);
  await item.getByRole("button", { name: "Excluir" }).click();
  await item.getByRole("button", { name: "Confirmar exclusão" }).click();
  await expect(openTask(page, taskTitle)).toHaveCount(0);

  const changed = await api.get("/api/v1/tarefas", {
    headers: auth,
    params: { desde: tasksBody.syncedAt },
  });
  expect(changed.status()).toBe(200);
  const deleted = (await changed.json()).data.find(
    (entry: Item) => entry.id === task.id,
  );
  expect(deleted.deletedAt).toEqual(expect.any(String));

  // CA10: a API só lê.
  const post = await api.post("/api/v1/tarefas", { headers: auth });
  expect(post.status()).toBe(405);

  // CA9: /ajustes deixa de mostrar "nunca" no último uso.
  await page.goto("/ajustes");
  await expect(tokenRow(page, tokenName)).toBeVisible();
  await expect(tokenRow(page, tokenName)).not.toContainText(
    "Último uso: nunca",
  );

  // Revoga o token no fim, e ele deixa de valer.
  await tokenRow(page, tokenName)
    .getByRole("button", { name: "Revogar" })
    .click();
  await tokenRow(page, tokenName)
    .getByRole("button", { name: "Confirmar revogação" })
    .click();
  await expect(tokenRow(page, tokenName)).toHaveCount(0);
  const revoked = await api.get("/api/v1/listas", { headers: auth });
  expect(revoked.status()).toBe(401);

  await api.dispose();
});

// SPEC-80: eventos com ocorrências expandidas e tarefas recorrentes com as datas futuras.
test("lê as ocorrências dos eventos e das tarefas recorrentes pela API", async ({
  page,
  playwright,
  baseURL,
}) => {
  const today = todayInSaoPaulo();
  const range = { inicio: today, fim: addDays(today, 27) };
  const tokenName = uniqueTitle("App de agenda");
  const eventTitle = uniqueTitle("Aula da API");
  const taskTitle = uniqueTitle("Rotina da API");

  const token = await generateToken(page, tokenName);

  await page.goto("/eventos");
  const eventForm = page.getByRole("region", { name: "Novo evento" });
  await eventForm.getByLabel("Título").fill(eventTitle);
  await eventForm.getByRole("checkbox", { name: "Dia inteiro" }).click();
  await eventForm.getByLabel("Data de início").fill(today);
  await eventForm
    .getByLabel("Repetir", { exact: true })
    .selectOption({ label: "Toda semana" });
  await eventForm
    .getByRole("button", { name: "Adicionar", exact: true })
    .click();
  await expect(eventForm.getByLabel("Título")).toHaveValue("");

  await page.goto("/tarefas");
  const taskForm = page.getByRole("region", { name: "Nova tarefa" });
  await taskForm.getByLabel("Título").fill(taskTitle);
  await taskForm.getByRole("button", { name: "Mais detalhes" }).click();
  await taskForm.getByLabel("Data").fill(today);
  await taskForm.getByLabel("Repetir", { exact: true }).selectOption("weekly");
  await taskForm
    .getByRole("button", { name: "Adicionar", exact: true })
    .click();
  await expect(openTask(page, taskTitle)).toBeVisible();

  // Sem storageState: nenhuma chamada abaixo leva o cookie de sessão.
  const api = await playwright.request.newContext({ baseURL });
  const auth = { authorization: `Bearer ${token}` };

  // CA1: sem token, 401; e a API só lê.
  const anonymous = await api.get("/api/v1/eventos", { params: range });
  expect(anonymous.status()).toBe(401);
  expect(anonymous.headers()["www-authenticate"]).toBe("Bearer");
  const post = await api.post("/api/v1/eventos", { headers: auth });
  expect(post.status()).toBe(405);

  // CA3: uma ocorrência por semana do intervalo.
  const events = await api.get("/api/v1/eventos", {
    headers: auth,
    params: range,
  });
  expect(events.status()).toBe(200);
  const eventsBody = await events.json();
  expect(eventsBody.changedEventIds).toBeNull();
  const occurrences = eventsBody.data.filter(
    (item: Item) => item.title === eventTitle,
  );
  expect(occurrences.map((item: Item) => item.occurrenceDate)).toEqual(
    [0, 7, 14, 21].map((days) => addDays(today, days)),
  );
  expect(occurrences[0]).toMatchObject({
    allDay: true,
    repeat: "weekly",
    deletedAt: null,
  });
  expect(occurrences[0]).not.toHaveProperty("reminders");

  // CA4: "só este" na semana seguinte; o syncedAt como desde traz a cancelada.
  const dayItems = page.getByRole("region", { name: "Itens do dia" });
  const dayItem = dayItems
    .getByRole("listitem")
    .filter({ hasText: eventTitle });
  await page.goto(`/?dia=${addDays(today, 7)}`);
  await dayItem.getByRole("button", { name: "Excluir" }).click();
  await dayItem.getByRole("button", { name: "Só este" }).click();
  await expect(dayItems.getByText(eventTitle)).toHaveCount(0);

  const changed = await api.get("/api/v1/eventos", {
    headers: auth,
    params: { ...range, desde: eventsBody.syncedAt },
  });
  expect(changed.status()).toBe(200);
  const changedBody = await changed.json();
  const seriesId = occurrences[0].id;
  expect(changedBody.changedEventIds).toEqual([seriesId]);
  expect(
    changedBody.data.map((item: Item) => [
      item.occurrenceDate,
      item.deletedAt === null,
    ]),
  ).toEqual([
    [today, true],
    [addDays(today, 7), false],
    [addDays(today, 14), true],
    [addDays(today, 21), true],
  ]);

  // CA9: a tarefa semanal com as três semanas seguintes como virtuais.
  const tasks = await api.get("/api/v1/tarefas", {
    headers: auth,
    params: range,
  });
  expect(tasks.status()).toBe(200);
  const mine = (await tasks.json()).data.filter(
    (item: Item) => item.title === taskTitle,
  );
  expect(mine.map((item: Item) => [item.dueDate, item.virtual])).toEqual([
    [today, false],
    [addDays(today, 7), true],
    [addDays(today, 14), true],
    [addDays(today, 21), true],
  ]);

  // Revoga o token no fim.
  await page.goto("/ajustes");
  await tokenRow(page, tokenName)
    .getByRole("button", { name: "Revogar" })
    .click();
  await tokenRow(page, tokenName)
    .getByRole("button", { name: "Confirmar revogação" })
    .click();
  await expect(tokenRow(page, tokenName)).toHaveCount(0);

  await api.dispose();
});
