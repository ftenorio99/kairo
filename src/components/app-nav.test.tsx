import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppNav } from "./app-nav";
import { formatNavCount, isActive } from "./app-nav-items";

vi.mock("next/navigation", () => ({
  usePathname: vi.fn(),
  useRouter: () => ({ replace: vi.fn() }),
}));

const LINKS = [
  ["Hoje", "/"],
  ["Semana", "/semana"],
  ["Mês", "/mes"],
  ["Tarefas", "/tarefas"],
  ["Eventos", "/eventos"],
  // SPEC-72, CA6: entre Eventos e Ajustes.
  ["Buscar", "/busca"],
  ["Ajustes", "/ajustes"],
] as const;

function renderAt(pathname: string, inboxCount?: number) {
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<AppNav inboxCount={inboxCount} />);
  return screen.getByRole("navigation", { name: "Principal" });
}

describe("AppNav", () => {
  beforeEach(() => vi.mocked(usePathname).mockReset());

  it("tem os sete links, na ordem, com os endereços, a marca kairo sem h1 e o botão Sair oculto no celular", () => {
    const nav = renderAt("/");

    expect(within(nav).getByRole("list")).toHaveClass("grid-cols-7");
    expect(within(nav).getAllByAltText("kairo")).toHaveLength(2);
    expect(within(nav).queryByRole("heading", { level: 1 })).toBeNull();
    for (const [name, href] of LINKS) {
      expect(within(nav).getByRole("link", { name })).toHaveAttribute(
        "href",
        href,
      );
    }
    expect(
      within(nav)
        .getAllByRole("link")
        .map((link) => link.textContent),
    ).toEqual(LINKS.map(([name]) => name));
    const signOut = within(nav).getByRole("button", { name: "Sair" });
    expect(signOut).toBeInTheDocument();
    expect(signOut.closest("li")).toHaveClass("hidden", "md:block");
  });

  it.each(LINKS)(
    "marca só o link %s como página atual em %s",
    (name, pathname) => {
      const nav = renderAt(pathname);

      for (const link of within(nav).getAllByRole("link")) {
        if (link.textContent === name) {
          expect(link).toHaveAttribute("aria-current", "page");
        } else {
          expect(link).not.toHaveAttribute("aria-current");
        }
      }
    },
  );
});

// #140: o número da caixa de entrada ao lado de "Tarefas".
describe("contador da caixa de entrada", () => {
  beforeEach(() => vi.mocked(usePathname).mockReset());

  const OTHER_LINKS = LINKS.filter(([name]) => name !== "Tarefas");

  function visibleCounts(link: HTMLElement) {
    return Array.from(link.querySelectorAll(".font-mono"));
  }

  // CA2.
  it.each([
    [3, "3"],
    [1, "1"],
  ])(
    "com %i, mostra o número em font-mono e o nome acessível diz o que conta",
    (count, shown) => {
      const nav = renderAt("/", count);
      const link = within(nav).getByRole("link", {
        name: `Tarefas, ${count} na caixa de entrada`,
      });

      expect(link).toHaveAttribute("href", "/tarefas");
      // Um no selo do celular e outro no fim da linha do computador.
      const numbers = visibleCounts(link);
      expect(numbers).toHaveLength(2);
      for (const number of numbers) {
        expect(number).toHaveTextContent(shown);
        expect(number).toHaveClass("font-mono", "tabular-nums");
        expect(number).toHaveAttribute("aria-hidden", "true");
      }
      expect(numbers[0]).toHaveClass("absolute", "md:hidden");
      expect(numbers[1]).toHaveClass("hidden", "md:inline", "ml-auto");
      expect(within(link).getByText(/na caixa de entrada/)).toHaveClass(
        "sr-only",
      );
      // Os outros seis links não mudam (o nome por string já é exato).
      for (const [name, href] of OTHER_LINKS) {
        expect(within(nav).getByRole("link", { name })).toHaveAttribute(
          "href",
          href,
        );
      }
    },
  );

  // CA3.
  it.each([[0], [undefined]])(
    "com %s, não mostra número nem texto extra",
    (count) => {
      const nav = renderAt("/", count);
      const link = within(nav).getByRole("link", { name: "Tarefas" });

      expect(link).toHaveAttribute("href", "/tarefas");
      expect(link).toHaveTextContent(/^Tarefas$/);
      expect(visibleCounts(link)).toHaveLength(0);
      expect(within(nav).queryByText(/na caixa de entrada/)).toBeNull();
      expect(
        within(nav)
          .getAllByRole("link")
          .map((item) => item.textContent),
      ).toEqual(LINKS.map(([name]) => name));
    },
  );

  // CA4.
  it.each([
    [1, "1"],
    [99, "99"],
    [100, "99+"],
    [120, "99+"],
  ])(
    "com %i, mostra %s e o nome acessível tem o número exato",
    (count, shown) => {
      const nav = renderAt("/", count);
      const link = within(nav).getByRole("link", {
        name: `Tarefas, ${count} na caixa de entrada`,
      });

      for (const number of visibleCounts(link)) {
        expect(number.textContent).toBe(shown);
      }
    },
  );

  // CA5: o item ativo mantém as cores de --nav-active com o número.
  it("o item ativo com número mantém as cores de --nav-active", () => {
    const nav = renderAt("/tarefas", 5);
    const link = within(nav).getByRole("link", {
      name: "Tarefas, 5 na caixa de entrada",
    });

    expect(link).toHaveAttribute("aria-current", "page");
    expect(link).toHaveClass("bg-nav-active", "text-nav-active-foreground");
  });
});

describe("formatNavCount", () => {
  it.each([
    [0, null],
    [-1, null],
    [1, "1"],
    [99, "99"],
    [100, "99+"],
    [1234, "99+"],
  ])("%i vira %s", (count, expected) => {
    expect(formatNavCount(count)).toBe(expected);
  });
});

// O usePathname não traz a query string: "/?dia=…" chega como "/" e
// "/semana?dia=…" como "/semana".
describe("isActive", () => {
  it.each([
    ["/", "/", true],
    ["/semana", "/", false],
    ["/semana", "/semana", true],
    ["/mes", "/", false],
    ["/mes", "/mes", true],
    ["/tarefas", "/tarefas", true],
    ["/tarefasx", "/tarefas", false],
    ["/eventos/x", "/eventos", true],
    ["/login", "/eventos", false],
    ["/ajustes", "/ajustes", true],
  ])("%s com o link %s: %s", (pathname, href, expected) => {
    expect(isActive(pathname, href)).toBe(expected);
  });
});

// SPEC-73, CA7: o item ativo usa as variáveis do tema, e nenhum componente tem cor fixa
// em hexadecimal nas classes.
describe("cores do tema", () => {
  beforeEach(() => vi.mocked(usePathname).mockReset());

  it("o item ativo usa bg-nav-active e text-nav-active-foreground", () => {
    const nav = renderAt("/tarefas");
    const active = within(nav).getByRole("link", { name: "Tarefas" });

    expect(active).toHaveClass("bg-nav-active", "text-nav-active-foreground");
  });

  // SPEC-95: o fio da navegação usa --rule, nas bordas que ela já tinha.
  it("o nav tem o fio em --rule em cima no celular e à direita no computador", () => {
    const nav = renderAt("/");

    expect(nav).toHaveClass(
      "border-rule",
      "border-t",
      "md:border-r",
      "md:border-t-0",
    );
  });

  it("nenhum .tsx de src/ (fora dos testes) tem cor hexadecimal em classe", () => {
    const root = join(process.cwd(), "src");
    const files = (readdirSync(root, { recursive: true }) as string[]).filter(
      (file) => file.endsWith(".tsx") && !file.endsWith(".test.tsx"),
    );
    const offenders = files.filter((file) =>
      /-\[#[0-9a-fA-F]{3,8}\]/.test(readFileSync(join(root, file), "utf8")),
    );

    expect(files.length).toBeGreaterThan(10);
    expect(offenders).toEqual([]);
  });
});
