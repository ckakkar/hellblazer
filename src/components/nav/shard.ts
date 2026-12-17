"use client";

import { useSyncExternalStore } from "react";
import { titleFor } from "./nav-titles";

/**
 * Moving between pages: the shard. Every change of page plays it, and the
 * wait for the page is part of it rather than a loader of its own.
 *
 * - cover: the moment a navigation starts (a tap, a push, back or forward:
 *   Next's onRouterTransitionStart, src/instrumentation-client.ts), bands
 *   slam across the content from alternate sides, the old page cuts out
 *   under them, and the destination's name decodes over them.
 * - hold: if the page isn't in yet, it holds there, reading (the meter
 *   sweeps), for as long as it takes. A route's loading.tsx (RouteHold) is
 *   what keeps it held; on a first load that shows a loader it is the first
 *   thing painted, before any script (CSS, `:has([data-route-hold])`).
 * - reveal: once the page is in, the bands pull away top to bottom, and the
 *   page is there under them.
 *
 * A page that arrives with no start seen (a server action's redirect) still
 * gets a short hold and the reveal: every page change shows it.
 *
 * An index with a reader beside it (History, from lg) is one page: opening
 * an entry changes the reader, not the page, so the reader alone plays the
 * change (it reads, then scans in), and the index stays put.
 *
 * It's one layer over the content and under the nav chrome (ShardLayer), so
 * the dock, the top bar and the sidebar keep their taps throughout. Driven
 * on the DOM (data-phase, CSS animations, a few timer ticks for the name),
 * never through React state, so it costs the pages nothing to render.
 */

type Phase = "cover" | "hold" | "reveal";

/** Bands in (globals.css: 130ms, staggered 7ms over 7 bands). */
export const COVER_MS = 175;
/** Bands out (210ms, staggered 20ms). */
export const REVEAL_MS = 335;
/** A page that arrived unannounced: the hold it's shown with. */
const LATE_MS = 110;
/** A start that never led anywhere (it resolved to the page already shown):
 *  give the page back. */
const GIVE_UP_MS = 8000;

let layer: HTMLElement | null = null;
let titleEl: HTMLElement | null = null;
let fromEl: HTMLElement | null = null;
let phase: Phase | null = null;
/** The new page came in while the bands were still covering. */
let landed = false;
/** Route loaders on screen. */
const holds = new Set<HTMLElement>();
/** The page on screen (PageTransition's wrapper) and the path it's for. */
let pageEl: HTMLElement | null = null;
let shownPath: string | null = null;
let cutOut: Animation | null = null;
/** A back the system animated itself (its swipe): its arrival plays nothing. */
let skipArrival: string | null = null;
let timer = 0;
let giveUp = 0;
let ticker = 0;

const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ── Readers: an index with its entries opening beside it ─────────────────
/** Indexes whose entries open in a reader beside them on a wide screen. */
const READERS = ["/history"];
/** The index a path is part of: its list, or one of its entries. */
export function readerRoot(path: string): string | null {
  return READERS.find((r) => path === r || path.startsWith(r + "/")) ?? null;
}
const wide = () => window.matchMedia("(min-width: 1024px)").matches;
/** The entry on its way into the reader. */
let reading: string | null = null;
/** Route loaders standing in the reader for the entry on its way. */
const readerHolds = new Set<HTMLElement>();
let readerTimer = 0;
const readerEl = () => document.querySelector<HTMLElement>("[data-reader]");

/** The reader's part in a change: out (going), hold (reading), in (scanning in). */
function readerState(next: "out" | "hold" | "in" | null) {
  const r = readerEl();
  if (!r) return;
  clearTimeout(readerTimer);
  if (next) r.dataset.state = next;
  else delete r.dataset.state;
  // Nothing going or loading takes a tap or a key.
  r.inert = next === "out" || next === "hold";
  const status = document.querySelector<HTMLElement>("[data-shard-status]");
  if (status && !phase) status.textContent = next === "hold" ? `Loading ${shownName}` : "";
}

function readerIn() {
  reading = null;
  if (reduced()) {
    readerState(null);
    return;
  }
  const r = readerEl();
  // Played again from its start if one is still running.
  if (r?.dataset.state === "in") {
    delete r.dataset.state;
    void r.offsetWidth;
  }
  readerState("in");
  readerTimer = window.setTimeout(() => readerState(null), READER_IN_MS);
}

/** The reader scanning in (globals.css). */
const READER_IN_MS = 280;

/** The wait, said to a screen reader (the layer itself is hidden from one,
 *  and the page's own loader is under the inert cover): the name of where
 *  it's going now, while it holds. */
function say() {
  const status = document.querySelector<HTMLElement>("[data-shard-status]");
  // The page's hold, or the reader's own once nothing else is moving.
  const text = phase === "hold" || (!phase && readerEl()?.dataset.state === "hold") ? `Loading ${shownName}` : "";
  if (status && status.textContent !== text) status.textContent = text;
}

function setPhase(next: Phase | null) {
  phase = next;
  say();
  if (!layer) return;
  if (next) layer.dataset.phase = next;
  else delete layer.dataset.phase;
}

// ── Where it's going: the nav lights the tab on the tap, not on arrival ──
let dest: string | null = null;
const listeners = new Set<() => void>();
function setDest(next: string | null) {
  if (dest === next) return;
  dest = next;
  listeners.forEach((l) => l());
}
export function useNavDest(): string | null {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => dest,
    () => null,
  );
}

export function registerLayer(el: HTMLElement | null) {
  layer = el;
  titleEl = el?.querySelector<HTMLElement>("[data-shard-title]") ?? null;
  fromEl = el?.querySelector<HTMLElement>("[data-shard-from]") ?? null;
  if (el && phase) el.dataset.phase = phase;
}

// ── The name, decoding ───────────────────────────────────────────────────
const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>";

/** The link just tapped, when it names what it opens (`data-shard-title`:
 *  a session's or a program's own name), so that's the name shown rather
 *  than the kind of page. */
let tapped: { path: string; title: string; at: number } | null = null;
export function noteTap(href: string, title: string) {
  tapped = { path: new URL(href, window.location.href).pathname, title, at: performance.now() };
}

/** The name a page goes by here. */
export function nameFor(path: string) {
  const named = tapped && tapped.path === path && performance.now() - tapped.at < 3000 ? tapped.title : null;
  return (named || titleFor(path) || "Fatty").toUpperCase();
}

/** The name on the layer now, for the status line. */
let shownName = "";

function name(path: string) {
  clearInterval(ticker);
  const text = nameFor(path);
  shownName = text.charAt(0) + text.slice(1).toLowerCase();
  say();
  // Where it came from: the page being left.
  const from = shownPath && shownPath !== path ? titleFor(shownPath) : "";
  if (fromEl) fromEl.textContent = from ? `${from.toUpperCase()} ›` : "FATTY ›";
  if (!titleEl) return;
  if (reduced()) {
    titleEl.textContent = text;
    return;
  }
  const el = titleEl;
  const scramble = (settled: number) => {
    let out = "";
    for (let i = 0; i < text.length; i++) {
      out += i < settled || text[i] === " " ? text[i] : GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    }
    return out;
  };
  el.textContent = scramble(0);
  const start = performance.now();
  const span = 220;
  ticker = window.setInterval(() => {
    const t = (performance.now() - start) / span;
    if (t >= 1) {
      clearInterval(ticker);
      el.textContent = text;
      return;
    }
    el.textContent = scramble(Math.floor(t * text.length));
  }, 32);
}

// ── The phases ───────────────────────────────────────────────────────────

/** Everything the layer covers (the layout's <main>: the page, and the
 *  workout banner over it). While covered none of it takes focus or keys
 *  either, only the nav chrome over the layer does. */
function setCovered(on: boolean) {
  const content = document.querySelector<HTMLElement>("[data-shard-content]");
  if (content) content.inert = on;
}

/** The old page, as the bands come over it: a few hard jolts, dimming out. */
const CUT: Keyframe[] = [
  { transform: "translateX(0)", opacity: 1 },
  { transform: "translateX(-7px)", opacity: 0.85 },
  { transform: "translateX(5px)", opacity: 0.6 },
  { transform: "translateX(-2px)", opacity: 0.3 },
  { transform: "translateX(0)", opacity: 0 },
];

function cover(path: string) {
  clearTimeout(timer);
  landed = false;
  setPhase("cover");
  name(path);
  cutOut?.cancel();
  cutOut = reduced()
    ? null
    : (pageEl?.animate(CUT, { duration: COVER_MS, easing: "steps(4, jump-end)", fill: "forwards" }) ?? null);
  setCovered(true);
  // Under reduced motion the cover is invisible (CSS): a page that's in by
  // then just swaps, and only a wait shows the hold.
  timer = window.setTimeout(
    () => {
      if (landed && holds.size === 0) reveal();
      else setPhase("hold");
    },
    reduced() ? 140 : COVER_MS,
  );
  watch();
}

/** Straight to the hold, with nothing to cover (the page already changed). */
function holdNow(path: string) {
  clearTimeout(timer);
  landed = false;
  name(path);
  setPhase("hold");
  setCovered(true);
}

function reveal() {
  clearTimeout(timer);
  clearTimeout(giveUp);
  cutOut?.cancel();
  cutOut = null;
  if (pageEl) pageEl.style.opacity = "";
  setDest(null);
  if (reduced()) {
    finish();
    return;
  }
  setPhase("reveal");
  timer = window.setTimeout(finish, REVEAL_MS);
}

/** Done: and only now is the page under it usable by keys and focus, so
 *  nothing a band still covers can be reached. */
function finish() {
  clearInterval(ticker);
  setCovered(false);
  setPhase(null);
}

/** A cover put away without its reveal (the system is animating this
 *  change itself). */
function drop() {
  clearTimeout(timer);
  clearTimeout(giveUp);
  cutOut?.cancel();
  cutOut = null;
  if (pageEl) pageEl.style.opacity = "";
  setDest(null);
  finish();
}

/** A start that hasn't led to a page in a while gives the page back; a
 *  loader on screen means it's still coming, so that keeps holding. */
function watch() {
  clearTimeout(giveUp);
  giveUp = window.setTimeout(() => {
    if (phase !== "cover" && phase !== "hold") return;
    if (holds.size) watch();
    else reveal();
  }, GIVE_UP_MS);
}

// ── What drives it ───────────────────────────────────────────────────────

/** A navigation has started (instrumentation-client → ShardLayer). Only a
 *  change of page: a new query on the same page (Progress's tabs) isn't. */
export function begin(href: string) {
  if (!layer) return;
  const to = new URL(href, window.location.href);
  if (to.origin !== window.location.origin) return;
  // Back and forward have already changed the address when this runs, so
  // compare with the page on screen, not the address bar.
  const here = shownPath ?? window.location.pathname;
  // A swipe back the system animated itself (ShardLayer marks its
  // popstate): this navigation, and only this one, plays nothing (the
  // reader's scan included), and a cover or reveal still running from an
  // earlier tap goes at once.
  const root = document.documentElement;
  if ("uaNav" in root.dataset) {
    delete root.dataset.uaNav;
    if (phase) drop();
    // The reader too, even mid-scan (`reading` is already spent then).
    reading = null;
    readerHolds.clear();
    readerState(null);
    skipArrival = to.pathname === here ? null : to.pathname;
    return;
  }
  // An entry opening beside its index: the reader's change, not the page's.
  // The entry already on screen (History tapped on History) changes nothing.
  if (
    !phase &&
    wide() &&
    to.pathname !== here &&
    readerRoot(here) &&
    readerRoot(here) === readerRoot(to.pathname)
  ) {
    reading = to.pathname;
    name(to.pathname);
    readerState("out");
    // One that never arrives gives the reader back.
    clearTimeout(giveUp);
    giveUp = window.setTimeout(() => {
      if (!reading || [...readerHolds].some((h) => h.isConnected)) return;
      reading = null;
      readerState(null);
    }, GIVE_UP_MS);
    return;
  }
  if (reading) {
    reading = null;
    readerHolds.clear();
    readerState(null);
  }
  if (to.pathname === here) {
    // Back to the page on screen while another was on its way (Profile,
    // tapped from the menu while Programs loaded): that one isn't coming,
    // so this page is given back, unless its own loader is still up.
    if (phase === "cover" || phase === "hold") {
      setDest(null);
      if (!holds.size) reveal();
    }
    return;
  }
  setDest(to.pathname);
  if (phase === "cover" || phase === "hold") {
    // Another tap before the first arrived: same cover, new name.
    name(to.pathname);
    watch();
    return;
  }
  cover(to.pathname);
}

/** A page has committed (PageTransition's wrapper, before paint). */
export function arrive(pathname: string, el: HTMLElement) {
  pageEl = el;
  if (shownPath === pathname) return; // StrictMode's second run
  const first = shownPath === null;
  // The entry on its way into the reader: it scans in once its loader has
  // gone (holdEnd), or now if it came with none.
  if (reading && readerRoot(pathname) === readerRoot(reading)) {
    shownPath = pathname;
    setDest(null);
    reading = pathname;
    if ([...readerHolds].some((h) => h.isConnected)) readerState("hold");
    else readerIn();
    return;
  }
  shownPath = pathname;
  setDest(null);
  const skip = skipArrival === pathname;
  skipArrival = null;
  // Its own loader is up (one from the page it replaced, still waiting to
  // be counted out, isn't).
  if ([...holds].some((h) => h.isConnected && el.contains(h))) {
    // Its loader is up: hold until the page replaces it.
    if (phase !== "cover" && phase !== "hold") holdNow(pathname);
    return;
  }
  if (first) return;
  if (phase === "cover") {
    // In before the bands finished covering: kept out of sight until they
    // do. With reduced motion the cover isn't drawn, so it's simply shown.
    if (reduced()) {
      reveal();
      return;
    }
    landed = true;
    el.style.opacity = "0";
  } else if (phase === "hold") {
    reveal();
  } else if (!phase && !skip && !("uaNav" in document.documentElement.dataset)) {
    // No start was seen: shown with a short hold, so it still reads as a
    // change of page.
    holdNow(pathname);
    timer = window.setTimeout(reveal, reduced() ? 0 : LATE_MS);
  }
}

/** A route loader (RouteHold) is on screen. */
export function holdStart(el: HTMLElement) {
  holds.add(el);
  if (reading && readerEl()?.contains(el)) {
    readerHolds.add(el);
    readerState("hold");
    return;
  }
  // A loader in the reader while nothing else is changing (an entry opened
  // cold on a desktop): the reader holds, and the index beside it, already
  // there, stays live.
  const here = shownPath ?? window.location.pathname;
  if (!phase && wide() && readerRoot(here) && readerEl()?.contains(el)) {
    reading = here;
    // Named for the status line ("Loading History"), without the layer's decode.
    const text = nameFor(here);
    shownName = text.charAt(0) + text.slice(1).toLowerCase();
    readerHolds.add(el);
    readerState("hold");
    return;
  }
  if (!phase || phase === "reveal") holdNow(dest ?? window.location.pathname);
}

/** A route loader has been replaced by its page. */
export function holdEnd(el: HTMLElement) {
  if (!holds.delete(el)) return;
  if (readerHolds.delete(el)) {
    if (reading && !readerHolds.size && reading === shownPath) readerIn();
    return;
  }
  // The page is in and only its reader's entry isn't (an entry opened cold,
  // or from another page, its index there first): the page is given back,
  // and the reader holds on its own.
  if (phase === "hold" && wide() && (!dest || dest === shownPath)) {
    const left = [...holds].filter((h) => h.isConnected);
    const r = readerEl();
    const here = shownPath ?? window.location.pathname;
    if (left.length > 0 && r && readerRoot(here) && left.every((h) => r.contains(h))) {
      reading = here;
      for (const h of left) readerHolds.add(h);
      readerState("hold");
      reveal();
      return;
    }
  }
  if (holds.size) return;
  // A page left behind by a later tap (Programs, tapped then Progress)
  // finishing its load: still holding for the one chosen.
  if (dest && dest !== shownPath) return;
  if (phase === "hold") reveal();
  else if (phase === "cover") landed = true;
}
