"use client";

import { useEffect, useState } from "react";

import {
  deletePushSubscriptionAction,
  savePushSubscriptionAction,
  sendTestNotification,
} from "@/app/actions/push";
import { Button } from "@/components/ui/button";
import type { SendResult } from "@/lib/push/types";

// Seção Notificações da tela de ajustes (SPEC-25): ativa, testa e desativa o push neste
// aparelho. A chave pública chega por prop, lida no servidor (ADR 0010).

type State =
  "loading" | "unsupported" | "unconfigured" | "denied" | "off" | "on";

const MESSAGES: Record<Exclude<State, "loading" | "on" | "off">, string> = {
  unsupported: "Este navegador não recebe notificações.",
  unconfigured: "As notificações não estão configuradas neste servidor.",
  denied:
    "As notificações estão bloqueadas neste navegador. Libere nas configurações do site e recarregue a página.",
};

const ACTIVATE_FAILED =
  "Não foi possível ativar as notificações. Tente de novo.";
const DEACTIVATE_FAILED =
  "Não foi possível desativar as notificações. Tente de novo.";
const SEND_FAILED = "Não foi possível enviar a notificação. Tente de novo.";

// Chave VAPID em base64url para os bytes que o pushManager.subscribe pede (guia de PWA do Next).
export function urlBase64ToUint8Array(
  base64String: string,
): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

function sameKey(current: ArrayBuffer | null, expected: Uint8Array): boolean {
  if (!current) return false;
  const bytes = new Uint8Array(current);
  return (
    bytes.length === expected.length &&
    bytes.every((byte, index) => byte === expected[index])
  );
}

function isSupported(): boolean {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function toInput(subscription: PushSubscription) {
  const json = subscription.toJSON();
  return {
    endpoint: subscription.endpoint,
    keys: { p256dh: json.keys?.p256dh ?? "", auth: json.keys?.auth ?? "" },
    userAgent: navigator.userAgent.slice(0, 300),
  };
}

export function sendMessage(result: SendResult): string {
  if (result.sent === 0) return SEND_FAILED;
  const sent = `Enviada para ${result.sent} aparelho(s).`;
  if (result.removed === 0) return sent;
  return `${sent} ${result.removed} aparelho(s) sem inscrição válida foram removidos.`;
}

export function PushSettings({
  publicKey,
  initialCount,
}: {
  publicKey: string | null;
  initialCount: number;
}) {
  const [state, setState] = useState<State>("loading");
  const [count, setCount] = useState(initialCount);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  // Ao abrir: descobre o estado do aparelho, regrava no servidor uma inscrição que ele
  // não tem (passo 5) e descarta a feita com outra chave pública (passo 6).
  useEffect(() => {
    let cancelled = false;

    async function detect(): Promise<State> {
      if (!isSupported()) return "unsupported";
      if (!publicKey) return "unconfigured";
      if (Notification.permission === "denied") return "denied";

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) return "off";

      if (
        !sameKey(
          subscription.options.applicationServerKey,
          urlBase64ToUint8Array(publicKey),
        )
      ) {
        await subscription.unsubscribe();
        const result = await deletePushSubscriptionAction({
          endpoint: subscription.endpoint,
        });
        if (result.ok && !cancelled) setCount(result.data.count);
        return "off";
      }

      const result = await savePushSubscriptionAction(toInput(subscription));
      if (result.ok && !cancelled) setCount(result.data.count);
      return "on";
    }

    detect()
      .then((next) => {
        if (!cancelled) setState(next);
      })
      .catch(() => {
        if (!cancelled) setState("off");
      });

    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  async function activate() {
    if (!publicKey) return;
    setBusy(true);
    setMessage(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission === "denied") {
        setState("denied");
        return;
      }
      if (permission !== "granted") return;

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      const result = await savePushSubscriptionAction(toInput(subscription));
      if (!result.ok) {
        await subscription.unsubscribe();
        setMessage(ACTIVATE_FAILED);
        return;
      }
      setCount(result.data.count);
      setState("on");
    } catch {
      setMessage(ACTIVATE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  async function deactivate() {
    setBusy(true);
    setMessage(null);
    try {
      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription();
      if (subscription) {
        const { endpoint } = subscription;
        await subscription.unsubscribe();
        const result = await deletePushSubscriptionAction({ endpoint });
        if (result.ok) setCount(result.data.count);
      }
      setState("off");
    } catch {
      setMessage(DEACTIVATE_FAILED);
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    setBusy(true);
    setMessage(null);
    try {
      const result = await sendTestNotification();
      if (!result.ok) {
        setMessage(result.errors.push?.[0] ?? SEND_FAILED);
        return;
      }
      setMessage(sendMessage(result.data));
      // Inscrições removidas por expirar mudam o contador.
      setCount((current) => Math.max(0, current - result.data.removed));
    } catch {
      setMessage(SEND_FAILED);
    } finally {
      setBusy(false);
    }
  }

  if (state === "loading") {
    return <p className="text-muted-foreground">Carregando…</p>;
  }

  return (
    <div className="space-y-3">
      {state === "on" && <p>As notificações estão ativas neste aparelho.</p>}
      {state === "off" && (
        <p>As notificações estão desativadas neste aparelho.</p>
      )}
      {state !== "on" && state !== "off" && (
        <p className="text-muted-foreground">{MESSAGES[state]}</p>
      )}

      {state === "off" && (
        <Button onClick={activate} disabled={busy}>
          Ativar notificações neste aparelho
        </Button>
      )}
      {state === "on" && (
        <div className="flex flex-wrap gap-2">
          <Button onClick={sendTest} disabled={busy}>
            Enviar notificação de teste
          </Button>
          <Button variant="outline" onClick={deactivate} disabled={busy}>
            Desativar neste aparelho
          </Button>
        </div>
      )}

      {publicKey && (
        <p className="text-sm text-muted-foreground">
          Aparelhos com notificações ativas: {count}
        </p>
      )}

      <p role="status" aria-live="polite" className="text-sm">
        {message}
      </p>
    </div>
  );
}
