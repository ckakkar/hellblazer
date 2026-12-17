"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { usePathname } from "next/navigation";
import { begin, holdEnd, holdStart, nameFor, noteTap, registerLayer } from "./shard";

const BANDS = [0, 1, 2, 3, 4, 5, 6];

/**
 * The layer every page change plays on (shard.ts): over the content, under
 * the nav chrome. At rest it's hidden and lets every tap through; while it
 * covers or holds it takes the content's taps (that page is on its way out).
 * The names are written on the DOM as it plays; what's rendered
 * here is only the first page's, for a first load that opens on a loader.
 */
export function ShardLayer() {
  const pathname = usePathname();
  const [first] = useState(pathname);

  useEffect(() => {
    const onNavigate = (e: Event) => begin((e as CustomEvent<{ url: string }>).detail.url);
    // A swipe back the system already animated (Safari's edge swipe, the iOS
    // app's): marked for a moment so it isn't animated twice. Captured, so
    // it's marked before Next's own popstate handler starts the navigation.
    const onPop = (e: PopStateEvent) => {
      if (!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return;
      const root = document.documentElement;
      root.dataset.uaNav = "";
      window.setTimeout(() => delete root.dataset.uaNav, 800);
    };
    // A tapped link that names what it opens (data-shard-title).
    const onClick = (e: MouseEvent) => {
      const a = e.target instanceof Element ? e.target.closest<HTMLAnchorElement>("a[data-shard-title]") : null;
      if (a?.dataset.shardTitle) noteTap(a.href, a.dataset.shardTitle);
    };
    window.addEventListener("click", onClick, { capture: true });
    window.addEventListener("hb:navigate", onNavigate);
    window.addEventListener("popstate", onPop, { capture: true });
    return () => {
      window.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("hb:navigate", onNavigate);
      window.removeEventListener("popstate", onPop, { capture: true });
    };
  }, []);

  return (
    <>
      {/* What the layer shows, for a screen reader: "Loading Programs" while
          it holds (shard.ts writes it). */}
      <p data-shard-status role="status" className="sr-only" />
      <div ref={registerLayer} aria-hidden className="hb-shard fixed inset-0 z-[29] md:left-60">
        <div className="hb-shard-bands absolute inset-0">
          {BANDS.map((i) => (
            <i key={i} style={{ "--i": i } as CSSProperties} />
          ))}
        </div>
        {/* Set where the page's own title stands, so the name lands on it. */}
        <div className="hb-shard-body relative mx-auto w-full max-w-5xl px-4 pt-[calc(env(safe-area-inset-top)+3.75rem)] min-[400px]:px-5 sm:px-6 md:pt-[calc(env(safe-area-inset-top)+2.5rem)] lg:max-w-[80rem] lg:px-12">
          <p data-shard-from className="cy-label text-signal">
            FATTY ›
          </p>
          <p
            data-shard-title
            className="mt-1 truncate text-[2.125rem] font-bold uppercase leading-[1.02] tracking-[0.005em] text-text sm:text-[2.5rem] lg:text-[3.25rem] lg:leading-[0.98]"
          >
            {nameFor(first)}
          </p>
          <div className="hb-title-rule mt-3 lg:mt-4" />
          <div className="hb-shard-wait mt-5 flex items-center gap-3">
            <span className="hb-shard-meter">
              <i />
            </span>
            <span className="cy-label text-muted">Reading</span>
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * A route's loading.tsx: holds the page change (above) until the page it
 * stands in for arrives. It shows nothing itself; the layer is the wait.
 * It keeps the page's height meanwhile, so the scroll doesn't jump.
 */
export function RouteHold() {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    holdStart(el);
    // Checked a microtask later (still before paint): only a loader that
    // really left counts, not StrictMode's rehearsal of an unmount.
    return () => queueMicrotask(() => !el.isConnected && holdEnd(el));
  }, []);
  return (
    <div ref={ref} data-route-hold="" role="status" className="min-h-[70dvh]">
      <span className="sr-only">Loading</span>
    </div>
  );
}
