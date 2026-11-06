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

// Cria uma tarefa pelo formulário de `/tarefas` e espera ela aparecer nas abertas.
export async function createTask(
  page: Page,
  { title, dueDate, dueTime }: NewTask,
) {
  const form = page.getByRole("region", { name: "Nova tarefa" });
  await form.getByLabel("Título").fill(title);

  if (dueDate) {
    const details = form.getByRole("button", { name: "Mais detalhes" });
    if ((await details.getAttribute("aria-expanded")) !== "true") {
      await details.click();
    }
    await form.getByLabel("Data").fill(dueDate);
    // A hora só fica habilitada depois da data.
    await form.getByLabel("Hora").fill(dueTime ?? "");
  }

  await form.getByRole("button", { name: "Adicionar", exact: true }).click();
  await expect(openTask(page, title)).toBeVisible();
}

export function openTasks(page: Page) {
  return page.getByRole("region", { name: "Tarefas abertas" });
}

// O item de uma tarefa aberta, em modo de leitura (o título aparece como texto).
export function openTask(page: Page, title: string) {
  return openTasks(page).getByRole("listitem").filter({ hasText: title });
}

// A gestão de listas fica num <details> "Gerenciar listas"; abre se estiver fechado.
export function listManager(page: Page) {
  return page.locator("details").filter({
    has: page.locator("summary", { hasText: "Gerenciar listas" }),
  });
}

async function openListManager(page: Page) {
  const manager = listManager(page);
  if ((await manager.getAttribute("open")) === null) {
    await manager.locator("summary").click();
  }
  return manager;
}

// Cria uma lista pela gestão de listas e espera ela aparecer no filtro.
export async function createList(page: Page, name: string) {
  const manager = await openListManager(page);
  await manager.getByLabel("Nova lista").fill(name);
  await manager.getByRole("button", { name: "Criar lista" }).click();
  await expect(listFilterLink(page, name)).toBeVisible();
}

// O item de uma lista na gestão de listas, já aberta.
export async function managedList(page: Page, name: string) {
  const manager = await openListManager(page);
  return manager.getByRole("listitem").filter({ hasText: name });
}

export function listFilterLink(page: Page, name: string) {
  return page
    .getByRole("navigation", { name: "Filtrar por lista" })
    .getByRole("link", { name, exact: true });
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
