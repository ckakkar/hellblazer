import sharp from "sharp";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { GROUND, iconSvg } from "./fatty-mark.mjs";

// Generates the web's icons from Fatty's mark (scripts/fatty-mark.mjs): the
// PWA icon (also maskable: the F sits inside the central safe circle), the
// Apple touch icon and the favicon.
// Run after changing the mark: node scripts/generate-web-icons.mjs
const __dirname = dirname(fileURLToPath(import.meta.url));
const app = join(__dirname, "..", "src", "app");

async function png(size) {
  return sharp(Buffer.from(iconSvg(size))).flatten({ background: GROUND }).removeAlpha().png().toBuffer();
}

writeFileSync(join(app, "icon.png"), await png(512));
console.log("✓ icon.png 512");
writeFileSync(join(app, "apple-icon.png"), await png(180));
console.log("✓ apple-icon.png 180");

// favicon.ico: PNG images in an ICO container (16, 32, 48). ICO readers
// (Next's among them) want RGBA PNGs inside, so these keep an alpha channel.
const sizes = [16, 32, 48];
const pngs = await Promise.all(
  sizes.map((size) => sharp(Buffer.from(iconSvg(size))).flatten({ background: GROUND }).ensureAlpha().png().toBuffer()),
);
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = 6 + 16 * sizes.length;
const entries = sizes.map((size, i) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size, 0);
  e.writeUInt8(size, 1);
  e.writeUInt8(0, 2);
  e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(pngs[i].length, 8);
  e.writeUInt32LE(offset, 12);
  offset += pngs[i].length;
  return e;
});
writeFileSync(join(app, "favicon.ico"), Buffer.concat([header, ...entries, ...pngs]));
console.log("✓ favicon.ico 16/32/48");
