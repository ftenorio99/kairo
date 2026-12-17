import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

// SPEC-24, CA5: o manifesto estático e os ícones que ele cita (ADR 0009).
const publicDir = path.resolve(import.meta.dirname, "../../public");

type Icon = { src: string; sizes: string; type: string; purpose: string };

const manifest = JSON.parse(
  readFileSync(path.join(publicDir, "manifest.webmanifest"), "utf8"),
) as Record<string, unknown> & { icons: Icon[] };

// Largura e altura ficam no chunk IHDR do PNG: bytes 16 a 19 e 20 a 23.
function pngSize(file: string) {
  const bytes = readFileSync(file);
  expect(bytes.subarray(1, 4).toString("ascii")).toBe("PNG");
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

describe("manifesto do PWA", () => {
  it("tem os campos de instalação da spec", () => {
    expect(manifest).toMatchObject({
      name: "kairo",
      short_name: "kairo",
      description: expect.any(String),
      lang: "pt-BR",
      start_url: "/",
      scope: "/",
      display: "standalone",
      background_color: "#fbdde2",
      theme_color: "#fbdde2",
    });
  });

  it("cita os ícones de 192 e 512 px e o maskable de 512 px", () => {
    expect(
      manifest.icons.map(({ src, sizes, purpose }) => [src, sizes, purpose]),
    ).toEqual([
      ["/icons/kairo-icone-192.png", "192x192", "any"],
      ["/icons/kairo-icone-512.png", "512x512", "any"],
      ["/icons/kairo-icone-maskable-512.png", "512x512", "maskable"],
    ]);
  });

  it("o favicon e o apple-touch-icon do pacote existem", () => {
    const app = path.resolve(import.meta.dirname);
    expect(readFileSync(path.join(app, "favicon.ico")).length).toBeGreaterThan(
      0,
    );
    expect(pngSize(path.join(app, "apple-icon.png"))).toEqual({
      width: 180,
      height: 180,
    });
  });

  it.each(manifest.icons)("o ícone $src existe no tamanho $sizes", (icon) => {
    expect(icon.type).toBe("image/png");
    const [width, height] = icon.sizes.split("x").map(Number);

    expect(pngSize(path.join(publicDir, icon.src))).toEqual({ width, height });
  });
});
