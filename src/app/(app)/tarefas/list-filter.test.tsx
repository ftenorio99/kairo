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

  // #148, CA2: número exato, inclusive a partir de 100.
  it.each([
    [1, "Casa, 1 pendente"],
    [2, "Casa, 2 pendentes"],
    [100, "Casa, 100 pendentes"],
  ])("mostra %i ao lado do nome da lista", (total, name) => {
    render(<ListFilter lists={LISTS} openCounts={{ l1: total }} />);

    const link = screen.getByRole("link", { name });
    const number = within(link).getByText(String(total));
    expect(number).toHaveClass("font-mono", "tabular-nums");
  });

  // #148, CA3.
  it.each([[{}], [{ l1: 0 }]])(
    "não mostra número na lista sem pendentes (%o)",
    (openCounts) => {
      render(<ListFilter lists={LISTS} openCounts={openCounts} />);

      expect(screen.getByRole("link", { name: "Casa" }).textContent).toBe(
        "Casa",
      );
    },
  );

  // #148, CA4.
  it("não mostra número em Todas, Caixa de entrada e Sem lista", () => {
    render(<ListFilter lists={LISTS} openCounts={{ l1: 3, l2: 4 }} />);

    for (const name of ["Todas", "Caixa de entrada", "Sem lista"]) {
      expect(screen.getByRole("link", { name }).textContent).toBe(name);
    }
  });
});
