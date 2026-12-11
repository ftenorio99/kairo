import {
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ListChecks,
  Search,
  Settings,
  Sun,
  type LucideIcon,
} from "lucide-react";

// Itens da navegação principal (SPEC-24; "Ajustes" na SPEC-25; "Buscar" na SPEC-72; "Mês" logo abaixo de "Semana"). Fica fora do módulo "use client", para os
// Server Components e os testes poderem importar os valores (lição da #16).

export type NavHref =
  "/" | "/semana" | "/mes" | "/tarefas" | "/eventos" | "/busca" | "/ajustes";

export const NAV_ITEMS: ReadonlyArray<{
  label: string;
  href: NavHref;
  icon: LucideIcon;
}> = [
  { label: "Hoje", href: "/", icon: Sun },
  { label: "Semana", href: "/semana", icon: CalendarDays },
  { label: "Mês", href: "/mes", icon: CalendarRange },
  { label: "Tarefas", href: "/tarefas", icon: ListChecks },
  { label: "Eventos", href: "/eventos", icon: CalendarClock },
  { label: "Buscar", href: "/busca", icon: Search },
  { label: "Ajustes", href: "/ajustes", icon: Settings },
];

// Texto visível do contador de um item (#140): nada com zero, o número exato até 99 e
// "99+" acima, para caber no selo da barra do celular.
export function formatNavCount(count: number): string | null {
  if (count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

// "/" só é ativo na própria raiz; os outros também nas sub-rotas ("/eventos/x").
export function isActive(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
