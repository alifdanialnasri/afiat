/**
 * One-off generator: renders the original afiat-icon.svg into the PNG
 * sizes the PWA manifest references (any + maskable). Run from client/:
 *   node scripts/generate-icons.mjs
 * The PNGs are committed so CI/builds never need sharp again.
 */
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import sharp from "sharp";

const here = path.dirname(fileURLToPath(import.meta.url));
const iconsDir = path.join(here, "..", "public", "icons");

const svg = await readFile(path.join(iconsDir, "afiat-icon.svg"));

// The maskable variant needs extra safe-zone padding: scale the artwork
// down to ~72% inside the same canvas.
const maskableSvg = svg
  .toString()
  .replace(
    "<svg ",
    '<svg width="512" height="512" '
  )
  .replace(
    /(<rect[^]*?\/>)\s*(<path d="M256 96)/,
    '$1\n  <g transform="translate(71.7, 71.7) scale(0.72)">$2'
  )
  .replace(/<\/svg>\s*$/, "  </g>\n</svg>\n");

const maskableBuffer = Buffer.from(maskableSvg);

const targets = [
  { file: "afiat-icon-192.png", size: 192, svg },
  { file: "afiat-icon-512.png", size: 512, svg },
  { file: "afiat-maskable-192.png", size: 192, svg: maskableBuffer },
  { file: "afiat-maskable-512.png", size: 512, svg: maskableBuffer },
];

for (const { file, size, svg: source } of targets) {
  await sharp(source).resize(size, size).png().toFile(path.join(iconsDir, file));
  console.log(`wrote ${file}`);
}
