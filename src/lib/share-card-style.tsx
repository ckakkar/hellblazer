import type { CSSProperties, ReactNode } from "react";

/* The Implant look for images drawn on the server (share cards, the link
   preview), from globals.css: true black, graphite panels with cut corners,
   cyan for the instrument, the accent for what's lit. The renderer takes
   inline styles only, so the pieces are small components. */

export const CARD = {
  ground: "#000000",
  surface: "#0a1013",
  border: "#1b2b31",
  text: "#e3f0ee",
  muted: "#7f989d",
  signal: "#2ee6ff",
  track: "rgba(227,240,238,0.12)",
  rule: "rgba(46,230,255,0.25)",
  /** Acid: the default accent. */
  acid: "#f0e800",
} as const;

/** The blade F (scripts/fatty-mark.mjs), in its own 560-unit box. */
const MARK_PATH =
  "M338,232 L734,232 L614,352 L410,352 L410,452 L642,452 L532,562 L410,562 L410,792 L338,792 L290,744 L290,280 Z";

export function CardMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="232 232 560 560">
      <path d={MARK_PATH} fill={color} />
    </svg>
  );
}

/** A panel with its top-left and bottom-right corners cut, edged in `edge`.
 *  The renderer can't size a clip-path from the box (no calc() in polygon),
 *  so the cuts are two small corner pieces drawn over a bordered box: the
 *  ground fills the cut-off triangle and a line draws its edge. */
export function CardPanel({
  children,
  edge = CARD.border,
  fill = CARD.surface,
  corner = 22,
  style,
}: {
  children: ReactNode;
  edge?: string;
  fill?: string;
  corner?: number;
  style?: CSSProperties;
}) {
  const c = corner;
  const piece = (at: CSSProperties, triangle: string) => (
    <svg width={c} height={c} viewBox={`0 0 ${c} ${c}`} style={{ position: "absolute", ...at }}>
      <polygon points={triangle} fill={CARD.ground} />
      <line x1={c} y1={0} x2={0} y2={c} stroke={edge} strokeWidth={2.5} />
    </svg>
  );
  return (
    <div style={{ display: "flex", position: "relative", backgroundColor: fill, border: `2px solid ${edge}`, ...style }}>
      {children}
      {piece({ top: -2, left: -2 }, `0,0 ${c},0 0,${c}`)}
      {piece({ bottom: -2, right: -2 }, `${c},0 ${c},${c} 0,${c}`)}
    </div>
  );
}

/** A readout label: mono, small, upper case, tracked. */
export function CardLabel({ children, color = CARD.muted, size = 22 }: { children: ReactNode; color?: string; size?: number }) {
  return (
    <div style={{ fontFamily: "Mono", fontSize: size, letterSpacing: size * 0.14, textTransform: "uppercase", color }}>
      {children}
    </div>
  );
}

/** Five slanted segments, filled to `score` (as LevelTrack draws them). */
export function CardSegments({
  score,
  color,
  height = 14,
  gap = 10,
}: {
  score: number | null;
  color: string;
  height?: number;
  gap?: number;
}) {
  const fill = (i: number) => (score == null ? 0 : i === 0 ? 1 : Math.min(1, Math.max(0, score - (i - 1))));
  return (
    <div style={{ display: "flex", gap, paddingLeft: height / 2, paddingRight: height / 2 }}>
      {[0, 1, 2, 3, 4].map((i) => (
        <div
          key={i}
          style={{ display: "flex", flex: 1, height, backgroundColor: CARD.track, transform: "skewX(-24deg)" }}
        >
          <div style={{ display: "flex", width: `${fill(i) * 100}%`, height, backgroundColor: color }} />
        </div>
      ))}
    </div>
  );
}
