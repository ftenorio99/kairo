import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { getDb } from "@/db";
import { pushSubscription, user } from "@/db/schema";
import { resetAuthTables } from "@/test/db";

import {
  countPushSubscriptions,
  defaultSend,
  deletePushSubscription,
  hasPushSubscription,
  PUSH_TTL_SECONDS,
  savePushSubscription,
  sendPushToUser,
} from "./service";
import type { SendFn } from "./types";

// SPEC-25, CA1 a CA4: inscrições de push e envio para todos os aparelhos (ADR 0010).
const OWNER = "user-owner";
const OTHER = "user-other";

const PHONE = "https://fcm.googleapis.com/fcm/send/phone-token";
const LAPTOP = "https://fcm.googleapis.com/fcm/send/laptop-token";

function sub(endpoint: string, p256dh = "p256dh-1", auth = "auth-1") {
  return { endpoint, keys: { p256dh, auth } };
}

async function rawRows() {
  return getDb().select().from(pushSubscription);
}

const payload = { title: "kairo", body: "Teste", url: "/" };

function rejectWith(statusCode: number) {
  return Promise.reject(
    Object.assign(new Error(`Received unexpected response code`), {
      name: "WebPushError",
      statusCode,
    }),
  );
}

describe("serviço de push", () => {
  beforeEach(async () => {
    await resetAuthTables();
    await getDb()
      .insert(user)
      .values([
        { id: OWNER, name: "Dono", email: "dono@exemplo.com" },
        { id: OTHER, name: "Outro", email: "outro@exemplo.com" },
      ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
  });

  describe("savePushSubscription", () => {
    it("grava a inscrição do aparelho com as chaves e o user agent", async () => {
      await savePushSubscription(OWNER, {
        ...sub(PHONE),
        userAgent: "Chrome Android",
      });

      const [row] = await rawRows();
      expect(row).toMatchObject({
        userId: OWNER,
        endpoint: PHONE,
        p256dh: "p256dh-1",
        auth: "auth-1",
        userAgent: "Chrome Android",
      });
    });

    it("com o mesmo endpoint, atualiza chaves, dono e updated_at sem duplicar", async () => {
      await savePushSubscription(OTHER, sub(PHONE));
      const [before] = await rawRows();
      await getDb()
        .update(pushSubscription)
        .set({ updatedAt: new Date(before.updatedAt.getTime() - 1000) })
        .where(eq(pushSubscription.endpoint, PHONE));

      await savePushSubscription(OWNER, sub(PHONE, "p256dh-2", "auth-2"));

      const rows = await rawRows();
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        id: before.id,
        userId: OWNER,
        p256dh: "p256dh-2",
        auth: "auth-2",
      });
      expect(rows[0].updatedAt.getTime()).toBeGreaterThan(
        before.updatedAt.getTime() - 1000,
      );
    });
  });

  describe("deletePushSubscription, hasPushSubscription e countPushSubscriptions", () => {
    it("apaga só a inscrição do endpoint pedido e do dono", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      await savePushSubscription(OWNER, sub(LAPTOP));

      expect(await deletePushSubscription(OTHER, PHONE)).toBe(false);
      expect(await countPushSubscriptions(OWNER)).toBe(2);

      expect(await deletePushSubscription(OWNER, PHONE)).toBe(true);
      expect(await hasPushSubscription(OWNER, PHONE)).toBe(false);
      expect(await hasPushSubscription(OWNER, LAPTOP)).toBe(true);
      expect(await countPushSubscriptions(OWNER)).toBe(1);
    });

    it("conta só as inscrições do usuário", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      await savePushSubscription(OTHER, sub(LAPTOP));

      expect(await countPushSubscriptions(OWNER)).toBe(1);
      expect(await hasPushSubscription(OWNER, LAPTOP)).toBe(false);
    });

    it("apaga as inscrições junto com o usuário", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      await getDb().delete(user).where(eq(user.id, OWNER));

      expect(await rawRows()).toHaveLength(0);
    });
  });

  describe("sendPushToUser", () => {
    it("manda o payload em JSON para todas as inscrições do usuário", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      await savePushSubscription(OWNER, sub(LAPTOP, "p2", "a2"));
      await savePushSubscription(OTHER, sub("https://outro.example/push"));
      const send = vi.fn<SendFn>(() => Promise.resolve());

      const result = await sendPushToUser(OWNER, payload, send);

      expect(result).toEqual({ sent: 2, removed: 0, failed: 0 });
      expect(send).toHaveBeenCalledTimes(2);
      expect(send).toHaveBeenCalledWith(
        { endpoint: LAPTOP, keys: { p256dh: "p2", auth: "a2" } },
        JSON.stringify(payload),
      );
    });

    it("sem inscrições, não manda nada", async () => {
      const send = vi.fn<SendFn>();
      expect(await sendPushToUser(OWNER, payload, send)).toEqual({
        sent: 0,
        removed: 0,
        failed: 0,
      });
      expect(send).not.toHaveBeenCalled();
    });

    it("apaga as inscrições que respondem 404 ou 410", async () => {
      const gone = "https://fcm.googleapis.com/fcm/send/gone";
      await savePushSubscription(OWNER, sub(PHONE));
      await savePushSubscription(OWNER, sub(LAPTOP));
      await savePushSubscription(OWNER, sub(gone));
      const send = vi.fn<SendFn>(({ endpoint }) => {
        if (endpoint === LAPTOP) return rejectWith(404);
        if (endpoint === gone) return rejectWith(410);
        return Promise.resolve();
      });
      const stderr = vi
        .spyOn(process.stderr, "write")
        .mockImplementation(() => true);

      const result = await sendPushToUser(OWNER, payload, send);

      expect(result).toEqual({ sent: 1, removed: 2, failed: 0 });
      expect((await rawRows()).map((row) => row.endpoint)).toEqual([PHONE]);
      expect(stderr).not.toHaveBeenCalled();
    });

    it("outras falhas mantêm a inscrição e vão para o log sem o endpoint completo", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      await savePushSubscription(OWNER, sub(LAPTOP));
      const send = vi.fn<SendFn>(({ endpoint }) =>
        endpoint === LAPTOP ? rejectWith(500) : Promise.resolve(),
      );
      const stderr = vi
        .spyOn(process.stderr, "write")
        .mockImplementation(() => true);

      const result = await sendPushToUser(OWNER, payload, send);

      expect(result).toEqual({ sent: 1, removed: 0, failed: 1 });
      expect(await countPushSubscriptions(OWNER)).toBe(2);
      expect(stderr).toHaveBeenCalledTimes(1);
      const line = String(stderr.mock.calls[0][0]);
      expect(JSON.parse(line)).toMatchObject({
        level: "error",
        event: "push.error",
        statusCode: 500,
        endpointHost: "fcm.googleapis.com",
      });
      expect(line).not.toContain("laptop-token");
    });

    it("uma falha sem statusCode (rede) também conta como falha", async () => {
      await savePushSubscription(OWNER, sub(PHONE));
      const stderr = vi
        .spyOn(process.stderr, "write")
        .mockImplementation(() => true);

      const result = await sendPushToUser(OWNER, payload, () =>
        Promise.reject(new Error("Socket timeout")),
      );

      expect(result).toEqual({ sent: 0, removed: 0, failed: 1 });
      expect(JSON.parse(String(stderr.mock.calls[0][0]))).toMatchObject({
        event: "push.error",
        message: "Socket timeout",
      });
    });
  });

  describe("defaultSend", () => {
    it("sem as chaves VAPID, recusa sem chamar o web-push", async () => {
      vi.stubEnv("VAPID_PUBLIC_KEY", "");
      const webPush = (await import("web-push")).default;
      const spy = vi.spyOn(webPush, "sendNotification");

      await expect(defaultSend(sub(PHONE), "{}")).rejects.toThrow(
        "As notificações não estão configuradas neste servidor.",
      );
      expect(spy).not.toHaveBeenCalled();
    });

    it("manda com TTL de 60 s, urgência alta e as chaves do servidor", async () => {
      vi.stubEnv("VAPID_PUBLIC_KEY", "pub");
      vi.stubEnv("VAPID_PRIVATE_KEY", "priv");
      vi.stubEnv("VAPID_SUBJECT", "mailto:eu@exemplo.com");
      const webPush = (await import("web-push")).default;
      const spy = vi
        .spyOn(webPush, "sendNotification")
        .mockResolvedValue({ statusCode: 201, body: "", headers: {} });

      await defaultSend(sub(PHONE), "{}");

      expect(PUSH_TTL_SECONDS).toBe(60);
      expect(spy).toHaveBeenCalledWith(sub(PHONE), "{}", {
        TTL: 60,
        urgency: "high",
        vapidDetails: {
          publicKey: "pub",
          privateKey: "priv",
          subject: "mailto:eu@exemplo.com",
        },
      });
    });
  });
});
