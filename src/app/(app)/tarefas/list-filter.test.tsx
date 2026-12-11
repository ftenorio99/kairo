import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { TaskList } from "@/lib/lists/types";

import {
  INBOX_PARAM,
  ListFilter,
  OVERDUE_PARAM,
  listHref,
} from "./list-filter";

const LISTS: TaskList[] = [
  {
    id: "l1",
    name: "Casa",
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: "l2",
    name: "Compras",
    archivedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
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
    expect(listHref(OVERDUE_PARAM)).toBe("/tarefas?lista=atrasadas");
    expect(listHref("l1")).toBe("/tarefas?lista=l1");
  });
});

describe("ListFilter", () => {
  // SPEC-71, CA6: a Caixa de entrada entre Todas e Sem lista.
  it("mostra Todas, Caixa de entrada, Sem lista, Atrasadas e as listas, nessa ordem e com os links certos", () => {
    render(<ListFilter lists={LISTS} />);

    expect(
      links().map((link) => [link.textContent, link.getAttribute("href")]),
    ).toEqual([
      ["Todas", "/tarefas"],
      ["Caixa de entrada", "/tarefas?lista=entrada"],
      ["Sem lista", "/tarefas?lista=sem-lista"],
      ["Atrasadas", "/tarefas?lista=atrasadas"],
      ["Casa", "/tarefas?lista=l1"],
      ["Compras", "/tarefas?lista=l2"],
    ]);
  });

  it.each([
    [undefined, "Todas"],
    [INBOX_PARAM, "Caixa de entrada"],
    [null, "Sem lista"],
    [OVERDUE_PARAM, "Atrasadas"],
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

  // #147: pendentes ao lado de cada lista.
  describe("com a contagem de pendentes", () => {
    const MANY: TaskList[] = [
      ...LISTS,
      {
        id: "l3",
        name: "Trabalho",
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      {
        id: "l4",
        name: "Estudos",
        archivedAt: null,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    ];
    // Casa 1, Compras 0 (ausente), Trabalho 99, Estudos 100.
    const COUNTS = { l1: 1, l3: 99, l4: 100 };

    function filterLink(name: string) {
      const nav = screen.getByRole("navigation", { name: "Filtrar por lista" });
      return within(nav).getByRole("link", { name });
    }

    // O texto que a tela mostra, sem o que é só para o leitor de tela.
    function visibleText(link: HTMLElement) {
      const clone = link.cloneNode(true) as HTMLElement;
      clone.querySelectorAll(".sr-only").forEach((node) => node.remove());
      return clone.textContent;
    }

    // CA3.
    it('mostra o número de 1 a 99, "99+" a partir de 100 e nada com 0', () => {
      render(<ListFilter lists={MANY} counts={COUNTS} />);

      expect(visibleText(filterLink("Casa, 1 pendente"))).toBe("Casa1");
      expect(visibleText(filterLink("Compras"))).toBe("Compras");
      expect(filterLink("Compras").children).toHaveLength(0);
      expect(visibleText(filterLink("Trabalho, 99 pendentes"))).toBe(
        "Trabalho99",
      );
      expect(visibleText(filterLink("Estudos, 100 pendentes"))).toBe(
        "Estudos99+",
      );
    });

    // CA4.
    it("o nome acessível traz o número exato, no singular ou no plural", () => {
      render(<ListFilter lists={MANY} counts={{ l1: 1, l2: 2, l3: 120 }} />);

      expect(filterLink("Casa, 1 pendente")).toBeInTheDocument();
      expect(filterLink("Compras, 2 pendentes")).toBeInTheDocument();
      expect(filterLink("Trabalho, 120 pendentes")).toBeInTheDocument();
      expect(filterLink("Estudos")).toBeInTheDocument();
    });

    it("o número visível e o nome visível ficam fora do nome acessível", () => {
      render(<ListFilter lists={MANY} counts={COUNTS} />);

      const hidden = filterLink("Estudos, 100 pendentes").querySelectorAll(
        '[aria-hidden="true"]',
      );
      expect([...hidden].map((node) => node.textContent)).toEqual([
        "Estudos",
        "99+",
      ]);
    });

    // CA5: contagens com chaves que não são listas não aparecem nas três opções fixas.
    it("Todas, Caixa de entrada, Sem lista e Atrasadas nunca mostram número", () => {
      render(
        <ListFilter
          lists={MANY}
          counts={{ ...COUNTS, entrada: 5, "sem-lista": 3, null: 2 }}
        />,
      );

      for (const name of [
        "Todas",
        "Caixa de entrada",
        "Sem lista",
        "Atrasadas",
      ]) {
        const link = filterLink(name);
        expect(link).toHaveTextContent(new RegExp(`^${name}$`));
        expect(link.children).toHaveLength(0);
      }
    });

    // CA6.
    it("mantém o aria-current da ativa e o href de cada opção", () => {
      render(<ListFilter lists={MANY} counts={COUNTS} activeListId="l4" />);

      expect(
        links().map((link) => [
          link.getAttribute("href"),
          link.getAttribute("aria-current"),
        ]),
      ).toEqual([
        ["/tarefas", null],
        ["/tarefas?lista=entrada", null],
        ["/tarefas?lista=sem-lista", null],
        ["/tarefas?lista=atrasadas", null],
        ["/tarefas?lista=l1", null],
        ["/tarefas?lista=l2", null],
        ["/tarefas?lista=l3", null],
        ["/tarefas?lista=l4", "page"],
      ]);
    });

    // CA8: sem contagens (ou com a leitura falha), as listas aparecem só com o nome.
    it("sem contagens, nenhuma lista mostra número", () => {
      render(<ListFilter lists={MANY} counts={{}} />);

      expect(links().map((link) => link.textContent)).toEqual([
        "Todas",
        "Caixa de entrada",
        "Sem lista",
        "Atrasadas",
        "Casa",
        "Compras",
        "Trabalho",
        "Estudos",
      ]);
      for (const link of links()) expect(link.children).toHaveLength(0);
    });
  });
});

// #182
describe("ListFilter e arquivadas", () => {
  const lists: TaskList[] = [LISTS[0], { ...LISTS[1], archivedAt: new Date() }];

  it("esconde a lista arquivada", () => {
    render(<ListFilter lists={lists} />);

    expect(screen.getByRole("link", { name: "Casa" })).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Compras" }),
    ).not.toBeInTheDocument();
  });

  it("mostra a arquivada quando ela é o filtro ativo", () => {
    render(<ListFilter lists={lists} activeListId="l2" />);

    expect(screen.getByRole("link", { name: "Compras" })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
});
