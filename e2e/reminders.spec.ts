import { expect, test } from "@playwright/test";

import { openTask, uniqueTitle } from "./helpers";

// SPEC-26, CA12: o horário dos Ajustes e o campo Lembrete dos formulários. O disparo do
// push não é testado aqui: o agendador fica desligado no e2e (REMINDER_SCHEDULER=off) e é
// coberto pelos testes com banco e pelo CA14 manual.

const ALL_DAY_LABEL =
  "Horário do aviso, no dia anterior, de eventos de dia inteiro e tarefas só com data";

test("salva o horário dos Ajustes e usa os lembretes em eventos e tarefas", async ({
  page,
}) => {
  // Ajustes: horário do lembrete "no dia anterior".
  await page.goto("/ajustes");
  const settings = page.getByRole("region", { name: "Lembretes" });
  await settings.getByLabel(ALL_DAY_LABEL).fill("20:00");
  await settings.getByRole("button", { name: "Salvar" }).click();
  await expect(settings.getByRole("status")).toHaveText("Horário salvo.");
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Lembretes" }).getByLabel(ALL_DAY_LABEL),
  ).toHaveValue("20:00");

  // Evento com hora e "15 minutos antes".
  await page.goto("/eventos");
  const eventTitle = uniqueTitle("Dentista");
  const eventForm = page.getByRole("region", { name: "Novo evento" });
  await eventForm.getByLabel("Título").fill(eventTitle);
  await eventForm.getByLabel("Data de início").fill("2099-03-10");
  await eventForm.getByLabel("Hora de início").fill("09:00");
  await eventForm.getByLabel("Lembrete").selectOption({
    label: "15 minutos antes",
  });
  await eventForm.getByRole("button", { name: "Adicionar" }).click();

  const eventItem = page
    .getByRole("region", { name: "Próximos eventos" })
    .getByRole("listitem")
    .filter({ hasText: eventTitle });
  await eventItem.getByRole("button", { name: "Editar" }).click();
  // Em edição, o título fica num campo: o item é achado pelo formulário dele.
  const editingEvent = page
    .getByRole("region", { name: "Próximos eventos" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Salvar" }) });
  await expect(editingEvent.getByLabel("Título")).toHaveValue(eventTitle);
  await expect(editingEvent.getByLabel("Lembrete")).toHaveValue("15");
  await editingEvent.getByRole("button", { name: "Cancelar" }).click();

  // Tarefa só com data e "No dia anterior, às 20:00".
  await page.goto("/tarefas");
  const taskTitle = uniqueTitle("Pagar a luz");
  const taskForm = page.getByRole("region", { name: "Nova tarefa" });
  await taskForm.getByLabel("Título").fill(taskTitle);
  await taskForm.getByRole("button", { name: "Mais detalhes" }).click();
  await taskForm.getByLabel("Data").fill("2099-03-11");
  await taskForm.getByLabel("Lembrete").selectOption({
    label: "No dia anterior, às 20:00",
  });
  await taskForm.getByRole("button", { name: "Adicionar" }).click();

  const taskItem = openTask(page, taskTitle);
  await expect(taskItem).toBeVisible();
  await taskItem.getByRole("button", { name: "Editar" }).click();
  const editingTask = page
    .getByRole("region", { name: "Tarefas abertas" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Salvar" }) });
  await expect(editingTask.getByLabel("Título")).toHaveValue(taskTitle);
  await expect(editingTask.getByLabel("Lembrete")).toHaveValue("day-before");
  await editingTask.getByRole("button", { name: "Cancelar" }).click();

  // Sem horário nos Ajustes, o campo dos itens sem hora fica desabilitado.
  await page.goto("/ajustes");
  const cleared = page.getByRole("region", { name: "Lembretes" });
  await cleared.getByLabel(ALL_DAY_LABEL).fill("");
  await cleared.getByRole("button", { name: "Salvar" }).click();
  await expect(cleared.getByRole("status")).toHaveText("Horário salvo.");

  await page.goto("/tarefas");
  await taskForm.getByLabel("Título").fill(uniqueTitle("Sem horário"));
  await taskForm.getByRole("button", { name: "Mais detalhes" }).click();
  await taskForm.getByLabel("Data").fill("2099-03-12");
  await expect(taskForm.getByLabel("Lembrete")).toBeDisabled();
  await expect(taskForm.getByRole("link", { name: "Ajustes" })).toBeVisible();
});
