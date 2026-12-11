import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/db";
import {
  pushSubscription,
  reminder,
  reminderDelivery,
  task,
  user,
} from "@/db/schema";
import type { SendFn } from "@/lib/push/types";
import { runReminderTick } from "@/lib/reminders/scheduler";
import {
  createTask,
  listOverdueTasks,
  listTasks,
  listTasksInRange,
  searchTasks,
} from "@/lib/tasks/service";
import { resetAuthTables } from "@/test/db";

import { archiveList, createList } from "./service";

// SPEC-183, CA6: arquivar uma lista não tira as tarefas abertas dela das visões gerais
// nem para os lembretes. Hoje isso vale porque nenhuma consulta de tarefa usa task_list;
// este teste protege o critério contra uma regressão.
const OWNER = "user-owner";
// Tarefa das 14:00 (São Paulo, 17:00 UTC) com 15 minutos → disparo às 16:45 UTC.
const DUE_DATE = "2026-11-10";
// Gravação do item e do lembrete, antes do disparo (o agendador ignora o que foi salvo depois).
const SAVED = new Date("2026-11-10T10:00:00Z");
const JUST_AFTER = new Date("2026-11-10T16:45:20Z");

describe("tarefas de uma lista arquivada", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values({ id: OWNER, name: "Dono", email: "dono@exemplo.com" });
    await getDb().insert(pushSubscription).values({
      userId: OWNER,
      endpoint: "https://fcm.googleapis.com/fcm/send/phone",
      p256dh: "p256dh",
      auth: "auth",
    });
  });

  it("CA6: continuam em Todas, Atrasadas, busca e agenda, e os lembretes continuam sendo enviados", async () => {
    const casa = await createList(OWNER, { name: "Casa" });
    const open = await createTask(OWNER, {
      title: "Pagar a luz",
      listId: casa.id,
      dueDate: DUE_DATE,
      dueTime: "14:00",
      reminders: [15],
    });
    await getDb()
      .update(task)
      .set({ updatedAt: SAVED })
      .where(eq(task.id, open.id));
    await getDb()
      .update(reminder)
      .set({ updatedAt: SAVED })
      .where(eq(reminder.taskId, open.id));
    await archiveList(OWNER, casa.id);

    const all = await listTasks(OWNER, { status: "open" });
    expect(all.map((item) => item.id)).toEqual([open.id]);
    expect(all[0].listId).toBe(casa.id);

    expect(
      (await listOverdueTasks(OWNER, "2026-11-11")).map((item) => item.id),
    ).toEqual([open.id]);
    expect((await searchTasks(OWNER, "luz")).open.map((i) => i.id)).toEqual([
      open.id,
    ]);
    expect(
      (await listTasksInRange(OWNER, DUE_DATE, DUE_DATE)).map(
        (item) => item.id,
      ),
    ).toEqual([open.id]);
    expect(all[0].reminders).toEqual([15]);

    const send = vi.fn<SendFn>().mockResolvedValue({});
    const result = await runReminderTick(JUST_AFTER, send);

    expect(result.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await getDb().select().from(reminderDelivery)).toHaveLength(1);
  });
});
