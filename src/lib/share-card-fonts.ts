import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Fonts for the share cards (/api/share/*). */

/** Two static TTF cuts of Archivo kept in the repo (assets/fonts): the image
 *  renderer reads neither the app's woff2 nor variable fonts. Read from disk,
 *  not fetched, so a card never goes out in the renderer's fallback face
 *  because a font server was slow. */
export type CardFonts = { text: ArrayBuffer; display: ArrayBuffer };

const read = (file: string) =>
  readFile(join(process.cwd(), "assets/fonts", file)).then((b) =>
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );

// Read once per warm instance. A failed read isn't kept, so the next card retries.
let fonts: Promise<CardFonts> | null = null;
export function loadFonts(): Promise<CardFonts> {
  fonts ??= Promise.all([read("Archivo-Medium.ttf"), read("Archivo-ExpandedBold.ttf")]).then(
    ([text, display]) => ({ text, display }),
    (error: unknown) => {
      fonts = null;
      throw error;
    },
  );
  return fonts;
}
