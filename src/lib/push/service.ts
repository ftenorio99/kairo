import { and, count, eq, sql } from "drizzle-orm";
import webPush from "web-push";

import { getDb } from "@/db";
import { pushSubscription } from "@/db/schema";
import { logError } from "@/lib/log/log-error";

import { getVapidConfig } from "./config";
import type { SubscriptionInput } from "./schema";
import type {
  PushPayload,
  SendFn,
  SendResult,
  StoredSubscription,
} from "./types";

// Camada de serviço do Web Push (SPEC-25, ADR 0010): recebe o userId e não conhece
// sessão (ADR 0004). A inscrição não tem exclusão lógica: apagar é físico.

// Só o tempo em que o lembrete ainda serve: o PRD pede atraso de no máximo 1 minuto.
export const PUSH_TTL_SECONDS = 60;

export const PUSH_NOT_CONFIGURED =
  "As notificações não estão configuradas neste servidor.";

// Notificação do botão "Enviar notificação de teste" da tela de ajustes.
export const TEST_NOTIFICATION: PushPayload = {
  title: "kairo",
  body: "Notificação de teste: as notificações estão funcionando neste aparelho.",
  url: "/",
};

export class PushNotConfiguredError extends Error {
  constructor() {
    super(PUSH_NOT_CONFIGURED);
    this.name = "PushNotConfiguredError";
  }
}

// Grava a inscrição do aparelho. O endpoint é único: repetir só atualiza as chaves, o dono
// e o updated_at, sem duplicar a linha.
export async function savePushSubscription(
  userId: string,
  input: SubscriptionInput,
): Promise<void> {
  const values = {
    userId,
    endpoint: input.endpoint,
    p256dh: input.keys.p256dh,
    auth: input.keys.auth,
    userAgent: input.userAgent ?? null,
  };
  await getDb()
    .insert(pushSubscription)
    .values(values)
    .onConflictDoUpdate({
      target: pushSubscription.endpoint,
      set: {
        userId: values.userId,
        p256dh: values.p256dh,
        auth: values.auth,
        userAgent: values.userAgent,
        updatedAt: sql`now()`,
      },
    });
}

// Apaga a inscrição do endpoint, só se ela for do usuário. Devolve se apagou.
export async function deletePushSubscription(
  userId: string,
  endpoint: string,
): Promise<boolean> {
  const rows = await getDb()
    .delete(pushSubscription)
    .where(
      and(
        eq(pushSubscription.userId, userId),
        eq(pushSubscription.endpoint, endpoint),
      ),
    )
    .returning({ id: pushSubscription.id });
  return rows.length > 0;
}

export async function countPushSubscriptions(userId: string): Promise<number> {
  const [row] = await getDb()
    .select({ value: count() })
    .from(pushSubscription)
    .where(eq(pushSubscription.userId, userId));
  return row.value;
}

export async function hasPushSubscription(
  userId: string,
  endpoint: string,
): Promise<boolean> {
  const rows = await getDb()
    .select({ id: pushSubscription.id })
    .from(pushSubscription)
    .where(
      and(
        eq(pushSubscription.userId, userId),
        eq(pushSubscription.endpoint, endpoint),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

// Envio real, com as chaves do servidor. Sem chaves, recusa sem falar com a rede.
export const defaultSend: SendFn = (subscription, payload) => {
  const vapid = getVapidConfig();
  if (!vapid) return Promise.reject(new PushNotConfiguredError());
  return webPush.sendNotification(subscription, payload, {
    TTL: PUSH_TTL_SECONDS,
    urgency: "high",
    vapidDetails: vapid,
  });
};

function statusCodeOf(error: unknown): number | undefined {
  if (typeof error === "object" && error !== null && "statusCode" in error) {
    const { statusCode } = error as { statusCode: unknown };
    if (typeof statusCode === "number") return statusCode;
  }
  return undefined;
}

// O endpoint carrega o identificador da inscrição: no log, só o host.
function endpointHost(endpoint: string): string {
  try {
    return new URL(endpoint).host;
  } catch {
    return "inválido";
  }
}

// Manda o payload para todos os aparelhos do usuário, em paralelo. 404 e 410 dizem que a
// inscrição expirou ou foi revogada: ela é apagada. Outras falhas mantêm a inscrição e vão
// para o log de erros (ADR 0008).
export async function sendPushToUser(
  userId: string,
  payload: PushPayload,
  send: SendFn = defaultSend,
): Promise<SendResult> {
  const rows = await getDb()
    .select()
    .from(pushSubscription)
    .where(eq(pushSubscription.userId, userId));

  const body = JSON.stringify(payload);
  const results = await Promise.allSettled(
    rows.map((row) => {
      const subscription: StoredSubscription = {
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
      };
      return send(subscription, body);
    }),
  );

  const result: SendResult = { sent: 0, removed: 0, failed: 0 };
  for (const [index, outcome] of results.entries()) {
    const row = rows[index];
    if (outcome.status === "fulfilled") {
      result.sent += 1;
      continue;
    }
    const statusCode = statusCodeOf(outcome.reason);
    if (statusCode === 404 || statusCode === 410) {
      await deletePushSubscription(userId, row.endpoint);
      result.removed += 1;
      continue;
    }
    result.failed += 1;
    logError("push.error", outcome.reason, {
      statusCode,
      endpointHost: endpointHost(row.endpoint),
    });
  }
  return result;
}
