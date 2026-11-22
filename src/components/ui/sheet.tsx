"use client";

import { Drawer } from "@base-ui/react/drawer";
import { cn } from "cn";
import { X } from "lucide-react";
import { useSyncExternalStore, type ReactNode, type RefObject } from "react";

import { Button } from "@/components/ui/button";

// A partir de 768 px (`md`) o painel fica à direita; abaixo, vira folha presa à base.
const WIDE_QUERY = "(min-width: 768px)";

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(WIDE_QUERY);
  media?.addEventListener("change", onChange);
  return () => media?.removeEventListener("change", onChange);
}

function isWide() {
  return window.matchMedia?.(WIDE_QUERY).matches ?? false;
}

type SheetProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // Vira o nome acessível do `dialog` ("Editar tarefa", "Nova tarefa").
  title: string;
  // Para onde o foco volta ao fechar; sem ele, volta ao elemento focado antes de abrir.
  finalFocus?: RefObject<HTMLElement | null>;
  children: ReactNode;
};

// Painel de detalhes (docs/design.md, "Layout e espaçamento" e "Profundidade"): à direita,
// com 380 a 440 px, no computador, e folha deslizante no celular. Sem sombra e sem cantos:
// fundo `--popover`, contorno em `--rule` e véu `rgba(18, 18, 18, 0.4)`, sem desfoque.
// O `z-50` põe o véu e o painel acima da barra de navegação fixa (`z-40`).
export function Sheet({
  open,
  onOpenChange,
  title,
  finalFocus,
  children,
}: SheetProps) {
  const wide = useSyncExternalStore(subscribe, isWide, () => false);

  return (
    <Drawer.Root
      open={open}
      onOpenChange={onOpenChange}
      swipeDirection={wide ? "right" : "down"}
    >
      <Drawer.Portal>
        <Drawer.Backdrop
          data-slot="sheet-backdrop"
          className="fixed inset-0 z-50 bg-[rgba(18,18,18,0.4)] transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0"
        />
        <Drawer.Viewport className="fixed inset-0 z-50 flex items-end md:items-stretch md:justify-end">
          <Drawer.Popup
            data-slot="sheet"
            finalFocus={finalFocus}
            className={cn(
              "flex max-h-[90dvh] w-full flex-col overflow-y-auto overscroll-contain border-t border-rule bg-popover pb-[env(safe-area-inset-bottom)] text-popover-foreground outline-none",
              "[transform:translateY(var(--drawer-swipe-movement-y))] transition-transform duration-200 data-ending-style:[transform:translateY(100%)] data-starting-style:[transform:translateY(100%)]",
              "md:h-full md:max-h-none md:w-[440px] md:max-w-full md:min-w-[380px] md:border-t-0 md:border-l md:pb-0",
              "md:[transform:translateX(var(--drawer-swipe-movement-x))] md:data-ending-style:[transform:translateX(100%)] md:data-starting-style:[transform:translateX(100%)]",
            )}
          >
            <Drawer.Content className="space-y-4 p-4 md:p-6">
              <div className="flex items-center justify-between gap-2 border-b border-border pb-3">
                <Drawer.Title className="text-lg font-bold tracking-tight">
                  {title}
                </Drawer.Title>
                <Drawer.Close
                  render={
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label="Fechar"
                    />
                  }
                >
                  <X aria-hidden="true" className="size-4" />
                </Drawer.Close>
              </div>
              {children}
            </Drawer.Content>
          </Drawer.Popup>
        </Drawer.Viewport>
      </Drawer.Portal>
    </Drawer.Root>
  );
}
