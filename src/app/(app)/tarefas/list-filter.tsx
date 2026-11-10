import Link from "next/link";

import type { TaskList } from "@/lib/lists/types";

// Valor de ?lista= para as tarefas sem lista.
export const NO_LIST_PARAM = "sem-lista";
// Valor de ?lista= da caixa de entrada: tarefas sem lista e sem data (SPEC-71). Os ids das
// listas são UUIDs, então o valor não se confunde com uma lista.
export const INBOX_PARAM = "entrada";

type ListFilterProps = {
  lists: TaskList[];
  // undefined: "Todas"; INBOX_PARAM: "Caixa de entrada"; null: "Sem lista"; um id: aquela lista.
  activeListId?: string | null;
};

const LINK_CLASS =
  "inline-block max-w-full border px-2.5 py-1 text-sm wrap-anywhere outline-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground";

export function listHref(listId?: string | null) {
  if (listId === undefined) return "/tarefas";
  return `/tarefas?lista=${encodeURIComponent(listId ?? NO_LIST_PARAM)}`;
}

// Filtro por lista (F11): links que trocam ?lista=, para o filtro sobreviver ao recarregar.
export function ListFilter({ lists, activeListId }: ListFilterProps) {
  const options: { key: string; label: string; listId?: string | null }[] = [
    { key: "all", label: "Todas", listId: undefined },
    { key: "inbox", label: "Caixa de entrada", listId: INBOX_PARAM },
    { key: "none", label: "Sem lista", listId: null },
    ...lists.map((list) => ({
      key: list.id,
      label: list.name,
      listId: list.id,
    })),
  ];

  return (
    <nav aria-label="Filtrar por lista">
      <ul className="flex flex-wrap gap-2">
        {options.map((option) => (
          <li key={option.key} className="max-w-full">
            <Link
              href={listHref(option.listId)}
              className={LINK_CLASS}
              aria-current={option.listId === activeListId ? "page" : undefined}
            >
              {option.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
