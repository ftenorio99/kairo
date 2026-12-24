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
  ["muted-foreground", "#64645e", "#b9b9b2"],
  ["secondary-foreground", "#121212", "#f2f2ee"],
  ["accent", "#e6e6e1", "#2b2b29"],
  ["accent-foreground", "#121212", "#f2f2ee"],
  ["primary", "#9f1239", "#f08a9f"],
  ["primary-foreground", "#ffffff", "#121212"],
  ["brand-soft", "#fbdde2", "#481221"],
  ["brand-mid", "#f08a9f", "#f08a9f"],
  ["brand", "#9f1239", "#f08a9f"],
  ["brand-foreground", "#ffffff", "#121212"],
  ["destructive", "#b3261e", "#ff8a7a"],
  ["warning", "#a54c08", "#f5a524"],
  ["border", "#c9c9c2", "#3d3d3a"],
  ["input", "#c9c9c2", "#3d3d3a"],
  ["rule", "#121212", "#f2f2ee"],
  ["ring", "#121212", "#f2f2ee"],
  ["nav-active", "#fbdde2", "#481221"],
  ["nav-active-foreground", "#9f1239", "#f08a9f"],
] as const;

function allFiles(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap(
    (entry) => {
      const path = join(dir, entry.name);
      return entry.isDirectory() ? allFiles(path) : [path];
    },
  );
}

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

  it("o raio é de 4 px e toda a escala deriva dele", () => {
    expect(block(":root").radius).toBe("4px");
    const scale = [...CSS.matchAll(/--radius-[\w-]+:\s*([^;]+);/g)];
    expect(scale.length).toBeGreaterThan(0);
    for (const [, value] of scale) {
      expect(value.trim()).toBe("var(--radius)");
    }
  });
});

// CA6: as cores de marca antigas não sobrevivem em nenhum arquivo do app.
describe("cores de marca antigas (CA6)", () => {
  const OLD = /#c8102e|#2563eb/i;
  const own = (path: string) => !/tokens\.test\.ts$/.test(path);

  it("não aparecem em src/, e2e/ nem public/", () => {
    const files = [
      ...allFiles("src"),
      ...allFiles("e2e"),
      ...allFiles("public"),
    ].filter(
      (path) => own(path) && /\.(tsx?|css|svg|json|webmanifest|js)$/.test(path),
    );
    const found = files.filter((path) =>
      OLD.test(readFileSync(join(ROOT, path), "utf8")),
    );
    expect(found).toEqual([]);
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
