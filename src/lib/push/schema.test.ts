import { describe, expect, it } from "vitest";

import { pushPayload, subscriptionInput } from "./schema";

// SPEC-25, CA2: validação da inscrição que chega do navegador e do payload.
const valid = {
  endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
  keys: { p256dh: "BNcR", auth: "tBHI" },
};

describe("subscriptionInput", () => {
  it("aceita uma inscrição https com as duas chaves", () => {
    expect(subscriptionInput.safeParse(valid).success).toBe(true);
    expect(
      subscriptionInput.safeParse({ ...valid, userAgent: "Chrome Android" })
        .success,
    ).toBe(true);
  });

  it.each([
    ["endpoint http", { ...valid, endpoint: "http://exemplo.com/push" }],
    ["endpoint que não é URL", { ...valid, endpoint: "não é url" }],
    ["p256dh vazia", { ...valid, keys: { ...valid.keys, p256dh: " " } }],
    ["auth vazia", { ...valid, keys: { ...valid.keys, auth: "" } }],
    ["sem chaves", { endpoint: valid.endpoint }],
    ["userAgent longo", { ...valid, userAgent: "x".repeat(301) }],
  ])("recusa %s", (_, input) => {
    expect(subscriptionInput.safeParse(input).success).toBe(false);
  });
});

describe("pushPayload", () => {
  it("aceita um caminho do próprio app", () => {
    expect(
      pushPayload.safeParse({ title: "kairo", body: "", url: "/semana" })
        .success,
    ).toBe(true);
  });

  it.each(["semana", "https://exemplo.com", "//exemplo.com"])(
    "recusa a url %s",
    (url) => {
      expect(
        pushPayload.safeParse({ title: "kairo", body: "", url }).success,
      ).toBe(false);
    },
  );
});
