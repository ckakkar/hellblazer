"use client";

import { useEffect, useLayoutEffect, useRef, ViewTransition, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { cancelScan, noteRoute, registerPage, registerScan, scan } from "./route-signal";

const ENTER_EXIT = {
  "nav-forward": "nav-forward",
  "nav-back": "nav-back",
  default: "hb-page",
};

/** The path the scan last ran for: StrictMode's second mount of the same page
 *  doesn't scan twice, and the page the app opened on never scans. */
let scannedPath: string | null = null;

/**
 * Moving between pages, as a HUD redraws: the old page cuts out, then a line
 * sweeps down the screen and the new page is drawn in behind it (the view
 * transition clips the new page in step with the line; globals.css,
 * "Route transitions"). Going into a detail (`nav-forward`) or back out of
 * one (`nav-back`) slides instead, and the session row's shared morph rides
 * on that. Keyed on the pathname, so query-param changes (Progress's tabs)
 * don't redraw the page.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  // A back navigation the browser already animated (Safari's edge swipe, the
  // iOS app's swipe back) shouldn't play a second transition on top. Marks
  // <html data-ua-nav> briefly; globals.css turns the transition off then.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      if (!(e as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) return;
      const root = document.documentElement;
      root.dataset.uaNav = "";
      window.setTimeout(() => delete root.dataset.uaNav, 800);
    };
    window.addEventListener("popstate", onPop, { capture: true });
    return () => window.removeEventListener("popstate", onPop, { capture: true });
  }, []);

  // While a transition plays, Chrome doesn't hit-test what's captured under
  // its own name: the dock, the top bar and the sidebar (named so they stay
  // put while the page scans) show, but a tap on them falls through to the
  // page underneath, which is lost, or worse, a row's link. Such a tap goes
  // to the control it landed on. Only a tap that fell through to the app's
  // own tree (the page, or the layout around it), mid-transition, with no
  // overlay open: overlays portal to <body>, outside the shell, so anything
  // over the chrome (the phone menu, a sheet and its backdrop) keeps its own
  // taps, and what an overlay made inert is never touched.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (!(e.target instanceof Element) || !e.target.closest("[data-app-shell]")) return;
      if (e.target.closest("[data-vt-chrome]")) return; // it reached the chrome itself
      if (e.button !== 0 || document.querySelector('[aria-modal="true"]')) return;
      if (!transitionRunning()) return;
      for (const el of document.querySelectorAll<HTMLElement>("[data-vt-chrome] :is(a[href], button)")) {
        if (el.closest("[inert]") || (el as HTMLButtonElement).disabled) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) continue;
        e.preventDefault();
        e.stopImmediatePropagation();
        // A modified click on a link opens it elsewhere, as it would at rest.
        if (el instanceof HTMLAnchorElement && (e.metaKey || e.ctrlKey || e.shiftKey)) {
          window.open(el.href, "_blank", "noopener");
        } else {
          el.click();
        }
        return;
      }
    };
    window.addEventListener("click", onClick, { capture: true });
    return () => window.removeEventListener("click", onClick, { capture: true });
  }, []);

  return (
    <div className="relative">
      <RouteScan />
      <ViewTransition
        key={pathname}
        enter={ENTER_EXIT}
        exit={ENTER_EXIT}
        default="none"
        // A slide into or out of a detail carries its own motion: no sweep.
        onEnter={(_, types) => {
          if (types.includes("nav-forward") || types.includes("nav-back")) cancelScan();
        }}
      >
        <RoutePage pathname={pathname}>{children}</RoutePage>
      </ViewTransition>
    </div>
  );
}

function RoutePage({ pathname, children }: { pathname: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  // Before paint, inside the same commit as the new page: the line has to be
  // under way in the frame the view transition captures.
  useLayoutEffect(() => {
    noteRoute(pathname);
    const first = scannedPath === null;
    if (scannedPath === pathname) return;
    scannedPath = pathname;
    if (first || !ref.current) return;
    // Where the page starts once it's scrolled to the top.
    scan(ref.current.getBoundingClientRect().top + window.scrollY);
  }, [pathname]);
  return (
    <div
      ref={(el) => {
        ref.current = el;
        registerPage(el);
      }}
    >
      {children}
    </div>
  );
}

/**
 * The line itself: a hairline in the signal with its glow, trailing a faint
 * band, over the content and under the nav chrome. Always mounted and
 * invisible at rest; `scan()` animates it. It carries its own view-transition
 * name so it draws over the page's snapshots while they animate.
 */
function RouteScan() {
  return (
    <div
      ref={registerScan}
      aria-hidden
      className="hb-scan pointer-events-none fixed inset-x-0 z-[29] overflow-hidden opacity-0"
      style={{ viewTransitionName: "hb-scan" }}
    >
      <i className="hb-scan-line" />
    </div>
  );
}

function transitionRunning(): boolean {
  if (CSS.supports("selector(:active-view-transition)")) {
    return document.documentElement.matches(":active-view-transition");
  }
  return document
    .getAnimations()
    .some((a) => (a.effect as KeyframeEffect | null)?.pseudoElement?.startsWith("::view-transition") ?? false);
}
