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

  await form.getByRole("button", { name: "Adicionar" }).click();
  await expect(openTask(page, title)).toBeVisible();
}

export function openTasks(page: Page) {
  return page.getByRole("region", { name: "Tarefas abertas" });
}

// O item de uma tarefa aberta, em modo de leitura (o título aparece como texto).
export function openTask(page: Page, title: string) {
  return openTasks(page).getByRole("listitem").filter({ hasText: title });
}
