import { afterEach, describe, expect, it } from "vitest";

import { THEME_SCRIPT } from "./theme-script";
import { applyTheme, parseThemeChoice, resolveTheme } from "./theme";

// SPEC-73, CA1.
describe("resolveTheme", () => {
  it.each([
    ["system", false, "light"],
    ["system", true, "dark"],
    [null, false, "light"],
    [null, true, "dark"],
    ["light", true, "light"],
    ["dark", false, "dark"],
    ["roxo", true, "dark"],
    ["roxo", false, "light"],
  ] as const)("%j com o sistema escuro=%s dá %s", (stored, dark, expected) => {
    expect(resolveTheme(stored, dark)).toBe(expected);
  });

  it("um valor inválido vale como Sistema", () => {
    expect(parseThemeChoice(undefined)).toBe("system");
    expect(parseThemeChoice(42)).toBe("system");
    expect(parseThemeChoice("dark")).toBe("dark");
  });
});

describe("applyTheme", () => {
  afterEach(() => {
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
  });

  it("põe e tira a classe dark e o color-scheme do <html>", () => {
    applyTheme("dark");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");

    applyTheme("light");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement.style.colorScheme).toBe("light");
  });
});

// O script do <head> repete a regra do resolveTheme sem import: roda os mesmos casos nele.
describe("THEME_SCRIPT", () => {
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.className = "";
    document.documentElement.style.colorScheme = "";
  });

  function run(stored: string | null, systemDark: boolean) {
    if (stored === null) window.localStorage.removeItem("kairo-theme");
    else window.localStorage.setItem("kairo-theme", stored);
    window.matchMedia = (() => ({
      matches: systemDark,
      addEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
    new Function(THEME_SCRIPT)();
    return document.documentElement.classList.contains("dark")
      ? "dark"
      : "light";
  }

  it.each([
    ["system", false],
    ["system", true],
    [null, false],
    [null, true],
    ["light", true],
    ["dark", false],
    ["roxo", true],
  ] as const)(
    "com %j e o sistema escuro=%s, bate com o resolveTheme",
    (stored, dark) => {
      expect(run(stored, dark)).toBe(resolveTheme(stored, dark));
    },
  );
});
