import { expect, test } from "@playwright/test";

import { createEvent, createTask, uniqueTitle } from "./helpers";

// SPEC-72, CA7: a busca acha a tarefa e o evento sem acento, e as ações funcionam ali.
test("busca sem acento, mostra tarefa e evento e conclui a tarefa na própria busca", async ({
  page,
}) => {
  // O banco é dividido entre os testes (ADR 0005): o sufixo único separa os itens deste.
  const taskTitle = uniqueTitle("Reunião tarefa");
  const suffix = taskTitle.split(" ").at(-1)!;
  const eventTitle = `Reunião evento ${suffix}`;

  await page.goto("/tarefas");
  await createTask(page, { title: taskTitle });
  await page.goto("/eventos");
  await createEvent(page, { title: eventTitle, startDate: "2099-06-10" });

  // O item da navegação leva à busca.
  await page
    .getByRole("navigation", { name: "Principal" })
    .getByRole("link", { name: "Buscar" })
    .click();
  await expect(
    page.getByRole("heading", { level: 1, name: "Buscar" }),
  ).toBeVisible();
  await expect(
    page.getByText("Digite um texto para buscar tarefas e eventos."),
  ).toBeVisible();

  const field = page
    .getByRole("search")
    .getByRole("searchbox", { name: "Buscar tarefas e eventos" });
  await field.fill(`reuniao`);
  await page
    .getByRole("search")
    .getByRole("button", { name: "Buscar" })
    .click();
  await expect(page).toHaveURL(/\/busca\?q=reuniao$/);
  await expect(field).toHaveValue("reuniao");

  const tasks = page.getByRole("region", { name: "Tarefas", exact: true });
  const events = page.getByRole("region", { name: "Eventos", exact: true });
  await expect(tasks.getByText(taskTitle)).toBeVisible();
  await expect(events.getByText(eventTitle)).toBeVisible();

  // Concluir a tarefa ali a leva para "Concluídas e passados", com o mesmo ?q=.
  await page.getByRole("checkbox", { name: `Concluir ${taskTitle}` }).click();
  const done = page.getByRole("region", { name: "Concluídas e passados" });
  await expect(done.getByText(taskTitle)).toBeVisible();
  await expect(tasks.getByText(taskTitle)).toHaveCount(0);
  await expect(page).toHaveURL(/\/busca\?q=reuniao$/);

  // Sem resultado: o texto da busca aparece na mensagem.
  await field.fill(`zzz${suffix}`);
  await field.press("Enter");
  await expect(
    page.getByText(`Nada encontrado para “zzz${suffix}”.`),
  ).toBeVisible();
});
