import { expect, test } from "@playwright/test";

import { openTask, uniqueTitle } from "./helpers";

// SPEC-26, CA12, e SPEC-27, CA5: o horário dos Ajustes e a lista de lembretes dos formulários. O disparo do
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
  await eventForm.getByRole("button", { name: "Adicionar lembrete" }).click();
  await eventForm.getByLabel("Lembrete 1", { exact: true }).selectOption({
    label: "15 minutos antes",
  });
  await eventForm
    .getByRole("button", { name: "Adicionar", exact: true })
    .click();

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
  await expect(
    editingEvent.getByLabel("Lembrete 1", { exact: true }),
  ).toHaveValue("15");
  await editingEvent.getByRole("button", { name: "Cancelar" }).click();

  // Tarefa só com data e "No dia anterior, às 20:00".
  await page.goto("/tarefas");
  const taskTitle = uniqueTitle("Pagar a luz");
  const taskForm = page.getByRole("region", { name: "Nova tarefa" });
  await taskForm.getByLabel("Título").fill(taskTitle);
  await taskForm.getByRole("button", { name: "Mais detalhes" }).click();
  await taskForm.getByLabel("Data").fill("2099-03-11");
  await taskForm.getByRole("button", { name: "Adicionar lembrete" }).click();
  await expect(taskForm.getByLabel("Lembrete 1", { exact: true })).toHaveValue(
    "day-before",
  );
  await taskForm
    .getByRole("button", { name: "Adicionar", exact: true })
    .click();

  const taskItem = openTask(page, taskTitle);
  await expect(taskItem).toBeVisible();
  await taskItem.getByRole("button", { name: "Editar" }).click();
  const editingTask = page
    .getByRole("region", { name: "Tarefas abertas" })
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Salvar" }) });
  await expect(editingTask.getByLabel("Título")).toHaveValue(taskTitle);
  await expect(
    editingTask.getByLabel("Lembrete 1", { exact: true }),
  ).toHaveValue("day-before");
  await editingTask.getByRole("button", { name: "Cancelar" }).click();

  // Sem horário nos Ajustes, a tarefa sem hora não deixa adicionar lembrete.
  await page.goto("/ajustes");
  const cleared = page.getByRole("region", { name: "Lembretes" });
  await cleared.getByLabel(ALL_DAY_LABEL).fill("");
  await cleared.getByRole("button", { name: "Salvar" }).click();
  await expect(cleared.getByRole("status")).toHaveText("Horário salvo.");

  await page.goto("/tarefas");
  await taskForm.getByLabel("Título").fill(uniqueTitle("Sem horário"));
  await taskForm.getByRole("button", { name: "Mais detalhes" }).click();
  await taskForm.getByLabel("Data").fill("2099-03-12");
  await expect(
    taskForm.getByRole("button", { name: "Adicionar lembrete" }),
  ).toHaveCount(0);
  await expect(taskForm.getByRole("link", { name: "Ajustes" })).toBeVisible();
});

// SPEC-27, CA5: dois lembretes no mesmo evento, na ordem em que disparam.
test("cria um evento com dois lembretes, reabre e remove um", async ({
  page,
}) => {
  await page.goto("/eventos");
  const title = uniqueTitle("Viagem");
  const form = page.getByRole("region", { name: "Novo evento" });
  await form.getByLabel("Título").fill(title);
  await form.getByLabel("Data de início").fill("2099-04-10");
  await form.getByLabel("Hora de início").fill("07:00");
  const addReminder = form.getByRole("button", { name: "Adicionar lembrete" });
  await addReminder.click();
  await form
    .getByLabel("Lembrete 1", { exact: true })
    .selectOption({ label: "15 minutos antes" });
  await addReminder.click();
  await form
    .getByLabel("Lembrete 2", { exact: true })
    .selectOption({ label: "1 dia antes" });
  // A lista se reordena: "1 dia antes" dispara primeiro.
  await expect(form.getByLabel("Lembrete 1", { exact: true })).toHaveValue(
    "1440",
  );
  await expect(form.getByLabel("Lembrete 2", { exact: true })).toHaveValue(
    "15",
  );
  await form.getByRole("button", { name: "Adicionar", exact: true }).click();

  const upcoming = page.getByRole("region", { name: "Próximos eventos" });
  const editing = upcoming
    .getByRole("listitem")
    .filter({ has: page.getByRole("button", { name: "Salvar" }) });

  await upcoming
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("button", { name: "Editar" })
    .click();
  await expect(editing.getByLabel("Título")).toHaveValue(title);
  await expect(editing.getByLabel("Lembrete 1", { exact: true })).toHaveValue(
    "1440",
  );
  await expect(editing.getByLabel("Lembrete 2", { exact: true })).toHaveValue(
    "15",
  );

  await editing.getByRole("button", { name: "Remover lembrete 1" }).click();
  await editing.getByRole("button", { name: "Salvar" }).click();
  await expect(editing).toHaveCount(0);

  await upcoming
    .getByRole("listitem")
    .filter({ hasText: title })
    .getByRole("button", { name: "Editar" })
    .click();
  await expect(editing.getByLabel("Lembrete 1", { exact: true })).toHaveValue(
    "15",
  );
  await expect(editing.getByLabel("Lembrete 2", { exact: true })).toHaveCount(
    0,
  );
});
