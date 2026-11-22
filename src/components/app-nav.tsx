"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { SignOutButton } from "@/components/sign-out-button";
import { cn } from "@/lib/utils";

import { NAV_ITEMS, isActive } from "./app-nav-items";

// Estilo comum dos itens: no celular, ícone em cima e texto embaixo, com pelo menos
// 44 × 44 px de alvo de toque; no computador (md), uma linha da barra lateral.
const ITEM_CLASS =
  "flex min-h-14 w-full flex-col items-center justify-center gap-0.5 px-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground md:min-h-10 md:flex-row md:justify-start md:gap-3 md:px-3 md:text-sm";

// Destaque da página atual com a cor primária do docs/design.md, por variáveis do tema
// (claro e escuro, SPEC-73).
const ACTIVE_CLASS =
  "bg-nav-active text-nav-active-foreground hover:bg-nav-active hover:text-nav-active-foreground";

// Navegação principal (SPEC-24): um único <nav>, que é a barra inferior fixa abaixo de
// 768 px e a barra lateral de 260 px a partir daí. O fio em --rule separa a navegação da
// área central (docs/design.md, "Navegação"; SPEC-95).
export function AppNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-rule bg-background pb-[env(safe-area-inset-bottom)] md:inset-y-0 md:right-auto md:w-[260px] md:border-t-0 md:border-r md:pb-0"
    >
      <ul className="grid grid-cols-6 gap-1 p-1 md:flex md:h-full md:flex-col md:p-3">
        <li className="mb-1 hidden items-center gap-2 border-b border-border px-3 pb-3 md:flex">
          <span aria-hidden="true" className="size-2 shrink-0 bg-brand" />
          <span className="text-xl font-extrabold tracking-[-0.025em] text-foreground">
            kairo
          </span>
        </li>
        {NAV_ITEMS.map(({ label, href, icon: Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(ITEM_CLASS, active && ACTIVE_CLASS)}
              >
                <Icon aria-hidden className="size-5 shrink-0" />
                {label}
              </Link>
            </li>
          );
        })}
        <li className="hidden md:mt-auto md:block">
          <SignOutButton
            className={cn(ITEM_CLASS, "h-auto border-0 bg-transparent")}
          >
            <LogOut aria-hidden className="size-5 shrink-0" />
            Sair
          </SignOutButton>
        </li>
      </ul>
    </nav>
  );
}
