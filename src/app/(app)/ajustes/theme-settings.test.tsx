import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { THEME_KEY } from "@/lib/theme/theme";

import { ThemeSettings } from "./theme-settings";

function mockSystem(dark: boolean) {
  window.matchMedia = (() => ({
    matches: dark,
    addEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
}

function option(name: string) {
  return screen.getByRole("radio", { name });
}

beforeEach(() => mockSystem(false));

afterEach(() => {
  window.localStorage.clear();
  document.documentElement.className = "";
  document.documentElement.style.colorScheme = "";
});

// SPEC-73, CA3.
describe("ThemeSettings", () => {
  it("mostra Sistema, Claro e Escuro, com Sistema marcado sem nada guardado", () => {
    render(<ThemeSettings />);

    expect(screen.getByRole("group", { name: "Tema" })).toBeInTheDocument();
    expect(
      screen
        .getAllByRole("radio")
        .map((radio) => radio.closest("label")!.textContent),
    ).toEqual(["Sistema", "Claro", "Escuro"]);
    expect(option("Sistema")).toBeChecked();
  });

  it("marca o valor guardado", async () => {
    window.localStorage.setItem(THEME_KEY, "dark");
    render(<ThemeSettings />);

    await waitFor(() => expect(option("Escuro")).toBeChecked());
  });

  it("escolher grava o valor e troca a classe dark na hora", () => {
    render(<ThemeSettings />);

    fireEvent.click(option("Escuro"));
    expect(window.localStorage.getItem(THEME_KEY)).toBe("dark");
    expect(document.documentElement).toHaveClass("dark");

    fireEvent.click(option("Claro"));
    expect(window.localStorage.getItem(THEME_KEY)).toBe("light");
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("voltar para Sistema segue o aparelho", () => {
    mockSystem(true);
    render(<ThemeSettings />);

    fireEvent.click(option("Claro"));
    expect(document.documentElement).not.toHaveClass("dark");
    fireEvent.click(option("Sistema"));
    expect(window.localStorage.getItem(THEME_KEY)).toBe("system");
    expect(document.documentElement).toHaveClass("dark");
  });
});
