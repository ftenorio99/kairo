"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Sheet } from "@/components/ui/sheet";
import {
  hasBlockingOverlay,
  SHORTCUT_HELP,
  shortcutFor,
} from "@/lib/shortcuts/keys";
import { clear, request } from "@/lib/shortcuts/requests";

// Atalhos de teclado das telas logadas (F22, #133, #135 e #137): N nova tarefa, K busca,
// T Hoje, M Mês, S Semana, L Tarefas e ? a lista de atalhos.
// O Esc fica com o Sheet (Base UI) e com a confirmação da captura rápida. A rota atual vem
// do window.location no próprio handler, para não exigir um Suspense em volta do layout.
// A lista de atalhos usa o Sheet: ele fecha com Esc, devolve o foco e, por ser um
// `role="dialog"`, bloqueia os outros atalhos enquanto está aberto.
export function KeyboardShortcuts() {
  const router = useRouter();
  const [helpOpen, setHelpOpen] = useState(false);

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
        case "help":
          setHelpOpen(true);
          break;
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [router]);

  // Teclas em molduras com fundo `--muted`, contorno de 1 px em `--border` e `font-mono`
  // (docs/design.md, "Atalhos de teclado").
  return (
    <Sheet
      open={helpOpen}
      onOpenChange={setHelpOpen}
      title="Atalhos de teclado"
    >
      <ul className="space-y-2">
        {SHORTCUT_HELP.map(({ key, label }) => (
          <li key={key} className="flex items-center gap-3 text-sm">
            <kbd className="inline-flex min-w-10 justify-center rounded-none border border-border bg-muted px-1.5 py-0.5 font-mono text-xs">
              {key}
            </kbd>
            <span>{label}</span>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
