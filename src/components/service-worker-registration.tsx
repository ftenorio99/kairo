"use client";

import { useEffect } from "react";

// Registra o service worker do PWA (SPEC-24, ADR 0009). Sem saída visual: num
// navegador sem suporte, ou se o registro falhar, a página funciona igual.
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;

    navigator.serviceWorker
      .register("/sw.js", { scope: "/", updateViaCache: "none" })
      .catch((error: unknown) => {
        // Código do navegador: fica no console, fora do logError do servidor (ADR 0008).
        console.warn("Não foi possível registrar o service worker.", error);
      });
  }, []);

  return null;
}
