// Service worker do kairo (SPEC-24, SPEC-25, ADR 0009, ADR 0010).
//
// Não tem handler de `fetch` e não guarda nada em cache: o uso offline está fora do
// escopo do PRD, e toda requisição vai à rede. Recebe os pushes do servidor e abre o
// app quando o usuário toca na notificação.

const NOTIFICATION_ICON = "/icons/kairo-icone-192.png";

// Só caminhos do próprio app: qualquer outra coisa vira a tela inicial.
function safeUrl(value) {
  return typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//")
    ? value
    : "/";
}

function readPayload(event) {
  if (!event.data) return {};
  try {
    const parsed = event.data.json();
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

self.addEventListener("install", () => {
  // Uma versão nova assume sem esperar as abas antigas fecharem.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  const payload = readPayload(event);
  const title =
    typeof payload.title === "string" && payload.title
      ? payload.title
      : "kairo";
  const body = typeof payload.body === "string" ? payload.body : "";

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: NOTIFICATION_ICON,
      data: { url: safeUrl(payload.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = safeUrl(event.notification.data && event.notification.data.url);

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const client = windows[0];
      if (client) {
        await client.focus();
        if ("navigate" in client) await client.navigate(url);
        return;
      }
      await self.clients.openWindow(url);
    })(),
  );
});
