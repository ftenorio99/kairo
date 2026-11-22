import Link from "next/link";

import { dayHref, monthHref, weekHref } from "./routes";

export type AgendaViewKind = "day" | "week" | "month";

const LINK_CLASS =
  "inline-flex h-8 items-center border border-border bg-muted px-2.5 text-sm font-medium text-foreground outline-none transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring aria-[current=page]:border-nav-active aria-[current=page]:bg-nav-active aria-[current=page]:text-nav-active-foreground";

// Seletor de visão da agenda (SPEC-112): separa a troca entre Dia, Semana e Mês da
// navegação temporal e preserva a data em foco na query string.
export function AgendaViewSwitcher({
  active,
  focusDate,
}: {
  active: AgendaViewKind;
  focusDate: string;
}) {
  const options: ReadonlyArray<{
    kind: AgendaViewKind;
    label: string;
    href: string;
  }> = [
    { kind: "day", label: "Dia", href: dayHref(focusDate) },
    { kind: "week", label: "Semana", href: weekHref(focusDate) },
    { kind: "month", label: "Mês", href: monthHref(focusDate) },
  ];

  return (
    <nav aria-label="Visão da agenda" className="flex flex-wrap gap-1">
      {options.map(({ kind, label, href }) => (
        <Link
          key={kind}
          href={href}
          aria-current={active === kind ? "page" : undefined}
          className={LINK_CLASS}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
