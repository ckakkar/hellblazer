import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** Tailwind-aware className joiner. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Focus handler that highlights the whole value, so typing overwrites it
 * instead of appending. For mid-workout numeric fields: tapping "60" and
 * typing "65" should give 65, not 6065 or a backspace hunt.
 *
 * Deferred a frame on purpose. Touch browsers place the caret from the tap
 * point *after* the focus event, which undoes a synchronous select(). Uses
 * select() rather than setSelectionRange, which throws on type="number".
 */
export function selectAllOnFocus(
  e: React.FocusEvent<HTMLInputElement>,
): void {
  const el = e.currentTarget;
  requestAnimationFrame(() => {
    // Bail if focus moved on (or the field unmounted) in the meantime.
    if (document.activeElement !== el) return;
    el.select();
  });
}

/**
 * Widths in ems of the display face (Chakra Petch, with the mono figures in
 * front of it), measured in the browser at 100px. A letter counts as the
 * wider of its two cases, since a readout is often set in upper case by CSS
 * while the text itself is not.
 */
const GLYPH_EM: Record<string, number> = {
  A: 0.63, B: 0.66, C: 0.64, D: 0.67, E: 0.59, F: 0.56, G: 0.66, H: 0.68, I: 0.26,
  J: 0.57, K: 0.63, L: 0.55, M: 0.85, N: 0.68, O: 0.69, P: 0.63, Q: 0.69, R: 0.66,
  S: 0.62, T: 0.57, U: 0.69, V: 0.64, W: 0.87, X: 0.63, Y: 0.61, Z: 0.57,
  " ": 0.26, ".": 0.22, ",": 0.22, ":": 0.22, ";": 0.22, "/": 0.5, "-": 0.42,
  "(": 0.33, ")": 0.33, "&": 0.65, "+": 0.55, "×": 0.59, "%": 0.85, "'": 0.22, "’": 0.22,
};

function glyphEm(ch: string): number {
  const known = GLYPH_EM[ch.toUpperCase()];
  if (known !== undefined) return known;
  // Every figure is the mono's fixed width.
  if (/[0-9]/.test(ch)) return 0.59;
  // Anything unforeseen: as wide as the widest capitals.
  return 0.7;
}

/** Text's width in ems in the display face, about. */
export function displayEm(text: string): number {
  let em = 0;
  for (const ch of text) em += glyphEm(ch);
  return em;
}

/**
 * Style for text in the display face that shrinks to fit its column instead
 * of spilling out of it (the `.hb-fit` utility): a stat strip's five-figure
 * volume, a level's name, on a 320pt phone. Full size (`max`) whenever it
 * fits. Given several pieces (the words of a name that wraps), it fits the
 * widest. The column must be an inline-size container (`@container`);
 * `reserve` is room kept beside the text, for a unit.
 */
export function fitFigure(
  text: string | string[],
  max: string,
  reserve = "0px",
): React.CSSProperties {
  const em = Math.max(...[text].flat().map(displayEm));
  return {
    // A little over, so rounding never tips it past the edge.
    "--fit-em": Math.max(em * 1.02, 1).toFixed(3),
    "--fit-max": max,
    "--fit-reserve": reserve,
  } as React.CSSProperties;
}
