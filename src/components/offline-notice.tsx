"use client";

import { useSyncExternalStore } from "react";

export const OFFLINE_MESSAGE =
  "Sem conexão com a internet. As mudanças não serão salvas até ela voltar.";

function subscribe(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

const isOnline = () => navigator.onLine;
// No servidor, conta como online, para o aviso não sair no HTML.
const isOnlineOnServer = () => true;

// Aviso do PRD para quando não houver internet (SPEC-24): o app não funciona offline.
export function OfflineNotice() {
  const online = useSyncExternalStore(subscribe, isOnline, isOnlineOnServer);

  // A região fica sempre na página, vazia quando online, para o leitor de tela anunciar
  // o aviso quando ele aparece.
  return (
    <div role="status" className="sticky top-0 z-50">
      {!online && (
        <p className="bg-destructive px-4 py-2 text-center text-sm font-medium text-white">
          {OFFLINE_MESSAGE}
        </p>
      )}
    </div>
  );
}
