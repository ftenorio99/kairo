import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import {
  PushSettings,
  sendMessage,
  urlBase64ToUint8Array,
} from "./push-settings";

vi.mock("@/app/actions/push", () => ({
  deletePushSubscriptionAction: vi.fn(),
  savePushSubscriptionAction: vi.fn(),
  sendTestNotification: vi.fn(),
}));

// SPEC-25, CA5: os estados da seção que não dependem de um push de verdade. O fluxo de
// ativar e desativar fica no e2e (e2e/push.spec.ts).

function simulateSupport() {
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("Notification", { permission: "default" });
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { ready: new Promise(() => {}) },
  });
}

describe("PushSettings", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("num navegador sem push, avisa e não mostra botões", async () => {
    render(<PushSettings publicKey="BPub" initialCount={0} />);

    expect(
      await screen.findByText("Este navegador não recebe notificações."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("sem as chaves no servidor, avisa e não mostra botões nem contador", async () => {
    simulateSupport();
    render(<PushSettings publicKey={null} initialCount={0} />);

    expect(
      await screen.findByText(
        "As notificações não estão configuradas neste servidor.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(
      screen.queryByText(/Aparelhos com notificações ativas/),
    ).not.toBeInTheDocument();
  });
});

describe("sendMessage", () => {
  it.each([
    [{ sent: 2, removed: 0, failed: 0 }, "Enviada para 2 aparelho(s)."],
    [
      { sent: 1, removed: 1, failed: 0 },
      "Enviada para 1 aparelho(s). 1 aparelho(s) sem inscrição válida foram removidos.",
    ],
    [
      { sent: 0, removed: 1, failed: 1 },
      "Não foi possível enviar a notificação. Tente de novo.",
    ],
  ])("%o → %s", (result, expected) => {
    expect(sendMessage(result)).toBe(expected);
  });
});

describe("urlBase64ToUint8Array", () => {
  it("converte base64url sem padding para bytes", () => {
    expect(Array.from(urlBase64ToUint8Array("-_8"))).toEqual([251, 255]);
  });
});
