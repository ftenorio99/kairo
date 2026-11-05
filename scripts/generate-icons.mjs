// Gera os ícones PNG do app a partir de public/icons/icon.svg (SPEC-24, ADR 0009).
// Rode à mão com `pnpm icons` quando o desenho mudar e versione os PNGs: o build
// não depende do sharp.
import path from "node:path";

import sharp from "sharp";

const dir = path.resolve(import.meta.dirname, "../public/icons");
const source = path.join(dir, "icon.svg");

// O desenho já respeita a zona segura do maskable, então os três saem do mesmo SVG.
const outputs = [
  { file: "icon-192.png", size: 192 },
  { file: "icon-512.png", size: 512 },
  { file: "icon-maskable-512.png", size: 512 },
];

for (const { file, size } of outputs) {
  await sharp(source, { density: 300 })
    .resize(size, size)
    .png()
    .toFile(path.join(dir, file));
  console.log(`public/icons/${file} (${size} × ${size})`);
}
