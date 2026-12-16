"use client";

import { useLayoutEffect, useRef } from "react";
import { scanOverLoader } from "./route-signal";

/**
 * Inside the route loader: when the page it held the place of arrives and
 * the loader unmounts, the scan sweeps the page in over it, the same as a
 * page that needed no loader. A layout effect's cleanup, so it starts in the
 * commit that swaps them, before that frame is painted; checked a microtask
 * later (still before the paint), so only a loader that really left the
 * page counts, not StrictMode's rehearsal of an unmount.
 */
export function LoaderScanOut() {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    return () => {
      queueMicrotask(() => {
        if (el && !el.isConnected) scanOverLoader();
      });
    };
  }, []);
  return <span ref={ref} hidden />;
}
