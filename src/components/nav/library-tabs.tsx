"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { LIBRARY } from "./nav-items";
import { useNavDest } from "./shard";

/* ── The library ──────────────────────────────────────────────────────────
   Programs, Templates and Exercises are one place on the phone: the dock's
   Library tab. It opens the one you were last in (Programs to begin with),
   and each of them carries this switcher at its head. The routes stay as
   they are. */

let last = LIBRARY[0].href;
const listeners = new Set<() => void>();

/** Which part of the library a path is in, if any (its root). */
export function libraryRoot(path: string): string | null {
  return LIBRARY.find((i) => path === i.href || path.startsWith(i.href + "/"))?.href ?? null;
}

/** Remember the part of the library just opened, for the Library tab. */
export function noteLibrary(path: string) {
  const root = libraryRoot(path);
  if (!root || root === last) return;
  last = root;
  listeners.forEach((l) => l());
}

/** Where the Library tab goes: the part of the library last opened. */
export function useLibraryHref(): string {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => last,
    () => LIBRARY[0].href,
  );
}

/** The switcher at the head of each part of the library: one tap to the others. */
export function LibraryTabs({ className }: { className?: string }) {
  const here = usePathname();
  // Lit on the tap, before the page is in, like the dock.
  const at = libraryRoot(useNavDest() ?? here);
  return (
    <nav
      aria-label="Library"
      className={cn(
        "grid grid-cols-3 rounded-[4px] bg-text/[0.06] p-0.5 shadow-[inset_0_0_0_1px_var(--color-border)] md:hidden",
        className,
      )}
    >
      {LIBRARY.map((item) => {
        const on = item.href === at;
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            aria-current={on ? "page" : undefined}
            className={cn(
              "cy-label flex h-9 items-center justify-center rounded-[3px] transition-colors",
              on
                ? "bg-text/[0.12] text-text shadow-[inset_0_-2px_0_rgb(var(--signal-rgb)/0.7)]"
                : "text-muted hover:text-text active:bg-text/[0.08]",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
