import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

// Os testes dividem o banco (ADR 0005): cada tarefa ganha um sufixo próprio, para o
// teste achar só as que ele criou.
export function uniqueTitle(prefix: string) {
  return `${prefix} ${randomUUID().slice(0, 8)}`;
}

type NewTask = {
  title: string;
  dueDate?: string;
  dueTime?: string;
};

// O painel de uma tarefa em `/tarefas` (SPEC-92): "Editar tarefa" ou "Nova tarefa".
export function taskDialog(page: Page, name: "Editar tarefa" | "Nova tarefa") {
  return page.getByRole("dialog", { name });
}

// Abre o painel "Nova tarefa" a partir da linha de criação, com o título já digitado.
export async function openNewTaskDialog(page: Page, title: string) {
  const row = page.getByRole("region", { name: "Nova tarefa" });
  await row.getByLabel("Título").fill(title);
  await row.getByRole("button", { name: "Mais detalhes" }).click();
  const dialog = taskDialog(page, "Nova tarefa");
  await expect(dialog.getByLabel("Título")).toHaveValue(title);
  return dialog;
}

// Cria uma tarefa em `/tarefas` e espera ela aparecer nas abertas. Só com o título, pela
// linha; com data, pelo painel "Nova tarefa".
export async function createTask(
  page: Page,
  { title, dueDate, dueTime }: NewTask,
) {
  if (dueDate) {
    const dialog = await openNewTaskDialog(page, title);
    await dialog.getByLabel("Data").fill(dueDate);
    // A hora só fica habilitada depois da data.
    await dialog.getByLabel("Hora").fill(dueTime ?? "");
    await dialog
      .getByRole("button", { name: "Adicionar", exact: true })
      .click();
    await expect(dialog).toHaveCount(0);
  } else {
    const form = page.getByRole("region", { name: "Nova tarefa" });
    await form.getByLabel("Título").fill(title);
    await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  }
  await expect(openTask(page, title)).toBeVisible();
}

export function openTasks(page: Page) {
  return page.getByRole("region", { name: "Tarefas abertas" });
}

// O item de uma tarefa aberta, em modo de leitura (o título aparece como texto).
export function openTask(page: Page, title: string) {
  return openTasks(page).getByRole("listitem").filter({ hasText: title });
}

// A gestão de listas abre no painel "Gerenciar listas" (SPEC-113).
export function listManager(page: Page) {
  return page.getByRole("dialog", { name: "Gerenciar listas" });
}

export async function openListManager(page: Page) {
  const manager = listManager(page);
  if ((await manager.count()) === 0) {
    await page.getByRole("button", { name: "Gerenciar listas" }).click();
    await expect(manager).toBeVisible();
  }
  return manager;
}

export async function closeListManager(page: Page) {
  const manager = listManager(page);
  if ((await manager.count()) > 0) {
    await page.keyboard.press("Escape");
    await expect(manager).toHaveCount(0);
  }
}

// Cria uma lista pela gestão de listas, fecha o painel e espera ela aparecer no filtro.
export async function createList(page: Page, name: string) {
  const manager = await openListManager(page);
  await manager.getByLabel("Nova lista").fill(name);
  await manager.getByRole("button", { name: "Criar lista" }).click();
  await expect(
    manager.getByRole("listitem").filter({ hasText: name }),
  ).toBeVisible();
  await closeListManager(page);
  await expect(listFilterLink(page, name)).toBeVisible();
}

// O item de uma lista na gestão de listas, já aberta.
export async function managedList(page: Page, name: string) {
  const manager = await openListManager(page);
  return manager.getByRole("listitem").filter({ hasText: name });
}

function escapeRegExp(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// O link de uma opção do filtro pelo nome da lista. Com pendentes, o nome acessível ganha
// ", <n> pendente(s)" (#147), e o link continua sendo achado pelo nome exato da lista.
export function listFilterLink(page: Page, name: string) {
  return page
    .getByRole("navigation", { name: "Filtrar por lista" })
    .getByRole("link", {
      name: new RegExp(`^${escapeRegExp(name)}(, \\d+ pendentes?)?$`),
    });
}

type NewEvent = {
  title: string;
  startDate: string;
  endDate?: string;
  // Sem hora de início, o evento é de dia inteiro.
  startTime?: string;
  endTime?: string;
};

// Cria um evento pelo formulário de `/eventos` (a página precisa estar aberta).
export async function createEvent(page: Page, event: NewEvent) {
  const form = page.getByRole("region", { name: "Novo evento" });
  await form.getByLabel("Título").fill(event.title);
  if (!event.startTime) {
    await form.getByRole("checkbox", { name: "Dia inteiro" }).click();
  }
  await form.getByLabel("Data de início").fill(event.startDate);
  if (event.startTime) {
    // A hora de início preenche o fim com início + 1 hora.
    await form.getByLabel("Hora de início").fill(event.startTime);
  }
  if (event.endDate) await form.getByLabel("Data de fim").fill(event.endDate);
  if (event.endTime) await form.getByLabel("Hora de fim").fill(event.endTime);
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(form.getByLabel("Título")).toHaveValue("");
}
