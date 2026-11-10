// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// SPEC-91: os tokens do globals.css, as fontes e o uso da mono, conferidos sobre os
// próprios arquivos do app.

const ROOT = process.cwd();
const CSS = readFileSync(join(ROOT, "src/app/globals.css"), "utf8");

function block(selector: string): Record<string, string> {
  const start = CSS.indexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  const body = CSS.slice(start, CSS.indexOf("}", start));
  const found: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) {
    found[name] = value.trim();
  }
  return found;
}

// Tabela de tokens da SPEC-91: [token, claro, escuro].
const TOKENS = [
  ["background", "#ffffff", "#121212"],
  ["foreground", "#121212", "#f2f2ee"],
  ["card", "#ffffff", "#1d1d1c"],
  ["popover", "#ffffff", "#1d1d1c"],
  ["card-foreground", "#121212", "#f2f2ee"],
  ["popover-foreground", "#121212", "#f2f2ee"],
  ["muted", "#f4f4f1", "#2b2b29"],
  ["secondary", "#f4f4f1", "#2b2b29"],
  ["muted-foreground", "#6a6a64", "#b9b9b2"],
  ["secondary-foreground", "#121212", "#f2f2ee"],
  ["accent", "#e6e6e1", "#2b2b29"],
  ["accent-foreground", "#121212", "#f2f2ee"],
  ["primary", "#121212", "#f2f2ee"],
  ["primary-foreground", "#ffffff", "#121212"],
  ["brand", "#c8102e", "#c8102e"],
  ["brand-foreground", "#ffffff", "#ffffff"],
  ["destructive", "#c8102e", "#ff6b7f"],
  ["warning", "#b45309", "#f5a524"],
  ["border", "#c9c9c2", "#3d3d3a"],
  ["input", "#c9c9c2", "#3d3d3a"],
  ["rule", "#121212", "#f2f2ee"],
  ["ring", "#121212", "#f2f2ee"],
  ["nav-active", "#fbe9ec", "#3d0a14"],
  ["nav-active-foreground", "#a50d25", "#ffb3bf"],
] as const;

function sourceFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) return sourceFiles(path);
      return /\.tsx?$/.test(entry.name) ? [path] : [];
    },
  );
}

describe("tokens da identidade (CA2)", () => {
  it.each(TOKENS)(
    "--%s vale %s no claro e %s no escuro",
    (name, light, dark) => {
      expect(block(":root")[name]).toBe(light);
      expect(block(".dark")[name]).toBe(dark);
    },
  );

  it("os raios valem zero", () => {
    expect(block(":root").radius).toBe("0");
    for (const [, value] of CSS.matchAll(/--radius-[\w-]+:\s*([^;]+);/g)) {
      expect(value.trim()).toBe("0");
    }
  });
});

describe("fontes (CA6 e CA7)", () => {
  const files = sourceFiles("src").filter(
    (path) => !path.endsWith("tokens.test.ts"),
  );

  it("nenhum arquivo de src/ importa a Geist", () => {
    const withGeist = files.filter((path) =>
      /\bGeist\b/.test(readFileSync(join(ROOT, path), "utf8")),
    );
    expect(withGeist).toEqual([]);
  });

  it("todo tabular-nums vem com font-mono", () => {
    const missing = files
      .filter((path) => path.endsWith(".tsx"))
      .flatMap((path) =>
        readFileSync(join(ROOT, path), "utf8")
          .split("\n")
          .map((line, index) => ({ line, at: `${path}:${index + 1}` }))
          .filter(
            ({ line }) =>
              line.includes("tabular-nums") && !line.includes("font-mono"),
          )
          .map(({ at }) => at),
      );
    expect(missing).toEqual([]);
  });
});
