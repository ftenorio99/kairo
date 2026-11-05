import {
  CalendarClock,
  CalendarDays,
  ListChecks,
  Sun,
  type LucideIcon,
} from "lucide-react";

// Itens da navegação principal (SPEC-24). Fica fora do módulo "use client", para os
// Server Components e os testes poderem importar os valores (lição da #16).

export type NavHref = "/" | "/semana" | "/tarefas" | "/eventos";

export const NAV_ITEMS: ReadonlyArray<{
  label: string;
  href: NavHref;
  icon: LucideIcon;
}> = [
  { label: "Hoje", href: "/", icon: Sun },
  { label: "Semana", href: "/semana", icon: CalendarDays },
  { label: "Tarefas", href: "/tarefas", icon: ListChecks },
  { label: "Eventos", href: "/eventos", icon: CalendarClock },
];

// "/" só é ativo na própria raiz; os outros também nas sub-rotas ("/eventos/x").
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
