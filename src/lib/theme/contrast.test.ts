// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

// SPEC-73, CA2: o contraste é calculado sobre o próprio globals.css, para a paleta testada
// ser a que o app usa.

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

// As variáveis hexadecimais de um bloco (":root" ou ".dark").
function tokens(selector: string): Record<string, string> {
  const start = CSS.indexOf(`\n${selector} {`);
  expect(start).toBeGreaterThan(-1);
  const body = CSS.slice(start, CSS.indexOf("}", start));
  const found: Record<string, string> = {};
  for (const [, name, value] of body.matchAll(
    /--([\w-]+):\s*(#[0-9a-f]{6})/gi,
  )) {
    found[name] = value;
  }
  return found;
}

// Luminância relativa e razão de contraste da WCAG 2.x.
function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

// Pares de texto sobre fundo da SPEC-91 (CA3).
const DARK_PAIRS = [
  ["foreground", "background"],
  ["muted-foreground", "background"],
  ["muted-foreground", "card"],
  ["card-foreground", "card"],
  ["primary-foreground", "primary"],
  ["destructive", "background"],
  ["brand-foreground", "brand"],
  ["warning", "background"],
  ["nav-active-foreground", "nav-active"],
  ["brand", "background"],
  ["brand", "card"],
  ["foreground", "brand-soft"],
  ["destructive", "card"],
  ["sidebar-primary-foreground", "sidebar-primary"],
] as const;

const LIGHT_PAIRS = [
  ["foreground", "background"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["primary-foreground", "primary"],
  ["destructive", "background"],
  ["brand-foreground", "brand"],
  ["warning", "background"],
  ["nav-active-foreground", "nav-active"],
  ["brand", "background"],
  ["brand", "card"],
  ["foreground", "brand-soft"],
  ["destructive", "card"],
  ["sidebar-primary-foreground", "sidebar-primary"],
] as const;

describe("contraste da paleta", () => {
  it("contrast segue a fórmula da WCAG", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });

  it.each(DARK_PAIRS)(
    "no escuro, %s sobre %s tem pelo menos 4,5:1",
    (text, background) => {
      const dark = tokens(".dark");
      expect(dark[text]).toBeDefined();
      expect(dark[background]).toBeDefined();
      expect(contrast(dark[text], dark[background])).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );

  it.each(LIGHT_PAIRS)(
    "no claro, %s sobre %s tem pelo menos 4,5:1",
    (text, background) => {
      const light = tokens(":root");
      expect(light[text]).toBeDefined();
      expect(light[background]).toBeDefined();
      expect(contrast(light[text], light[background])).toBeGreaterThanOrEqual(
        4.5,
      );
    },
  );
});
