import type { z } from "zod";

import type { pushPayload } from "./schema";

export type PushPayload = z.output<typeof pushPayload>;

// Resultado de um envio para todos os aparelhos do usuário. A #26 grava isto no log de envio.
export type SendResult = { sent: number; removed: number; failed: number };

export type StoredSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};

// Envio de um push para uma inscrição. Rejeita com um erro que pode ter `statusCode`
// (WebPushError do web-push) quando o serviço de push responde fora de 2xx.
export type SendFn = (
  subscription: StoredSubscription,
  payload: string,
) => Promise<unknown>;

export type PushStatus = {
  configured: boolean;
  // Chave pública VAPID, para o navegador criar a inscrição; null sem chaves no servidor.
  publicKey: string | null;
  count: number;
  subscribed: boolean;
};
