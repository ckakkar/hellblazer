"use client";

import { useSyncExternalStore, type MouseEvent } from "react";

/**
 * What the HUD knows about moving between pages, outside React's tree so the
 * nav chrome, the links and the page can all read it without re-rendering
 * the layout:
 *
 * - which links are waiting on the server (`useLinkStatus` reports in from
 *   inside each link), so the uplink bar shows the moment a tap is stuck
 *   rather than after the page arrives;
 * - the scan: the line that sweeps the new page in. It's driven straight on
 *   the DOM (Web Animations), never through state, so it starts inside the
 *   same commit as the page it reveals.
 */

type Listener = () => void;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: Listener) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

// ── Links waiting on the server ──────────────────────────────────────────
const waiting = new Map<number, string | null>();
let snapshot: string | null | undefined = undefined;
let nextId = 1;

export function newProbeId(): number {
  return nextId++;
}

/** A link reports it's waiting (with where it goes, when it knows). */
export function setLinkWaiting(id: number, href: string | null | false) {
  if (href === false) {
    if (!waiting.delete(id)) return;
  } else {
    waiting.set(id, href);
  }
  // The last link tapped wins: Next only keeps that one pending anyway.
  const last = [...waiting.values()].at(-1);
  snapshot = waiting.size ? (last ?? null) : undefined;
  emit();
}

/**
 * For a link that unmounts the moment it's tapped (the phone menu's, which
 * closes as you go): marked by hand, and cleared when the page changes
 * (`Uplink`), or after 10s whatever happens.
 */
const BY_HAND = -1;
let byHandTimer = 0;
/** From the link's own click handler: only a plain click that nothing
 *  cancelled navigates in this tab (a ⌘-click opens another one). */
export function markWaitingFrom(e: MouseEvent, href: string) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  markWaiting(href);
}
export function markWaiting(href: string) {
  if (typeof window === "undefined" || href === window.location.pathname) return;
  setLinkWaiting(BY_HAND, href);
  window.clearTimeout(byHandTimer);
  byHandTimer = window.setTimeout(() => setLinkWaiting(BY_HAND, false), 10_000);
}
export function clearMarkedWaiting() {
  window.clearTimeout(byHandTimer);
  setLinkWaiting(BY_HAND, false);
}

/** undefined: nothing waiting; null: waiting, destination unknown; else its href. */
export function useWaitingHref(): string | null | undefined {
  return useSyncExternalStore(
    subscribe,
    () => snapshot,
    () => undefined,
  );
}

// ── The scan ─────────────────────────────────────────────────────────────
let scanEl: HTMLElement | null = null;
let pageEl: HTMLElement | null = null;
let scanAnims: Animation[] = [];
/** Where the last page started, for the sweep that replaces its loader. */
let lastTop = 0;

export function registerScan(el: HTMLElement | null) {
  scanEl = el;
}

/** The current page's wrapper: what the sweep over a loader clips. */
export function registerPage(el: HTMLElement | null) {
  if (el || pageEl?.isConnected === false) pageEl = el;
}

// ── Arrived by navigation ────────────────────────────────────────────────
/** The page the app opened on (this module loads with it). */
const firstPath = typeof window !== "undefined" ? window.location.pathname : null;
let leftFirstPage = false;

/** The page shown now; once it isn't the first one, the app has navigated. */
export function noteRoute(pathname: string) {
  if (firstPath !== null && pathname !== firstPath) leftFirstPage = true;
}

/** True for a page reached by moving through the app, never the page it
 *  opened on, however late that page's content streams in. */
export function arrivedByNavigation(pathname: string): boolean {
  return leftFirstPage || (firstPath !== null && pathname !== firstPath);
}

const reduced = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shared with globals.css's `--scan-*`: the sweep's length and curve. */
export const SCAN_MS = 460;
export const SCAN_DELAY_MS = 100;
const SCAN_EASE = "cubic-bezier(0.22, 0.61, 0.24, 1)";

/**
 * Sweep the line down from `top` (px from the viewport's top, where the
 * page starts) to the bottom of the screen. Sets `--scan-top`/`--scan-dist`
 * on <html> too, so the view transition's clip of the new page (CSS) keeps
 * pace with the line. `overLoader`: the page is replacing its loader, which
 * isn't a page change (no snapshot of it to clip; React leaves the root out
 * of view transitions), so the page itself is clipped in step, on the DOM.
 */
export function scan(top: number, { overLoader = false }: { overLoader?: boolean } = {}) {
  if (!scanEl || reduced()) return;
  const root = document.documentElement;
  if ("uaNav" in root.dataset) return; // the system already animated this one
  const vh = window.innerHeight;
  const from = Math.max(0, Math.min(top, vh * 0.5));
  lastTop = from;
  const dist = Math.max(1, vh - from);
  root.style.setProperty("--scan-top", `${from}px`);
  root.style.setProperty("--scan-dist", `${dist}px`);

  cancelScan();
  const line = scanEl.firstElementChild as HTMLElement | null;
  if (!line) return;
  const delay = overLoader ? 0 : SCAN_DELAY_MS;
  scanAnims = [
    scanEl.animate(
      [
        { opacity: 1, offset: 0 },
        { opacity: 1, offset: 0.82 },
        { opacity: 0, offset: 1 },
      ],
      { duration: SCAN_MS + 120, delay, fill: "backwards" },
    ),
    line.animate(
      [{ transform: "translateY(0)" }, { transform: `translateY(${dist}px)` }],
      { duration: SCAN_MS, delay, easing: SCAN_EASE, fill: "both" },
    ),
  ];
  if (overLoader && pageEl?.isConnected) {
    // The page's top is where the line starts: shown by as many pixels as
    // the line has travelled. Nothing stays clipped once it's done.
    scanAnims.push(
      pageEl.animate(
        [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: `inset(0 0 calc(100% - ${dist}px) 0)` }],
        { duration: SCAN_MS, easing: SCAN_EASE },
      ),
    );
  }
  // Once it's done, nothing of it stays composited.
  void Promise.all(scanAnims.map((a) => a.finished)).then(
    () => cancelScan(),
    () => {},
  );
}

/** The page has replaced its loader: sweep it in over where the loader was. */
export function scanOverLoader() {
  // Where the page starts now, not where its loader did: chrome above it
  // can change with the content (the resume banner steps aside for a page
  // that shows the workout itself).
  const top = pageEl?.isConnected ? pageEl.getBoundingClientRect().top + window.scrollY : lastTop;
  scan(top, { overLoader: true });
}

export function cancelScan() {
  for (const a of scanAnims) a.cancel();
  scanAnims = [];
}
