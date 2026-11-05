// Service worker do kairo (SPEC-24, ADR 0009).
//
// Não tem handler de `fetch` e não guarda nada em cache: o uso offline está fora do
// escopo do PRD, e toda requisição vai à rede. A #25 acrescenta aqui os handlers de
// `push` e `notificationclick`.

self.addEventListener("install", () => {
  // Uma versão nova assume sem esperar as abas antigas fecharem.
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});
