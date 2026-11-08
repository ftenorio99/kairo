import {
  and,
  between,
  eq,
  gte,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
} from "drizzle-orm";

import { getDb } from "@/db";
import {
  event,
  eventException,
  reminder,
  reminderDelivery,
  task,
  userPreference,
} from "@/db/schema";
import { addDays } from "@/lib/agenda/dates";
import { expandOccurrences } from "@/lib/events/recurrence";
import { loadExceptions } from "@/lib/events/service";
import { logError } from "@/lib/log/log-error";
import { defaultSend, sendPushToUser } from "@/lib/push/service";
import type { SendFn, SendResult } from "@/lib/push/types";
import { todayInSaoPaulo } from "@/lib/tasks/format";

import { computeDueAt } from "./due";
import { buildReminderPayload, type ReminderItem } from "./payload";
import { DAY_BEFORE } from "./options";
import { reminderScheduleError } from "./schema";

// Agendador dos lembretes (SPEC-26, ADR 0011). Cada verificação procura os lembretes cujo
// horário já chegou e ainda não têm linha no log de envio, e envia os que estão com menos
// de 1 hora de atraso. A linha do log é gravada antes do envio e serve de trava: só quem
// consegue inseri-la envia, mesmo com duas instâncias do servidor.

export const SCHEDULER_INTERVAL_MS = 30_000;
export const MAX_LATENESS_MS = 60 * 60 * 1000;

// A maior antecedência (1 semana) mais o "no dia anterior", com folga: itens fora desta
// janela de datas não têm lembrete vencendo agora nem atrasado o bastante para importar.
const WINDOW_DAYS = 8;

export type DeliveryStatus = "sent" | "failed" | "no_device" | "missed";

export type TickResult = {
  sent: number;
  failed: number;
  noDevice: number;
  missed: number;
};

type Candidate = {
  reminderId: string;
  userId: string;
  offsetMinutes: number | null;
  allDayTime: string | null;
  // O lembrete só vale para horários depois da última gravação dele e do item.
  savedAt: Date;
  item: ReminderItem;
};

function latest(a: Date, b: Date) {
  return a.getTime() > b.getTime() ? a : b;
}

// Status do log a partir do resultado do envio (CA9).
export function deliveryStatus(result: SendResult): DeliveryStatus {
  if (result.sent > 0) return "sent";
  if (result.failed > 0) return "failed";
  return "no_device";
}

// Um candidato por ocorrência que começa na janela: os eventos comuns pela start_date, e as
// séries pelas ocorrências, cada uma com a própria data (SPEC-49, CA8). As exceções da série
// valem (SPEC-50, CA8): a cancelada não gera candidato, e a editada usa a própria data, hora,
// título e local, mesmo movida de fora da janela para dentro dela.
async function eventCandidates(from: string, to: string): Promise<Candidate[]> {
  const db = getDb();
  const editedInWindow = db
    .select({ eventId: eventException.eventId })
    .from(eventException)
    .where(
      and(
        isNull(eventException.deletedAt),
        eq(eventException.cancelled, false),
        between(eventException.startDate, from, to),
      ),
    );
  const rows = await db
    .select({ reminder, event, allDayTime: userPreference.allDayReminderTime })
    .from(reminder)
    .innerJoin(event, eq(reminder.eventId, event.id))
    .leftJoin(userPreference, eq(userPreference.userId, reminder.userId))
    .where(
      and(
        isNull(reminder.deletedAt),
        isNull(event.deletedAt),
        eq(event.userId, reminder.userId),
        or(
          and(isNull(event.repeat), between(event.startDate, from, to)),
          and(
            isNotNull(event.repeat),
            or(
              and(
                lte(event.startDate, to),
                or(isNull(event.repeatUntil), gte(event.repeatUntil, from)),
              ),
              inArray(event.id, editedInWindow),
            ),
          ),
        ),
      ),
    );

  const exceptions = await loadExceptions(db, [
    ...new Set(
      rows.filter((row) => row.event.repeat).map((row) => row.event.id),
    ),
  ]);

  return rows.flatMap((row) => {
    const occurrences = row.event.repeat
      ? expandOccurrences(
          row.event,
          from,
          to,
          exceptions.get(row.event.id) ?? [],
        ).filter((item) => item.startDate >= from && item.startDate <= to)
      : [row.event];

    return occurrences
      .filter(
        // Uma ocorrência editada pode ter mudado de com hora para dia inteiro, ou o contrário.
        (item) =>
          reminderScheduleError([row.reminder.offsetMinutes ?? DAY_BEFORE], {
            hasDate: true,
            timed: item.startTime !== null,
          }) === null,
      )
      .map((item) => ({
        reminderId: row.reminder.id,
        userId: row.reminder.userId,
        offsetMinutes: row.reminder.offsetMinutes,
        allDayTime: row.allDayTime,
        savedAt: latest(row.reminder.updatedAt, row.event.updatedAt),
        item: {
          kind: "event" as const,
          title: item.title,
          date: item.startDate,
          time: item.startTime,
          location: item.location,
        },
      }));
  });
}

async function taskCandidates(from: string, to: string): Promise<Candidate[]> {
  const rows = await getDb()
    .select({ reminder, task, allDayTime: userPreference.allDayReminderTime })
    .from(reminder)
    .innerJoin(task, eq(reminder.taskId, task.id))
    .leftJoin(userPreference, eq(userPreference.userId, reminder.userId))
    .where(
      and(
        isNull(reminder.deletedAt),
        isNull(task.deletedAt),
        isNull(task.completedAt),
        eq(task.userId, reminder.userId),
        isNotNull(task.dueDate),
        between(task.dueDate, from, to),
      ),
    );

  return rows.map((row) => ({
    reminderId: row.reminder.id,
    userId: row.reminder.userId,
    offsetMinutes: row.reminder.offsetMinutes,
    allDayTime: row.allDayTime,
    savedAt: latest(row.reminder.updatedAt, row.task.updatedAt),
    item: {
      kind: "task",
      title: row.task.title,
      date: row.task.dueDate!,
      time: row.task.dueTime,
    },
  }));
}

// Disparos já registrados, como "<lembrete>|<instante>", para não tentar de novo.
async function recordedDeliveries(reminderIds: string[]) {
  if (reminderIds.length === 0) return new Set<string>();
  const rows = await getDb()
    .select({
      reminderId: reminderDelivery.reminderId,
      scheduledFor: reminderDelivery.scheduledFor,
    })
    .from(reminderDelivery)
    .where(inArray(reminderDelivery.reminderId, reminderIds));
  return new Set(
    rows.map((row) => `${row.reminderId}|${row.scheduledFor.getTime()}`),
  );
}

// Grava a linha do disparo; devolve o id só para quem a inseriu (a trava).
async function claim(
  candidate: Candidate,
  scheduledFor: Date,
  status: "pending" | "missed",
): Promise<string | null> {
  const [row] = await getDb()
    .insert(reminderDelivery)
    .values({
      reminderId: candidate.reminderId,
      userId: candidate.userId,
      scheduledFor,
      status,
    })
    .onConflictDoNothing({
      target: [reminderDelivery.reminderId, reminderDelivery.scheduledFor],
    })
    .returning({ id: reminderDelivery.id });
  return row?.id ?? null;
}

// Alerta no log de erros (ADR 0008), sem o título do item.
function alert(status: DeliveryStatus, reminderId: string, scheduledFor: Date) {
  logError("reminder.error", new Error(`Lembrete não entregue: ${status}`), {
    status,
    reminderId,
    scheduledFor: scheduledFor.toISOString(),
  });
}

export async function runReminderTick(
  now: Date = new Date(),
  send: SendFn = defaultSend,
): Promise<TickResult> {
  const today = todayInSaoPaulo(now);
  const from = addDays(today, -WINDOW_DAYS);
  const to = addDays(today, WINDOW_DAYS);

  const candidates = [
    ...(await eventCandidates(from, to)),
    ...(await taskCandidates(from, to)),
  ];
  const recorded = await recordedDeliveries(
    candidates.map((candidate) => candidate.reminderId),
  );

  const result: TickResult = { sent: 0, failed: 0, noDevice: 0, missed: 0 };
  for (const candidate of candidates) {
    const dueAt = computeDueAt({
      date: candidate.item.date,
      time: candidate.item.time,
      offsetMinutes: candidate.offsetMinutes,
      allDayTime: candidate.allDayTime,
    });
    if (!dueAt || dueAt.getTime() > now.getTime()) continue;
    // Já tinha passado quando o lembrete ou o item foi salvo: nunca esteve agendado.
    if (dueAt.getTime() < candidate.savedAt.getTime()) continue;
    if (recorded.has(`${candidate.reminderId}|${dueAt.getTime()}`)) continue;

    if (now.getTime() - dueAt.getTime() >= MAX_LATENESS_MS) {
      if (await claim(candidate, dueAt, "missed")) {
        alert("missed", candidate.reminderId, dueAt);
        result.missed += 1;
      }
      continue;
    }

    const deliveryId = await claim(candidate, dueAt, "pending");
    if (!deliveryId) continue;
    const status = await finish(candidate, deliveryId, dueAt, send, now);
    if (status === "sent") result.sent += 1;
    else if (status === "failed") result.failed += 1;
    else result.noDevice += 1;
  }
  return result;
}

async function finish(
  candidate: Candidate,
  deliveryId: string,
  scheduledFor: Date,
  send: SendFn,
  now: Date,
): Promise<DeliveryStatus> {
  let result: SendResult = { sent: 0, removed: 0, failed: 1 };
  try {
    // O dia relativo ("Hoje", "Amanhã") é o da verificação que achou o lembrete.
    const payload = buildReminderPayload(candidate.item, now);
    result = await sendPushToUser(candidate.userId, payload, send);
  } catch (error) {
    logError("reminder.send_error", error, {
      reminderId: candidate.reminderId,
    });
  }

  const status = deliveryStatus(result);
  await getDb()
    .update(reminderDelivery)
    .set({ status, sentAt: new Date(), ...result })
    .where(eq(reminderDelivery.id, deliveryId));

  if (status !== "sent") alert(status, candidate.reminderId, scheduledFor);
  return status;
}

type SchedulerOptions = {
  intervalMs?: number;
  tick?: () => Promise<unknown>;
};

// Laço do agendador (CA11): uma verificação logo ao iniciar e outra a cada intervalo, sem
// duas ao mesmo tempo no mesmo processo. Um erro vai para o log e não para o laço. Devolve
// a função que para o laço.
export function startReminderScheduler({
  intervalMs = SCHEDULER_INTERVAL_MS,
  tick = () => runReminderTick(),
}: SchedulerOptions = {}): () => void {
  let running = false;

  async function check() {
    if (running) return;
    running = true;
    try {
      await tick();
    } catch (error) {
      logError("reminder.tick_error", error);
    } finally {
      running = false;
    }
  }

  void check();
  const timer = setInterval(() => void check(), intervalMs);
  // O laço não segura o processo aberto sozinho.
  timer.unref?.();
  return () => clearInterval(timer);
}
