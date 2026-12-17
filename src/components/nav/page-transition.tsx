"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { arrive, readerRoot } from "./shard";

/**
 * The page on screen, keyed on its pathname, so each page is its own and a
 * new query on the same page (Progress's tabs) isn't a change of page. An
 * index and the entries it opens (History) are one page, so the index stays
 * mounted, scrolled where it was, while they change. Tells the page change
 * (shard.ts) when a new one is in, before it's painted.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <RoutePage key={readerRoot(pathname) ?? pathname} pathname={pathname}>
      {children}
    </RoutePage>
  );
}

function RoutePage({ pathname, children }: { pathname: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (ref.current) arrive(pathname, ref.current);
  }, [pathname]);
  return <div ref={ref}>{children}</div>;
}
