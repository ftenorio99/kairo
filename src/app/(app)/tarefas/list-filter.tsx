import Link from "next/link";

import type { TaskList } from "@/lib/lists/types";

// Valor de ?lista= para as tarefas sem lista.
export const NO_LIST_PARAM = "sem-lista";
// Valor de ?lista= da caixa de entrada: tarefas sem lista e sem data (SPEC-71). Os ids das
// listas são UUIDs, então o valor não se confunde com uma lista.
export const INBOX_PARAM = "entrada";

type ListFilterProps = {
  lists: TaskList[];
  // Tarefas abertas por id de lista (#148); lista sem chave não tem abertas.
  openCounts?: Record<string, number>;
  // undefined: "Todas"; INBOX_PARAM: "Caixa de entrada"; null: "Sem lista"; um id: aquela lista.
  activeListId?: string | null;
};

// Chips retangulares (docs/design.md, "Chips e filtros"): neutro nas opções e selecionado
// na ativa, marcada por `aria-current` (SPEC-92, CA13).
const LINK_CLASS =
  "inline-block max-w-full border border-border bg-muted px-2.5 py-1 text-sm font-medium wrap-anywhere text-foreground outline-none hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring aria-[current=page]:border-nav-active aria-[current=page]:bg-nav-active aria-[current=page]:text-nav-active-foreground";

export function listHref(listId?: string | null) {
  if (listId === undefined) return "/tarefas";
  return `/tarefas?lista=${encodeURIComponent(listId ?? NO_LIST_PARAM)}`;
}

// Filtro por lista (F11): links que trocam ?lista=, para o filtro sobreviver ao recarregar.
export function ListFilter({
  lists,
  openCounts = {},
  activeListId,
}: ListFilterProps) {
  const options: {
    key: string;
    label: string;
    listId?: string | null;
    // Só as listas do usuário têm número; Todas, Caixa de entrada e Sem lista são filtros.
    count?: number;
  }[] = [
    { key: "all", label: "Todas", listId: undefined },
    { key: "inbox", label: "Caixa de entrada", listId: INBOX_PARAM },
    { key: "none", label: "Sem lista", listId: null },
    ...lists.map((list) => ({
      key: list.id,
      label: list.name,
      listId: list.id,
      count: openCounts[list.id],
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
              {option.count ? (
                <>
                  {/* O nome acessível vem inteiro do sr-only, como no contador do menu. */}
                  <span aria-hidden="true">
                    {option.label}
                    <span className="ml-1.5 font-mono whitespace-nowrap tabular-nums">
                      {option.count}
                    </span>
                  </span>
                  <span className="sr-only">
                    {`${option.label}, ${option.count} ${option.count === 1 ? "pendente" : "pendentes"}`}
                  </span>
                </>
              ) : (
                option.label
              )}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
