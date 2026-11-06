import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { getDb } from "@/db";
import { reminder, user } from "@/db/schema";
import {
  createEvent,
  deleteEvent,
  listEvents,
  listEventsInRange,
  updateEvent,
} from "@/lib/events/service";
import type { CreateEventInput } from "@/lib/events/schema";
import {
  completeTask,
  createTask,
  getTask,
  listTasks,
  updateTask,
} from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import {
  getAllDayReminderTime,
  listItemReminders,
  setAllDayReminderTime,
} from "./service";

// SPEC-26, CA2 e CA13: o lembrete é gravado junto do item, por diferença, e cada usuário só
// vê os seus.
const OWNER = "user-owner";
const OTHER = "user-other";

const timedEvent: CreateEventInput = {
  title: "Dentista",
  description: null,
  location: null,
  allDay: false,
  startDate: "2026-11-10",
  startTime: "10:00",
  endDate: "2026-11-10",
  endTime: "11:00",
};

const allDayEvent: CreateEventInput = {
  ...timedEvent,
  allDay: true,
  startTime: null,
  endTime: null,
};

async function reminderRows() {
  return getDb().select().from(reminder);
}

describe("lembretes de eventos e tarefas", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  it("cria o evento com o lembrete e o devolve nas listagens", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });
    expect(created.reminders).toEqual([15]);

    const [listed] = await listEvents(OWNER, {
      period: "upcoming",
      today: "2026-11-10",
    });
    expect(listed.reminders).toEqual([15]);
    const [inRange] = await listEventsInRange(
      OWNER,
      "2026-11-09",
      "2026-11-11",
    );
    expect(inRange.reminders).toEqual([15]);

    const [row] = await reminderRows();
    expect(row).toMatchObject({
      userId: OWNER,
      eventId: created.id,
      taskId: null,
      offsetMinutes: 15,
      deletedAt: null,
    });
  });

  it("evento sem lembretes vem com a lista vazia", async () => {
    const created = await createEvent(OWNER, timedEvent);
    expect(created.reminders).toEqual([]);
    expect(await reminderRows()).toHaveLength(0);
  });

  it("salvar sem mudar a antecedência mantém a mesma linha", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });
    const [before] = await reminderRows();

    const updated = await updateEvent(OWNER, created.id, {
      ...timedEvent,
      title: "Dentista (retorno)",
      reminders: [15],
    });
    expect(updated?.reminders).toEqual([15]);

    const rows = await reminderRows();
    expect(rows).toHaveLength(1);
    expect(rows[0].id).toBe(before.id);
    expect(rows[0].deletedAt).toBeNull();
  });

  it("trocar a antecedência exclui a linha antiga e cria outra", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });
    const updated = await updateEvent(OWNER, created.id, {
      ...timedEvent,
      reminders: [60],
    });
    expect(updated?.reminders).toEqual([60]);

    const rows = await reminderRows();
    expect(rows).toHaveLength(2);
    expect(
      rows.find((row) => row.offsetMinutes === 15)?.deletedAt,
    ).not.toBeNull();
    expect(rows.find((row) => row.offsetMinutes === 60)?.deletedAt).toBeNull();
  });

  it("Sem lembrete remove o lembrete por exclusão lógica", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });
    const updated = await updateEvent(OWNER, created.id, {
      ...timedEvent,
      reminders: [],
    });
    expect(updated?.reminders).toEqual([]);
    const [row] = await reminderRows();
    expect(row.deletedAt).not.toBeNull();
  });

  it("edição sem reminders mantém o lembrete, mas o evento que vira dia inteiro o perde", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });

    const renamed = await updateEvent(OWNER, created.id, {
      ...timedEvent,
      title: "Outro título",
    });
    expect(renamed?.reminders).toEqual([15]);

    const toAllDay = await updateEvent(OWNER, created.id, allDayEvent);
    expect(toAllDay?.reminders).toEqual([]);
  });

  it("evento de dia inteiro guarda o dia anterior como offset nulo", async () => {
    const created = await createEvent(OWNER, {
      ...allDayEvent,
      reminders: ["day-before"],
    });
    expect(created.reminders).toEqual(["day-before"]);
    const [row] = await reminderRows();
    expect(row.offsetMinutes).toBeNull();
  });

  it("excluir o evento mantém o lembrete no banco", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });
    const deleted = await deleteEvent(OWNER, created.id);
    expect(deleted?.reminders).toEqual([15]);
    const [row] = await reminderRows();
    expect(row.deletedAt).toBeNull();
  });

  it("cria e edita a tarefa com o lembrete e mantém a linha ao salvar de novo", async () => {
    const created = await createTask(OWNER, {
      title: "Pagar a luz",
      dueDate: "2026-11-10",
      dueTime: "18:00",
      reminders: [1440],
    });
    expect(created.reminders).toEqual([1440]);
    const [before] = await reminderRows();

    const updated = await updateTask(OWNER, created.id, {
      title: "Pagar a conta de luz",
      dueDate: "2026-11-10",
      dueTime: "18:00",
      reminders: [1440],
    });
    expect(updated?.reminders).toEqual([1440]);
    expect((await reminderRows()).map((row) => row.id)).toEqual([before.id]);

    expect((await getTask(OWNER, created.id))?.reminders).toEqual([1440]);
    const [open] = await listTasks(OWNER, { status: "open" });
    expect(open.reminders).toEqual([1440]);
  });

  it("as ações rápidas não mexem no lembrete da tarefa", async () => {
    const created = await createTask(OWNER, {
      title: "Pagar a luz",
      dueDate: "2026-11-10",
      dueTime: "18:00",
      reminders: [60],
    });
    expect((await completeTask(OWNER, created.id))?.reminders).toEqual([60]);
    expect(
      (await updateTask(OWNER, created.id, { title: "Outro" }))?.reminders,
    ).toEqual([60]);
  });

  it("a tarefa que perde a data perde o lembrete", async () => {
    const created = await createTask(OWNER, {
      title: "Pagar a luz",
      dueDate: "2026-11-10",
      reminders: ["day-before"],
    });
    const updated = await updateTask(OWNER, created.id, { dueDate: null });
    expect(updated?.reminders).toEqual([]);
    const [row] = await reminderRows();
    expect(row.deletedAt).not.toBeNull();
  });

  it("um usuário não lê nem grava o lembrete de outro (CA13)", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15],
    });

    expect(
      await updateEvent(OTHER, created.id, { ...timedEvent, reminders: [60] }),
    ).toBeNull();
    expect(
      await listItemReminders(OTHER, { kind: "event", id: created.id }),
    ).toEqual([]);
    expect(
      await listItemReminders(OWNER, { kind: "event", id: created.id }),
    ).toEqual([15]);

    const rows = await getDb()
      .select()
      .from(reminder)
      .where(eq(reminder.eventId, created.id));
    expect(rows).toHaveLength(1);
    expect(rows[0].offsetMinutes).toBe(15);
  });

  it("o horário dos Ajustes é gravado, apagado e separado por usuário (CA13)", async () => {
    expect(await getAllDayReminderTime(OWNER)).toBeNull();
    expect(await setAllDayReminderTime(OWNER, "20:00")).toBe("20:00");
    expect(await getAllDayReminderTime(OWNER)).toBe("20:00");
    expect(await getAllDayReminderTime(OTHER)).toBeNull();

    expect(await setAllDayReminderTime(OWNER, "07:30")).toBe("07:30");
    expect(await setAllDayReminderTime(OWNER, null)).toBeNull();
    expect(await getAllDayReminderTime(OWNER)).toBeNull();
  });

  // SPEC-27, CA2: vários lembretes por item, por diferença e na ordem em que disparam.
  it("grava até 5 lembretes e trocar um mantém o id dos outros", async () => {
    const created = await createEvent(OWNER, {
      ...timedEvent,
      reminders: [15, 1440],
    });
    expect(created.reminders).toEqual([1440, 15]);
    const before = await reminderRows();
    const dayBefore = before.find((row) => row.offsetMinutes === 1440)!;

    const updated = await updateEvent(OWNER, created.id, {
      ...timedEvent,
      reminders: [60, 1440],
    });
    expect(updated?.reminders).toEqual([1440, 60]);

    const rows = await reminderRows();
    const active = rows.filter((row) => row.deletedAt === null);
    expect(active.map((row) => row.offsetMinutes).sort()).toEqual([1440, 60]);
    expect(active.find((row) => row.offsetMinutes === 1440)?.id).toBe(
      dayBefore.id,
    );
    expect(
      rows.find((row) => row.offsetMinutes === 15)?.deletedAt,
    ).not.toBeNull();

    const five = await createTask(OWNER, {
      title: "Prova",
      dueDate: "2026-11-20",
      dueTime: "08:00",
      reminders: [0, 30, 10080, 60, 1440],
    });
    expect(five.reminders).toEqual([10080, 1440, 60, 30, 0]);
    expect((await getTask(OWNER, five.id))?.reminders).toEqual([
      10080, 1440, 60, 30, 0,
    ]);
    expect(
      await listItemReminders(OWNER, { kind: "task", id: five.id }),
    ).toEqual([10080, 1440, 60, 30, 0]);

    // Editar a tarefa trocando um dos 5: os outros 4 mantêm o id, o trocado sai.
    const taskRows = async () =>
      (await reminderRows()).filter((row) => row.taskId === five.id);
    const taskBefore = await taskRows();
    const edited = await updateTask(OWNER, five.id, {
      reminders: [0, 30, 10080, 120, 1440],
    });
    expect(edited?.reminders).toEqual([10080, 1440, 120, 30, 0]);
    const taskAfter = await taskRows();
    for (const offset of [0, 30, 10080, 1440]) {
      const after = taskAfter.find(
        (row) => row.offsetMinutes === offset && row.deletedAt === null,
      );
      expect(after?.id).toBe(
        taskBefore.find((row) => row.offsetMinutes === offset)?.id,
      );
    }
    expect(
      taskAfter.find((row) => row.offsetMinutes === 60)?.deletedAt,
    ).not.toBeNull();
    expect(taskAfter.filter((row) => row.deletedAt === null)).toHaveLength(5);
  });
});
