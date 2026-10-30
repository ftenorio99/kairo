import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TaskList } from "@/lib/lists/types";

import { ListFilter, listHref } from "./list-filter";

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
    expect(listHref("l1")).toBe("/tarefas?lista=l1");
  });
});

describe("ListFilter", () => {
  it("mostra Todas, Sem lista e as listas, nessa ordem e com os links certos", () => {
    render(<ListFilter lists={LISTS} />);

    expect(
      links().map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Todas", "/tarefas"],
      ["Sem lista", "/tarefas?lista=sem-lista"],
      ["Casa", "/tarefas?lista=l1"],
      ["Compras", "/tarefas?lista=l2"],
    ]);
  });

  it.each([
    [undefined, "Todas"],
    [null, "Sem lista"],
    ["l2", "Compras"],
  ])("marca a opção ativa com aria-current (%s)", (activeListId, label) => {
    render(<ListFilter lists={LISTS} activeListId={activeListId} />);

    expect(current()).toEqual([label]);
  });
});
