"use client";

import { useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { arrivedByNavigation } from "@/components/nav/route-signal";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";

/**
 * A page title that decodes as the page arrives: scrambled, then settling
 * letter by letter, left to right, in step with the scan drawing the page
 * in. Only when the page was navigated to: the page the app opened on shows
 * the plain title, however late its content streams in, so the first paint
 * is already right. Driven on the DOM by a short run of timer ticks (no state,
 * no animation frames), into a layer of its own over the title, which keeps
 * the title's space and stays what screen readers read. Reduced motion, or a
 * title too long to read as one word, just shows it.
 */
export function HudTitle({ text }: { text: string }) {
  const pathname = usePathname();
  const wrap = useRef<HTMLSpanElement>(null);
  const noise = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const w = wrap.current;
    const n = noise.current;
    if (!w || !n || !arrivedByNavigation(pathname) || text.length > 24) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const scramble = (settled: number) => {
      let out = "";
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        out += i < settled || ch === " " ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
      }
      return out;
    };
    // Before paint: the first frame is already noise, never the title.
    n.textContent = scramble(0);
    w.dataset.decoding = "";
    // Settles over the scan's sweep (route-signal's SCAN_DELAY_MS + SCAN_MS).
    const start = performance.now() + 140;
    const span = 380;
    const tick = window.setInterval(() => {
      const t = (performance.now() - start) / span;
      if (t >= 1) {
        window.clearInterval(tick);
        n.textContent = "";
        delete w.dataset.decoding;
        return;
      }
      n.textContent = scramble(Math.max(0, Math.floor(t * text.length)));
    }, 45);
    return () => {
      window.clearInterval(tick);
      n.textContent = "";
      delete w.dataset.decoding;
    };
    // A title lives in one page (PageTransition keys pages by pathname), so
    // this runs once, as the page arrives.
  }, [text, pathname]);

  return (
    <span ref={wrap} className="hb-decode relative inline-grid">
      <span className="hb-decode-text [grid-area:1/1]">{text}</span>
      <span ref={noise} aria-hidden className="hb-decode-noise [grid-area:1/1]" />
    </span>
  );
}
