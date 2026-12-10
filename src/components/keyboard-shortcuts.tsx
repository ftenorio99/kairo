"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { hasBlockingOverlay, shortcutFor } from "@/lib/shortcuts/keys";
import { clear, request } from "@/lib/shortcuts/requests";

// Atalhos de teclado das telas logadas (F22, #133 e #135): N nova tarefa, K busca, T Hoje,
// M Mês, S Semana, L Tarefas.
// O Esc fica com o Sheet (Base UI) e com a confirmação da captura rápida. A rota atual vem
// do window.location no próprio handler, para não exigir um Suspense em volta do layout.
export function KeyboardShortcuts() {
  const router = useRouter();

  useEffect(() => {
    function go(href: string) {
      const { pathname, search } = window.location;
      if (pathname + search !== href) router.push(href);
    }

    function handleKeyDown(event: KeyboardEvent) {
      const shortcut = shortcutFor(event, hasBlockingOverlay(document));
      if (!shortcut) return;
      event.preventDefault();

      const { pathname } = window.location;
      switch (shortcut) {
        case "new-task":
          // Em /tarefas fica na mesma lista, para o painel vir com ela pré-selecionada.
          request("new-task");
          if (pathname !== "/tarefas") router.push("/tarefas");
          break;
        case "search":
          // Já na busca, só põe o foco no campo, sem recarregar.
          request("search-focus");
          if (pathname !== "/busca") router.push("/busca");
          break;
        case "today":
          clear();
          go("/");
          break;
        case "month":
          clear();
          go("/mes");
          break;
        case "week":
          clear();
          go("/semana");
          break;
        case "tasks":
          clear();
          go("/tarefas");
          break;
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  return null;
}
