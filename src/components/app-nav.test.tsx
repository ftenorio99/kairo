import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { render, screen, within } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AppNav } from "./app-nav";
import { isActive } from "./app-nav-items";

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

function renderAt(pathname: string) {
  vi.mocked(usePathname).mockReturnValue(pathname);
  render(<AppNav />);
  return screen.getByRole("navigation", { name: "Principal" });
}

describe("AppNav", () => {
  beforeEach(() => vi.mocked(usePathname).mockReset());

  it("tem os sete links, na ordem, com os endereços, a marca kairo sem h1 e o botão Sair oculto no celular", () => {
    const nav = renderAt("/");

    expect(within(nav).getByRole("list")).toHaveClass("grid-cols-7");
    expect(within(nav).getByText("kairo")).toBeInTheDocument();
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
