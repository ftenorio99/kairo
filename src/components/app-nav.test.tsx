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

  it("tem os seis links, na ordem, com os endereços, e o botão Sair", () => {
    const nav = renderAt("/");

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
    expect(
      within(nav).getByRole("button", { name: "Sair" }),
    ).toBeInTheDocument();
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
    ["/tarefas", "/tarefas", true],
    ["/tarefasx", "/tarefas", false],
    ["/eventos/x", "/eventos", true],
    ["/login", "/eventos", false],
    ["/ajustes", "/ajustes", true],
  ])("%s com o link %s: %s", (pathname, href, expected) => {
    expect(isActive(pathname, href)).toBe(expected);
  });
});
