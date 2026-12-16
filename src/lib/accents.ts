/** Selectable accent hues, named for their colour.
 *  Keys must match the html[data-accent] blocks in globals.css, and `swatch`
 *  must be the same colour as that block's --accent-rgb: the Settings picker
 *  previews with it and the share card paints with it. */
export type AccentKey = "acid" | "volt" | "pink" | "ice" | "ember" | "violet";

export type Accent = {
  key: AccentKey;
  name: string;
  swatch: string;
};

export const ACCENTS: Accent[] = [
  { key: "acid", name: "Acid", swatch: "#f0e800" },
  { key: "volt", name: "Volt", swatch: "#3dff8b" },
  { key: "pink", name: "Pink", swatch: "#ff2e97" },
  { key: "ice", name: "Ice", swatch: "#2ee6ff" },
  { key: "ember", name: "Ember", swatch: "#ff6b1a" },
  { key: "violet", name: "Violet", swatch: "#a46bff" },
];

export const ACCENT_KEYS = ACCENTS.map((a) => a.key);
export const DEFAULT_ACCENT: AccentKey = "acid";

export function isAccentKey(v: string | undefined | null): v is AccentKey {
  return !!v && (ACCENT_KEYS as string[]).includes(v);
}

/** The accent's hex, for places that can't read the CSS (the Apple Watch). */
export function accentSwatch(key: AccentKey): string {
  return (ACCENTS.find((a) => a.key === key) ?? ACCENTS[0]).swatch;
}
