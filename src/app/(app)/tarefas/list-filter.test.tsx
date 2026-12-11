import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TaskList } from "@/lib/lists/types";

import { INBOX_PARAM, ListFilter, listHref } from "./list-filter";

const LISTS: TaskList[] = [
  { id: "l1", name: "Casa", createdAt: new Date(), updatedAt: new Date() },
  { id: "l2", name: "Compras", createdAt: new Date(), updatedAt: new Date() },
];

function links() {
  const nav = screen.getByRole("navigation", { name: "Filtrar por lista" });
  return within(nav).getAllByRole("link");
}

function current() {
  return links()
    .filter((link) => link.getAttribute("aria-current") === "page")
    .map((link) => link.textContent);
}

describe("listHref", () => {
  it("monta o ?lista= de cada opção", () => {
    expect(listHref()).toBe("/tarefas");
    expect(listHref(null)).toBe("/tarefas?lista=sem-lista");
    expect(listHref(INBOX_PARAM)).toBe("/tarefas?lista=entrada");
    expect(listHref("l1")).toBe("/tarefas?lista=l1");
  });
});

describe("ListFilter", () => {
  // SPEC-71, CA6: a Caixa de entrada entre Todas e Sem lista.
  it("mostra Todas, Caixa de entrada, Sem lista e as listas, nessa ordem e com os links certos", () => {
    render(<ListFilter lists={LISTS} />);

    expect(
      links().map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Todas", "/tarefas"],
      ["Caixa de entrada", "/tarefas?lista=entrada"],
      ["Sem lista", "/tarefas?lista=sem-lista"],
      ["Casa", "/tarefas?lista=l1"],
      ["Compras", "/tarefas?lista=l2"],
    ]);
  });

  it.each([
    [undefined, "Todas"],
    [INBOX_PARAM, "Caixa de entrada"],
    [null, "Sem lista"],
    ["l2", "Compras"],
  ])("marca a opção ativa com aria-current (%s)", (activeListId, label) => {
    render(<ListFilter lists={LISTS} activeListId={activeListId} />);

    expect(current()).toEqual([label]);
  });

  // SPEC-92, CA13: chips retangulares, neutros e com o estado selecionado na ativa.
  it("usa o chip neutro nas opções e o selecionado na ativa", () => {
    render(<ListFilter lists={LISTS} activeListId="l1" />);

    const [all] = links();
    expect(all).toHaveClass("bg-muted", "border-border");
    expect(all.className).toContain(
      "aria-[current=page]:bg-nav-active aria-[current=page]:text-nav-active-foreground",
    );
    expect(all.className).not.toMatch(/rounded/);
  });

  // #146: pendentes ao lado do nome de cada lista.
  it("mostra o número de pendentes só na lista que tem alguma", () => {
    render(<ListFilter lists={LISTS} pendingByList={{ l1: 3 }} />);

    const [, , , home, shopping] = links();
    expect(home).toHaveAccessibleName("Casa, 3 pendentes");
    expect(within(home).getByText("3")).toHaveClass("font-mono tabular-nums");
    expect(shopping).toHaveAccessibleName("Compras");
    expect(shopping).toHaveTextContent(/^Compras$/);
  });

  it("usa o singular com uma pendente", () => {
    render(<ListFilter lists={LISTS} pendingByList={{ l2: 1 }} />);

    expect(
      screen.getByRole("link", { name: "Compras, 1 pendente" }),
    ).toHaveAttribute("href", "/tarefas?lista=l2");
  });

  it("não mostra número com zero nem em Todas, Caixa de entrada e Sem lista", () => {
    render(<ListFilter lists={LISTS} pendingByList={{ l1: 0 }} />);

    expect(links().map((link) => link.textContent)).toEqual([
      "Todas",
      "Caixa de entrada",
      "Sem lista",
      "Casa",
      "Compras",
    ]);
  });

  it("atualiza o número quando a contagem muda", () => {
    const { rerender } = render(
      <ListFilter lists={LISTS} pendingByList={{ l1: 2 }} />,
    );

    rerender(<ListFilter lists={LISTS} pendingByList={{ l2: 1 }} />);

    const [, , , home, shopping] = links();
    expect(home).toHaveAccessibleName("Casa");
    expect(shopping).toHaveAccessibleName("Compras, 1 pendente");
  });
});
