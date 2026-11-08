import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/db";
import {
  event,
  eventException,
  pushSubscription,
  reminder,
  reminderDelivery,
  task,
  user,
  userPreference,
} from "@/db/schema";
import type { SendFn } from "@/lib/push/types";
import { resetAuthTables } from "@/test/db";

import { MAX_LATENESS_MS, runReminderTick } from "./scheduler";

// SPEC-26, CA5 a CA9: o agendador envia os lembretes vencidos e grava o log de envio.
const OWNER = "user-owner";
// Gravação do item e do lembrete, bem antes dos disparos.
const SAVED = new Date("2026-11-10T10:00:00Z");
// Evento das 14:00 (São Paulo, 17:00 UTC) com 15 minutos → disparo às 16:45 UTC.
const DUE = new Date("2026-11-10T16:45:00Z");
const JUST_AFTER = new Date(DUE.getTime() + 20_000);

let send: ReturnType<typeof vi.fn<SendFn>>;

async function addEvent(
  values: Partial<typeof event.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(event)
    .values({
      userId: OWNER,
      title: "Dentista secreto",
      startDate: "2026-11-10",
      startTime: "14:00",
      endDate: "2026-11-10",
      endTime: "15:00",
      createdAt: SAVED,
      updatedAt: SAVED,
      ...values,
    })
    .returning();
  return row.id;
}

async function addTask(
  values: Partial<typeof task.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(task)
    .values({
      userId: OWNER,
      title: "Pagar a luz",
      dueDate: "2026-11-10",
      dueTime: "14:00",
      createdAt: SAVED,
      updatedAt: SAVED,
      ...values,
    })
    .returning();
  return row.id;
}

async function addReminder(
  target: { eventId?: string; taskId?: string },
  offsetMinutes: number | null = 15,
  values: Partial<typeof reminder.$inferInsert> = {},
): Promise<string> {
  const [row] = await getDb()
    .insert(reminder)
    .values({
      userId: OWNER,
      offsetMinutes,
      createdAt: SAVED,
      updatedAt: SAVED,
      ...target,
      ...values,
    })
    .returning();
  return row.id;
}

async function deliveries() {
  return getDb().select().from(reminderDelivery);
}

function captureStderr() {
  return vi.spyOn(process.stderr, "write").mockImplementation(() => true);
}

function loggedEntries(write: ReturnType<typeof captureStderr>) {
  return write.mock.calls.map((call) => JSON.parse(String(call[0])));
}

describe("runReminderTick", () => {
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
    send = vi.fn<SendFn>().mockResolvedValue({});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("envia o lembrete vencido e grava o log, sem reenviar (CA5)", async () => {
    const eventId = await addEvent({ location: "Rua A" });
    const reminderId = await addReminder({ eventId });

    expect(await runReminderTick(new Date(DUE.getTime() - 1000), send)).toEqual(
      { sent: 0, failed: 0, noDevice: 0, missed: 0 },
    );
    expect(send).not.toHaveBeenCalled();

    expect(await runReminderTick(JUST_AFTER, send)).toEqual({
      sent: 1,
      failed: 0,
      noDevice: 0,
      missed: 0,
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(JSON.parse(send.mock.calls[0][1])).toEqual({
      title: "Dentista secreto",
      body: "Hoje às 14:00 · Rua A",
      url: "/?dia=2026-11-10",
    });

    const [row] = await deliveries();
    expect(row).toMatchObject({
      reminderId,
      userId: OWNER,
      status: "sent",
      sent: 1,
      removed: 0,
      failed: 0,
    });
    expect(row.scheduledFor.toISOString()).toBe(DUE.toISOString());
    expect(row.sentAt).not.toBeNull();

    await runReminderTick(JUST_AFTER, send);
    await runReminderTick(new Date(JUST_AFTER.getTime() + 30_000), send);
    expect(send).toHaveBeenCalledTimes(1);
    expect(await deliveries()).toHaveLength(1);
  });

  it("dispara o dia anterior de uma tarefa só com data no horário dos Ajustes", async () => {
    await getDb()
      .insert(userPreference)
      .values({ userId: OWNER, allDayReminderTime: "20:00" });
    const taskId = await addTask({ dueDate: "2026-11-11", dueTime: null });
    await addReminder({ taskId }, null);

    // 10/11 20:00 em São Paulo = 23:00 UTC.
    const result = await runReminderTick(
      new Date("2026-11-10T23:00:10Z"),
      send,
    );
    expect(result.sent).toBe(1);
    expect(JSON.parse(send.mock.calls[0][1]).body).toBe("Vence amanhã");
  });

  it("não envia nem grava para itens e lembretes fora do agendamento (CA6)", async () => {
    // Evento excluído.
    await addReminder({ eventId: await addEvent({ deletedAt: SAVED }) });
    // Tarefa concluída.
    await addReminder({ taskId: await addTask({ completedAt: SAVED }) });
    // Lembrete excluído.
    await addReminder({ eventId: await addEvent() }, 15, { deletedAt: SAVED });
    // Item sem hora sem horário nos Ajustes.
    await addReminder(
      {
        eventId: await addEvent({
          startDate: "2026-11-11",
          endDate: "2026-11-11",
          startTime: null,
          endTime: null,
        }),
      },
      null,
    );
    // Lembrete salvo depois do horário do disparo.
    await addReminder({ eventId: await addEvent() }, 15, {
      updatedAt: new Date(DUE.getTime() + 5_000),
    });
    // Item alterado depois do horário do disparo.
    await addReminder({
      eventId: await addEvent({ updatedAt: new Date(DUE.getTime() + 5_000) }),
    });

    const result = await runReminderTick(
      new Date("2026-11-10T23:30:00Z"),
      send,
    );
    expect(result).toEqual({ sent: 0, failed: 0, noDevice: 0, missed: 0 });
    expect(send).not.toHaveBeenCalled();
    expect(await deliveries()).toHaveLength(0);
  });

  it("registra como missed o lembrete com 1 hora ou mais de atraso (CA7)", async () => {
    const write = captureStderr();
    const reminderId = await addReminder({ eventId: await addEvent() });

    const result = await runReminderTick(
      new Date(DUE.getTime() + MAX_LATENESS_MS),
      send,
    );
    expect(result.missed).toBe(1);
    expect(send).not.toHaveBeenCalled();

    const [row] = await deliveries();
    expect(row).toMatchObject({ reminderId, status: "missed", sentAt: null });
    expect(loggedEntries(write)).toEqual([
      expect.objectContaining({
        event: "reminder.error",
        status: "missed",
        reminderId,
        scheduledFor: DUE.toISOString(),
      }),
    ]);
  });

  it("com 59 minutos de atraso ainda envia (CA7)", async () => {
    await addReminder({ eventId: await addEvent() });
    const result = await runReminderTick(
      new Date(DUE.getTime() + MAX_LATENESS_MS - 60_000),
      send,
    );
    expect(result.sent).toBe(1);
  });

  it("mudar o horário do item depois do envio gera um novo disparo (CA7)", async () => {
    const eventId = await addEvent();
    await addReminder({ eventId });
    await runReminderTick(JUST_AFTER, send);

    // O evento passa para as 16:00 (19:00 UTC); o disparo novo é às 18:45 UTC.
    await getDb()
      .update(event)
      .set({ startTime: "16:00", endTime: "17:00", updatedAt: JUST_AFTER })
      .where(eq(event.id, eventId));

    const result = await runReminderTick(
      new Date("2026-11-10T18:45:05Z"),
      send,
    );
    expect(result.sent).toBe(1);
    expect(send).toHaveBeenCalledTimes(2);
    const scheduled = (await deliveries())
      .map((row) => row.scheduledFor.toISOString())
      .sort();
    expect(scheduled).toEqual([
      "2026-11-10T16:45:00.000Z",
      "2026-11-10T18:45:00.000Z",
    ]);
  });

  it("duas verificações concorrentes enviam uma vez só (CA8)", async () => {
    await addReminder({ eventId: await addEvent() });

    const results = await Promise.all([
      runReminderTick(JUST_AFTER, send),
      runReminderTick(JUST_AFTER, send),
    ]);

    expect(send).toHaveBeenCalledTimes(1);
    expect(results.map((result) => result.sent).sort()).toEqual([0, 1]);
    expect(await deliveries()).toHaveLength(1);
  });

  it("grava failed e no_device a partir do resultado, com alerta sem o título (CA9)", async () => {
    const write = captureStderr();
    const failedId = await addReminder({ eventId: await addEvent() });
    send.mockRejectedValue(
      Object.assign(new Error("Received unexpected response code"), {
        statusCode: 500,
      }),
    );

    expect((await runReminderTick(JUST_AFTER, send)).failed).toBe(1);
    const [failed] = await deliveries();
    expect(failed).toMatchObject({
      reminderId: failedId,
      status: "failed",
      sent: 0,
      failed: 1,
    });

    // Sem nenhum aparelho inscrito.
    await getDb().delete(pushSubscription);
    const noDeviceId = await addReminder({ taskId: await addTask() });
    expect((await runReminderTick(JUST_AFTER, send)).noDevice).toBe(1);
    const noDevice = (await deliveries()).find(
      (row) => row.reminderId === noDeviceId,
    );
    expect(noDevice).toMatchObject({ status: "no_device", sent: 0, failed: 0 });

    const alerts = loggedEntries(write).filter(
      (entry) => entry.event === "reminder.error",
    );
    expect(alerts).toEqual([
      expect.objectContaining({ status: "failed", reminderId: failedId }),
      expect.objectContaining({ status: "no_device", reminderId: noDeviceId }),
    ]);
    const output = write.mock.calls.map((call) => String(call[0])).join("");
    expect(output).not.toMatch(/Dentista secreto|Pagar a luz/);
  });

  it("o envio com sucesso não gera alerta", async () => {
    const write = captureStderr();
    await addReminder({ eventId: await addEvent() });
    await runReminderTick(JUST_AFTER, send);
    expect(write).not.toHaveBeenCalled();
  });

  // SPEC-27, CA3: cada lembrete do item dispara e é registrado sozinho.
  it("dois lembretes vencidos no mesmo item geram dois envios e duas linhas", async () => {
    const eventId = await addEvent();
    const fifteen = await addReminder({ eventId }, 15);
    const thirty = await addReminder({ eventId }, 30);

    // Às 16:45:20 UTC, os dois (16:30 e 16:45) já venceram.
    const result = await runReminderTick(JUST_AFTER, send);
    expect(result.sent).toBe(2);
    expect(send).toHaveBeenCalledTimes(2);

    const rows = await deliveries();
    expect(rows.map((row) => row.reminderId).sort()).toEqual(
      [fifteen, thirty].sort(),
    );
    expect(
      rows.find((row) => row.reminderId === thirty)?.scheduledFor.toISOString(),
    ).toBe("2026-11-10T16:30:00.000Z");

    await runReminderTick(new Date(JUST_AFTER.getTime() + 30_000), send);
    expect(send).toHaveBeenCalledTimes(2);
    expect(await deliveries()).toHaveLength(2);
  });

  // SPEC-49, CA8: os lembretes valem para cada ocorrência de uma série.
  it("envia o lembrete de uma série semanal na ocorrência da semana, uma vez", async () => {
    // Toda terça desde 20/10; a série e o lembrete foram gravados em 09/11, depois da
    // ocorrência de 03/11, que fica sem linha.
    const saved = new Date("2026-11-09T10:00:00Z");
    const eventId = await addEvent({
      startDate: "2026-10-20",
      endDate: "2026-10-20",
      repeat: "weekly",
      createdAt: saved,
      updatedAt: saved,
    });
    const reminderId = await addReminder({ eventId }, 15, {
      createdAt: saved,
      updatedAt: saved,
    });

    expect((await runReminderTick(JUST_AFTER, send)).sent).toBe(1);
    expect(JSON.parse(send.mock.calls[0][1]).url).toBe("/?dia=2026-11-10");
    await runReminderTick(new Date(JUST_AFTER.getTime() + 30_000), send);

    expect(send).toHaveBeenCalledTimes(1);
    const rows = await deliveries();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ reminderId, status: "sent" });
    expect(rows[0].scheduledFor.toISOString()).toBe(DUE.toISOString());
  });

  it("dispara o dia anterior de uma série mensal de dia inteiro na véspera da ocorrência", async () => {
    await getDb()
      .insert(userPreference)
      .values({ userId: OWNER, allDayReminderTime: "20:00" });
    const eventId = await addEvent({
      startDate: "2026-09-11",
      startTime: null,
      endDate: "2026-09-11",
      endTime: null,
      repeat: "monthly",
    });
    await addReminder({ eventId }, null);

    // 10/11 20:00 em São Paulo = 23:00 UTC, véspera da ocorrência de 11/11.
    expect(
      (await runReminderTick(new Date("2026-11-10T22:59:50Z"), send)).sent,
    ).toBe(0);
    expect(
      (await runReminderTick(new Date("2026-11-10T23:00:10Z"), send)).sent,
    ).toBe(1);
    const [row] = await deliveries();
    expect(row.scheduledFor.toISOString()).toBe("2026-11-10T23:00:00.000Z");
  });

  // SPEC-50, CA8: as exceções da série valem para os lembretes. Série semanal das 14:00,
  // toda terça desde 03/11; a ocorrência de 10/11 dispara às 16:45 UTC sem exceção.
  describe("exceções da série", () => {
    async function weeklyWithException(
      values: Partial<typeof eventException.$inferInsert>,
    ) {
      const eventId = await addEvent({
        startDate: "2026-11-03",
        endDate: "2026-11-03",
        repeat: "weekly",
      });
      await getDb()
        .insert(eventException)
        .values({
          userId: OWNER,
          eventId,
          occurrenceDate: "2026-11-10",
          createdAt: SAVED,
          updatedAt: SAVED,
          ...values,
        });
      await addReminder({ eventId });
      return eventId;
    }

    it("não envia o lembrete da ocorrência cancelada", async () => {
      await weeklyWithException({ cancelled: true });

      expect((await runReminderTick(JUST_AFTER, send)).sent).toBe(0);
      expect(await deliveries()).toEqual([]);
    });

    it("envia o lembrete da ocorrência editada pelo horário novo", async () => {
      await weeklyWithException({
        title: "Dentista remarcado",
        location: "Rua B",
        startDate: "2026-11-10",
        startTime: "15:00",
        endDate: "2026-11-10",
        endTime: "16:00",
      });

      // 14:45 em São Paulo = 17:45 UTC, e não às 16:45 do horário da série.
      expect((await runReminderTick(JUST_AFTER, send)).sent).toBe(0);
      expect(
        (await runReminderTick(new Date("2026-11-10T17:45:10Z"), send)).sent,
      ).toBe(1);
      const payload = JSON.parse(send.mock.calls[0][1]);
      expect(payload.title).toContain("Dentista remarcado");
      const [row] = await deliveries();
      expect(row.scheduledFor.toISOString()).toBe("2026-11-10T17:45:00.000Z");
    });

    it("pula o lembrete com antecedência na ocorrência editada para dia inteiro", async () => {
      await getDb()
        .insert(userPreference)
        .values({ userId: OWNER, allDayReminderTime: "20:00" });
      await weeklyWithException({
        title: "Dentista",
        startDate: "2026-11-10",
        endDate: "2026-11-10",
      });

      for (const now of [
        new Date("2026-11-09T23:00:10Z"),
        JUST_AFTER,
        new Date("2026-11-10T17:45:10Z"),
      ]) {
        expect((await runReminderTick(now, send)).sent).toBe(0);
      }
      expect(await deliveries()).toEqual([]);
    });
  });
});
