import Link from "next/link";

import { formatNavCount } from "@/components/app-nav-items";
import type { TaskList } from "@/lib/lists/types";

// Valor de ?lista= para as tarefas sem lista.
export const NO_LIST_PARAM = "sem-lista";
// Valor de ?lista= da caixa de entrada: tarefas sem lista e sem data (SPEC-71). Os ids das
// listas são UUIDs, então o valor não se confunde com uma lista.
export const INBOX_PARAM = "entrada";
// Valor de ?lista= das atrasadas: abertas com data anterior a hoje (#166).
export const OVERDUE_PARAM = "atrasadas";

type ListFilterProps = {
  lists: TaskList[];
  // undefined: "Todas"; INBOX_PARAM: "Caixa de entrada"; null: "Sem lista"; OVERDUE_PARAM:
  // "Atrasadas"; um id: aquela lista.
  activeListId?: string | null;
  // Pendentes por id de lista (#147); uma lista ausente vale 0 e fica sem número.
  counts?: Record<string, number>;
};

// Chips retangulares (docs/design.md, "Chips e filtros"): neutro nas opções e selecionado
// na ativa, marcada por `aria-current` (SPEC-92, CA13).
const LINK_CLASS =
  "inline-block max-w-full border border-border bg-muted px-2.5 py-1 text-sm font-medium wrap-anywhere text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring aria-[current=page]:border-nav-active aria-[current=page]:bg-nav-active aria-[current=page]:text-nav-active-foreground";

// Número de pendentes ao lado do nome (#147), no estilo do contador do menu (#140): mono,
// pequeno e na cor do próprio chip, sem cor nova.
const COUNT_CLASS = "ml-1.5 font-mono text-xs tabular-nums";

export function listHref(listId?: string | null) {
  if (listId === undefined) return "/tarefas";
  return `/tarefas?lista=${encodeURIComponent(listId ?? NO_LIST_PARAM)}`;
}

function pendingLabel(name: string, count: number) {
  return `${name}, ${count} ${count === 1 ? "pendente" : "pendentes"}`;
}

// Filtro por lista (F11): links que trocam ?lista=, para o filtro sobreviver ao recarregar.
// Só as listas do usuário mostram quantas tarefas pendentes têm (#147); "Todas", "Caixa de
// entrada", "Sem lista" e "Atrasadas" ficam sem número. Uma lista arquivada (#182) só
// aparece enquanto é o filtro ativo (aberta pelo endereço).
export function ListFilter({
  lists,
  activeListId,
  counts = {},
}: ListFilterProps) {
  const options: {
    key: string;
    label: string;
    listId?: string | null;
    count: number;
  }[] = [
    { key: "all", label: "Todas", listId: undefined, count: 0 },
    { key: "inbox", label: "Caixa de entrada", listId: INBOX_PARAM, count: 0 },
    { key: "none", label: "Sem lista", listId: null, count: 0 },
    { key: "overdue", label: "Atrasadas", listId: OVERDUE_PARAM, count: 0 },
    ...lists
      .filter((list) => !list.archivedAt || list.id === activeListId)
      .map((list) => ({
        key: list.id,
        label: list.name,
        listId: list.id,
        count: counts[list.id] ?? 0,
      })),
  ];

  return (
    <nav aria-label="Filtrar por lista">
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => {
          const shown = formatNavCount(option.count);
          return (
            <li key={option.key} className="max-w-full">
              <Link
                href={listHref(option.listId)}
                className={LINK_CLASS}
                aria-current={
                  option.listId === activeListId ? "page" : undefined
                }
              >
                {shown ? (
                  <>
                    {/* O nome acessível vem inteiro do sr-only, com o número exato, como
                        no contador do menu (app-nav.tsx). */}
                    <span aria-hidden="true">{option.label}</span>
                    <span aria-hidden="true" className={COUNT_CLASS}>
                      {shown}
                    </span>
                    <span className="sr-only">
                      {pendingLabel(option.label, option.count)}
                    </span>
                  </>
                ) : (
                  option.label
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
