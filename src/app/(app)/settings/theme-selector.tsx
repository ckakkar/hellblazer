"use client";

import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { ACCENTS, type AccentKey } from "@/lib/accents";
import { setAccent } from "@/lib/actions/settings";
import { useAction } from "@/lib/use-action";
import { crossfadeTheme } from "@/lib/theme-crossfade";

export function ThemeSelector({ current }: { current: AccentKey }) {
  const [accent, setLocal] = useState<AccentKey>(current);
  const [, start] = useAction("change the accent");

  // Re-skin the whole app at once, as one crossfade. Everything derives from
  // this attribute. The server layout re-renders it to the same value once
  // the cookie lands.
  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.accent === accent) return;
    crossfadeTheme(() => {
      root.dataset.accent = accent;
    });
  }, [accent]);

  function choose(key: AccentKey) {
    if (key === accent) return;
    setLocal(key);
    start(
      async () => {
        await setAccent({ accent: key });
      },
      () => setLocal(accent),
    );
  }

  return (
    <div className="grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3">
      {ACCENTS.map((a) => {
        const active = a.key === accent;
        return (
          <button
            key={a.key}
            type="button"
            onClick={() => choose(a.key)}
            aria-pressed={active}
            aria-label={a.name}
            className={cn(
              "group flex min-w-0 flex-col items-center gap-2 rounded-xl px-1.5 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal/70",
              active
                ? "bg-text/[0.08] shadow-[inset_0_0_0_1.5px_color-mix(in_oklab,var(--color-text)_55%,transparent)]"
                : "bg-surface-2/60 hover:bg-surface-2 active:bg-surface-2",
            )}
          >
            <span
              className="relative flex size-8 items-center justify-center rounded-[3px]"
              style={{
                backgroundColor: a.swatch,
                boxShadow: active ? `0 0 14px -2px ${a.swatch}` : undefined,
              }}
            >
              {active && <Check className="size-4 text-bg" strokeWidth={3} />}
            </span>
            <span
              className={cn(
                "max-w-full truncate text-[13px] font-medium",
                active ? "text-text" : "text-muted",
              )}
            >
              {a.name}
            </span>
          </button>
        );
      })}
    </div>
  );
}
