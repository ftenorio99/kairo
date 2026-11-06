"use server";

import type { z } from "zod";

import { requireSession } from "@/lib/auth/session";
import { getVapidConfig } from "@/lib/push/config";
import { endpointInput, subscriptionInput } from "@/lib/push/schema";
import * as service from "@/lib/push/service";
import type { PushStatus, SendResult } from "@/lib/push/types";
import { fieldErrors } from "@/lib/tasks/schema";
import type { ActionResult } from "@/lib/tasks/types";

// Server Actions das notificações (SPEC-25), no padrão do ADR 0004: sessão antes de tudo
// (ADR 0003), validação com zod e o serviço. Sem refresh(): a tela de ajustes atualiza o
// próprio estado com o resultado.

const NOT_CONFIGURED: ActionResult<never> = {
  ok: false,
  errors: { push: [service.PUSH_NOT_CONFIGURED] },
};

export async function savePushSubscriptionAction(
  input: z.input<typeof subscriptionInput>,
): Promise<ActionResult<{ count: number }>> {
  const session = await requireSession();
  const parsed = subscriptionInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  await service.savePushSubscription(session.user.id, parsed.data);
  return {
    ok: true,
    data: { count: await service.countPushSubscriptions(session.user.id) },
  };
}

export async function deletePushSubscriptionAction(
  input: z.input<typeof endpointInput>,
): Promise<ActionResult<{ count: number }>> {
  const session = await requireSession();
  const parsed = endpointInput.safeParse(input);
  if (!parsed.success) return { ok: false, errors: fieldErrors(parsed.error) };

  await service.deletePushSubscription(session.user.id, parsed.data.endpoint);
  return {
    ok: true,
    data: { count: await service.countPushSubscriptions(session.user.id) },
  };
}

export async function getPushStatus(
  input: { endpoint?: string } = {},
): Promise<ActionResult<PushStatus>> {
  const session = await requireSession();
  const userId = session.user.id;
  const vapid = getVapidConfig();
  const count = await service.countPushSubscriptions(userId);
  const subscribed = input.endpoint
    ? await service.hasPushSubscription(userId, input.endpoint)
    : false;
  return {
    ok: true,
    data: {
      configured: vapid !== null,
      publicKey: vapid?.publicKey ?? null,
      count,
      subscribed,
    },
  };
}

export async function sendTestNotification(): Promise<
  ActionResult<SendResult>
> {
  const session = await requireSession();
  if (!getVapidConfig()) return NOT_CONFIGURED;

  const result = await service.sendPushToUser(
    session.user.id,
    service.TEST_NOTIFICATION,
  );
  return { ok: true, data: result };
}
