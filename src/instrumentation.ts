import type { Instrumentation } from "next";

// O agendador dos lembretes roda dentro do servidor Node (SPEC-26, ADR 0011). O `register`
// é chamado uma vez por instância do servidor. Ele não inicia o laço no runtime Edge, com
// REMINDER_SCHEDULER=off (e2e) nem sem as chaves VAPID, já que sem elas nenhum envio sai.
// A marca em globalThis evita um segundo laço se o módulo for reavaliado no `next dev`.
const globalForScheduler = globalThis as unknown as {
  kairoReminderScheduler?: () => void;
};

export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (process.env.REMINDER_SCHEDULER === "off") return;
  if (globalForScheduler.kairoReminderScheduler) return;

  const { getVapidConfig } = await import("@/lib/push/config");
  if (!getVapidConfig()) return;

  const { startReminderScheduler } = await import("@/lib/reminders/scheduler");
  globalForScheduler.kairoReminderScheduler = startReminderScheduler();
}

// Todo erro de servidor capturado pelo Next (render, rota e action) vira uma
// linha `request.error` no stderr (ADR 0008). Os erros do `proxy` são gravados
// pelo próprio `proxy` (#59): com ele em Node, o Next 16.4 não os repassa para
// cá, e ignorá-los aqui evita a linha em dobro se uma versão futura repassar.
// O Next compila este arquivo também para o Edge: o logger usa `process.stderr`,
// então entra só por `import()` no Node, para ficar fora do pacote Edge (#97).
export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  if (context.routeType === "proxy") return;

  const { logRequestError } = await import("@/lib/log/log-request-error");

  const digest =
    typeof error === "object" && error !== null && "digest" in error
      ? String(error.digest)
      : undefined;

  logRequestError(error, request, {
    routePath: context.routePath,
    routeType: context.routeType,
    digest,
  });
};
