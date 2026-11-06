// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { requireSession } from "@/lib/auth/session";
import * as service from "@/lib/push/service";

import {
  deletePushSubscriptionAction,
  getPushStatus,
  savePushSubscriptionAction,
  sendTestNotification,
} from "./push";

vi.mock("@/lib/auth/session", () => ({ requireSession: vi.fn() }));
vi.mock("@/lib/push/service", async (importOriginal) => {
  const original = await importOriginal<typeof service>();
  return {
    ...original,
    savePushSubscription: vi.fn(),
    deletePushSubscription: vi.fn(),
    countPushSubscriptions: vi.fn(),
    hasPushSubscription: vi.fn(),
    sendPushToUser: vi.fn(),
  };
});

// SPEC-25, CA2, CA5 e CA6: as Server Actions das notificações.
const USER_ID = "u1";
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";

const someSession = { user: { id: USER_ID }, session: { id: "s1" } } as Awaited<
  ReturnType<typeof requireSession>
>;

const validSubscription = {
  endpoint: ENDPOINT,
  keys: { p256dh: "p", auth: "a" },
};

function configure() {
  vi.stubEnv("VAPID_PUBLIC_KEY", "pub");
  vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
  vi.stubEnv("VAPID_SUBJECT", "mailto:eu@exemplo.com");
}

const calls = [
  [
    "savePushSubscriptionAction",
    () => savePushSubscriptionAction(validSubscription),
  ],
  [
    "deletePushSubscriptionAction",
    () => deletePushSubscriptionAction({ endpoint: ENDPOINT }),
  ],
  ["getPushStatus", () => getPushStatus({ endpoint: ENDPOINT })],
  ["sendTestNotification", () => sendTestNotification()],
] as const;

describe("actions de push", () => {
  beforeEach(() => {
    vi.mocked(requireSession).mockResolvedValue(someSession);
    vi.mocked(service.countPushSubscriptions).mockResolvedValue(1);
  });

  afterEach(() => {
    vi.clearAllMocks();
    vi.unstubAllEnvs();
  });

  it.each(calls)("%s exige sessão antes de tudo", async (_, call) => {
    configure();
    vi.mocked(requireSession).mockRejectedValue(new Error("Não autenticado"));

    await expect(call()).rejects.toThrow("Não autenticado");
    expect(service.savePushSubscription).not.toHaveBeenCalled();
    expect(service.deletePushSubscription).not.toHaveBeenCalled();
    expect(service.countPushSubscriptions).not.toHaveBeenCalled();
    expect(service.hasPushSubscription).not.toHaveBeenCalled();
    expect(service.sendPushToUser).not.toHaveBeenCalled();
  });

  describe("savePushSubscriptionAction", () => {
    it("grava a inscrição do usuário da sessão e devolve o contador", async () => {
      const result = await savePushSubscriptionAction({
        ...validSubscription,
        userAgent: "Chrome",
      });

      expect(result).toEqual({ ok: true, data: { count: 1 } });
      expect(service.savePushSubscription).toHaveBeenCalledWith(USER_ID, {
        ...validSubscription,
        userAgent: "Chrome",
      });
    });

    it("recusa uma inscrição inválida sem gravar", async () => {
      const result = await savePushSubscriptionAction({
        endpoint: "http://exemplo.com",
        keys: { p256dh: "", auth: "a" },
      });

      expect(result.ok).toBe(false);
      expect(service.savePushSubscription).not.toHaveBeenCalled();
    });
  });

  it("deletePushSubscriptionAction apaga a inscrição do usuário e devolve o contador", async () => {
    vi.mocked(service.countPushSubscriptions).mockResolvedValue(0);

    const result = await deletePushSubscriptionAction({ endpoint: ENDPOINT });

    expect(result).toEqual({ ok: true, data: { count: 0 } });
    expect(service.deletePushSubscription).toHaveBeenCalledWith(
      USER_ID,
      ENDPOINT,
    );
  });

  describe("getPushStatus", () => {
    it("diz se o servidor tem chaves, o contador e se o aparelho está inscrito", async () => {
      configure();
      vi.mocked(service.hasPushSubscription).mockResolvedValue(true);

      expect(await getPushStatus({ endpoint: ENDPOINT })).toEqual({
        ok: true,
        data: {
          configured: true,
          publicKey: "pub",
          count: 1,
          subscribed: true,
        },
      });
      expect(service.hasPushSubscription).toHaveBeenCalledWith(
        USER_ID,
        ENDPOINT,
      );
    });

    it("sem chaves e sem endpoint, não está configurado nem inscrito", async () => {
      expect(await getPushStatus()).toEqual({
        ok: true,
        data: {
          configured: false,
          publicKey: null,
          count: 1,
          subscribed: false,
        },
      });
      expect(service.hasPushSubscription).not.toHaveBeenCalled();
    });
  });

  describe("sendTestNotification", () => {
    it("manda a notificação de teste para os aparelhos do usuário", async () => {
      configure();
      vi.mocked(service.sendPushToUser).mockResolvedValue({
        sent: 2,
        removed: 1,
        failed: 0,
      });

      expect(await sendTestNotification()).toEqual({
        ok: true,
        data: { sent: 2, removed: 1, failed: 0 },
      });
      expect(service.sendPushToUser).toHaveBeenCalledWith(USER_ID, {
        title: "kairo",
        body: "Notificação de teste: as notificações estão funcionando neste aparelho.",
        url: "/",
      });
    });

    it("sem as chaves VAPID, devolve erro sem enviar", async () => {
      expect(await sendTestNotification()).toEqual({
        ok: false,
        errors: {
          push: ["As notificações não estão configuradas neste servidor."],
        },
      });
      expect(service.sendPushToUser).not.toHaveBeenCalled();
    });
  });
});
