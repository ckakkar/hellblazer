"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

/**
 * A field of terminal glyphs that flicker a few at a time, after React
 * Bits' LetterGlitch: the landing hero's backdrop, and nowhere else.
 *
 * A 2D canvas, cheap by construction:
 * - it changes a few percent of its cells per tick, about twelve ticks a
 *   second, and redraws only those cells (no full-frame repaint, no rAF);
 * - it runs only while it's on screen (IntersectionObserver) and the tab is
 *   visible, so scrolling past the hero stops it;
 * - with reduced motion it draws one still frame and never ticks;
 * - the device pixel ratio is capped at 2.
 * It's aria-hidden decoration under the headline; the page reads without it.
 */

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+=<>/\\|:;";
const TICK_MS = 85;
/** Share of cells changed each tick. */
const CHURN = 0.035;

type Cell = { ch: string; ink: number };

export function GlyphField({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const style = getComputedStyle(canvas);
    const signal = style.getPropertyValue("--signal-rgb").trim() || "46 230 255";
    const accent = style.getPropertyValue("--accent-rgb").trim() || "240 232 0";
    // Mostly faint signal, a few brighter, and the odd acid glyph.
    const INKS = [
      `rgb(${signal} / 0.05)`,
      `rgb(${signal} / 0.09)`,
      `rgb(${signal} / 0.15)`,
      `rgb(${signal} / 0.26)`,
      `rgb(${accent} / 0.34)`,
    ];
    const pickInk = () => {
      const r = Math.random();
      return r < 0.42 ? 0 : r < 0.72 ? 1 : r < 0.9 ? 2 : r < 0.985 ? 3 : 4;
    };
    const pickGlyph = () => GLYPHS[(Math.random() * GLYPHS.length) | 0];
    const font = style.fontFamily || "monospace";

    const FONT_PX = 14;
    const CELL_W = 12;
    const CELL_H = 20;
    let cols = 0;
    let rows = 0;
    let cells: Cell[] = [];
    let dpr = 1;

    const drawCell = (i: number) => {
      const x = (i % cols) * CELL_W;
      const y = Math.floor(i / cols) * CELL_H;
      ctx.clearRect(x, y, CELL_W, CELL_H);
      ctx.fillStyle = INKS[cells[i].ink];
      ctx.fillText(cells[i].ch, x + CELL_W / 2, y + CELL_H / 2);
    };

    const layout = () => {
      const { width, height } = canvas.getBoundingClientRect();
      if (!width || !height) return;
      dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.font = `500 ${FONT_PX}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      cols = Math.ceil(width / CELL_W);
      rows = Math.ceil(height / CELL_H);
      cells = Array.from({ length: cols * rows }, () => ({ ch: pickGlyph(), ink: pickInk() }));
      ctx.clearRect(0, 0, width, height);
      for (let i = 0; i < cells.length; i++) drawCell(i);
    };

    const tick = () => {
      const n = Math.max(1, Math.round(cells.length * CHURN));
      for (let k = 0; k < n; k++) {
        const i = (Math.random() * cells.length) | 0;
        cells[i] = { ch: pickGlyph(), ink: pickInk() };
        drawCell(i);
      }
    };

    layout();

    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setInterval> | undefined;
    let onScreen = false;
    const sync = () => {
      const run = onScreen && !document.hidden && !still.matches;
      if (run && !timer) timer = setInterval(tick, TICK_MS);
      if (!run && timer) {
        clearInterval(timer);
        timer = undefined;
      }
    };

    // A batch can hold several changes; the newest is the one that's true.
    const seen = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    seen.observe(canvas);
    const sized = new ResizeObserver(() => layout());
    sized.observe(canvas);
    document.addEventListener("visibilitychange", sync);
    still.addEventListener("change", sync);

    return () => {
      if (timer) clearInterval(timer);
      seen.disconnect();
      sized.disconnect();
      document.removeEventListener("visibilitychange", sync);
      still.removeEventListener("change", sync);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={cn("pointer-events-none block size-full font-mono", className)} />;
}
