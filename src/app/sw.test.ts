// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";

import { describe, expect, it, vi } from "vitest";

// SPEC-25, CA7: os handlers de push e notificationclick do public/sw.js, que continua
// sem fetch e sem cache (ADR 0009).
const source = readFileSync(
  path.resolve(import.meta.dirname, "../../public/sw.js"),
  "utf8",
);

type Listener = (event: unknown) => void;

function loadWorker(windows: unknown[] = []) {
  const listeners = new Map<string, Listener>();
  const showNotification = vi.fn(() => Promise.resolve());
  const openWindow = vi.fn(() => Promise.resolve(null));
  const self = {
    addEventListener: (type: string, listener: Listener) =>
      listeners.set(type, listener),
    skipWaiting: vi.fn(),
    registration: { showNotification },
    clients: {
      claim: vi.fn(() => Promise.resolve()),
      matchAll: vi.fn(() => Promise.resolve(windows)),
      openWindow,
    },
  };
  vm.runInNewContext(source, { self, URL });
  return { listeners, showNotification, openWindow, self };
}

// Dispara o evento e espera o que ele passou ao waitUntil.
async function dispatch(listener: Listener | undefined, event: object) {
  let pending: Promise<unknown> = Promise.resolve();
  listener?.({
    ...event,
    waitUntil: (promise: Promise<unknown>) => {
      pending = promise;
    },
  });
  await pending;
}

function pushEvent(data: unknown) {
  return {
    data:
      data === undefined
        ? null
        : {
            json: () => {
              if (typeof data === "string") return JSON.parse(data);
              return data;
            },
          },
  };
}

function clickEvent(url: unknown) {
  return { notification: { close: vi.fn(), data: { url } } };
}

describe("service worker", () => {
  it("só tem install, activate, push e notificationclick (sem fetch)", () => {
    const { listeners } = loadWorker();
    expect([...listeners.keys()].sort()).toEqual([
      "activate",
      "install",
      "notificationclick",
      "push",
    ]);
  });

  it("mostra a notificação com título, texto, ícone e url do payload", async () => {
    const { listeners, showNotification } = loadWorker();
    await dispatch(
      listeners.get("push"),
      pushEvent({ title: "kairo", body: "Dentista às 15h", url: "/semana" }),
    );

    expect(showNotification).toHaveBeenCalledWith("kairo", {
      body: "Dentista às 15h",
      icon: "/icons/kairo-icone-192.png",
      data: { url: "/semana" },
    });
  });

  it.each([
    ["outro site", "https://exemplo.com"],
    ["protocolo relativo", "//exemplo.com"],
    ["sem url", undefined],
  ])("troca a url por / quando ela é inválida (%s)", async (_, url) => {
    const { listeners, showNotification } = loadWorker();
    await dispatch(
      listeners.get("push"),
      pushEvent({ title: "kairo", body: "x", url }),
    );

    expect(showNotification).toHaveBeenCalledWith(
      "kairo",
      expect.objectContaining({ data: { url: "/" } }),
    );
  });

  it("mostra uma notificação padrão com payload ausente ou inválido", async () => {
    const { listeners, showNotification } = loadWorker();
    await dispatch(listeners.get("push"), pushEvent(undefined));
    await dispatch(listeners.get("push"), pushEvent("não é json"));

    expect(showNotification).toHaveBeenCalledTimes(2);
    expect(showNotification).toHaveBeenLastCalledWith("kairo", {
      body: "",
      icon: "/icons/kairo-icone-192.png",
      data: { url: "/" },
    });
  });

  it("no toque, fecha a notificação e foca uma janela aberta, navegando para a url", async () => {
    const client = {
      focus: vi.fn(() => Promise.resolve()),
      navigate: vi.fn(() => Promise.resolve()),
    };
    const { listeners, openWindow } = loadWorker([client]);
    const event = clickEvent("/semana");
    await dispatch(listeners.get("notificationclick"), event);

    expect(event.notification.close).toHaveBeenCalled();
    expect(client.focus).toHaveBeenCalled();
    expect(client.navigate).toHaveBeenCalledWith("/semana");
    expect(openWindow).not.toHaveBeenCalled();
  });

  it("no toque, sem janela aberta, abre uma nova na url (ou em / se ela for inválida)", async () => {
    const { listeners, openWindow } = loadWorker([]);
    await dispatch(listeners.get("notificationclick"), clickEvent("/tarefas"));
    await dispatch(
      listeners.get("notificationclick"),
      clickEvent("https://exemplo.com"),
    );

    expect(openWindow.mock.calls).toEqual([["/tarefas"], ["/"]]);
  });
});
