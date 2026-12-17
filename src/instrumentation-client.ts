/**
 * Runs before the app hydrates. Every App Router navigation (a link, a push,
 * back or forward) reports its start here, before anything is fetched; the
 * page change (components/nav/shard.ts) starts on it, so a tap shows at once
 * whether or not the page is ready.
 */
export function onRouterTransitionStart(url: string, navigationType: "push" | "replace" | "traverse") {
  window.dispatchEvent(new CustomEvent("hb:navigate", { detail: { url, type: navigationType } }));
}
