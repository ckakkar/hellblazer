import { readFile } from "node:fs/promises";
import { join } from "node:path";

/** Fonts for the share cards (/api/share/*) and the link preview. */

/** Static TTF cuts kept in the repo (assets/fonts): the image renderer reads
 *  neither the app's woff2 nor variable fonts. Read from disk, not fetched,
 *  so a card never goes out in the renderer's fallback face because a font
 *  server was slow. Chakra Petch carries the words (500, and 700 for the
 *  display words), JetBrains Mono the figures. */
export type CardFonts = { text: ArrayBuffer; display: ArrayBuffer; mono: ArrayBuffer };

const read = (file: string) =>
  readFile(join(process.cwd(), "assets/fonts", file)).then((b) =>
    b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  );

// Read once per warm instance. A failed read isn't kept, so the next card retries.
let fonts: Promise<CardFonts> | null = null;
export function loadFonts(): Promise<CardFonts> {
  fonts ??= Promise.all([
    read("ChakraPetch-Medium.ttf"),
    read("ChakraPetch-Bold.ttf"),
    read("JetBrainsMono-SemiBold.ttf"),
  ]).then(
    ([text, display, mono]) => ({ text, display, mono }),
    (error: unknown) => {
      fonts = null;
      throw error;
    },
  );
  return fonts;
}

/** The families a card names: words in "Chakra" (700 for display words),
 *  figures in "Mono". */
export const CARD_TEXT = "Chakra";
export const CARD_MONO = "Mono";

/** The fonts option for an ImageResponse. */
export function cardFontList(f: CardFonts) {
  return [
    { name: CARD_TEXT, data: f.text, weight: 500 as const, style: "normal" as const },
    { name: CARD_TEXT, data: f.display, weight: 700 as const, style: "normal" as const },
    { name: CARD_MONO, data: f.mono, weight: 600 as const, style: "normal" as const },
  ];
}
