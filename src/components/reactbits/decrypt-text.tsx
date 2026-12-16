"use client";

import { useEffect, useState, type CSSProperties } from "react";

/* DecryptText, after React Bits' DecryptedText (reactbits.dev): a word that
   arrives scrambled and settles letter by letter, left to right. Written
   small for this app: one short run of timer ticks when it mounts, then it
   stops (no animation frames, nothing looping). Reduced motion shows the
   word at once. The settled word holds the space, so nothing around it
   moves while it decrypts; screen readers get the word, never the noise. */

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";

/** The noise before anything settles: fixed by position, so the first paint
 *  is the same wherever it renders. */
function noise(text: string, settled: number, pick: (i: number) => number): string {
  let out = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    out += i < settled || ch === " " ? ch : GLYPHS[pick(i) % GLYPHS.length];
  }
  return out;
}

export function DecryptText({
  text,
  delay = 120,
  duration = 640,
  className,
  style,
}: {
  text: string;
  /** Before the first letter settles (ms). */
  delay?: number;
  /** From the first letter settling to the last (ms). */
  duration?: number;
  className?: string;
  style?: CSSProperties;
}) {
  const [shown, setShown] = useState(() => noise(text, 0, (i) => i * 7 + 3));

  useEffect(() => {
    // Reduced motion: CSS shows the settled word and hides the noise.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const start = performance.now() + delay;
    const tick = window.setInterval(() => {
      const t = (performance.now() - start) / duration;
      if (t >= 1) {
        window.clearInterval(tick);
        setShown(text);
        return;
      }
      const settled = Math.max(0, Math.floor(t * text.length));
      setShown(noise(text, settled, () => Math.floor(Math.random() * GLYPHS.length)));
    }, 45);
    return () => window.clearInterval(tick);
  }, [text, delay, duration]);

  return (
    <span className={`relative inline-grid ${className ?? ""}`} style={style}>
      <span className="sr-only">{text}</span>
      <span aria-hidden className="invisible [grid-area:1/1] motion-reduce:visible">
        {text}
      </span>
      <span aria-hidden className="whitespace-nowrap [grid-area:1/1] motion-reduce:invisible">
        {shown}
      </span>
    </span>
  );
}
