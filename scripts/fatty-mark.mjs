// Fatty's mark (3.0 on): an F cut from the app's own geometry, its corners
// chamfered like the panels and its arms ending in a 45-degree blade. One
// definition for every generated asset: the app icon (iPhone, watch, web),
// the launch mark and the PWA launch screens. The in-app mark is the same
// path (src/components/ui/fatty-mark.tsx); change both together.

/** Acid, the default accent (src/lib/accents.ts). */
export const ACID = "#f0e800";
/** True black, the app's ground. */
export const GROUND = "#000000";

/** The F on a 1024 square, centred on (512, 512). */
export const MARK_PATH =
  "M338,232 L734,232 L614,352 L410,352 L410,452 L642,452 L532,562 L410,562 L410,792 L338,792 L290,744 L290,280 Z";

/** The square that holds just the F, for drawing the mark on its own. */
export const MARK_BOX = "232 232 560 560";

/** The full icon: the F on black, full bleed (iOS and launchers mask it). */
export function iconSvg(size) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${GROUND}"/><path d="${MARK_PATH}" fill="${ACID}"/></svg>`;
}

/** The F alone on transparent, filling a square of `size` pixels. */
export function markSvg(size, color = ACID) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${MARK_BOX}"><path d="${MARK_PATH}" fill="${color}"/></svg>`;
}
