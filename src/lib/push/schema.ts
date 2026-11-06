import { z } from "zod";

// Validação das inscrições que chegam do navegador e do payload do push (SPEC-25).

export const subscriptionInput = z.object({
  endpoint: z
    .url({ protocol: /^https$/, error: "Endpoint inválido." })
    .max(2000, "Endpoint inválido."),
  keys: z.object({
    p256dh: z.string().trim().min(1, "Chave p256dh ausente.").max(200),
    auth: z.string().trim().min(1, "Chave auth ausente.").max(100),
  }),
  userAgent: z.string().max(300).optional(),
});

export type SubscriptionInput = z.output<typeof subscriptionInput>;

export const endpointInput = z.object({
  endpoint: z.string().min(1, "Endpoint inválido.").max(2000),
});

// O url é sempre um caminho do próprio app, para o toque na notificação não abrir outro site.
export const pushPayload = z.object({
  title: z.string().min(1),
  body: z.string(),
  url: z
    .string()
    .startsWith("/")
    .refine((value) => !value.startsWith("//")),
});
