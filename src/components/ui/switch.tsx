"use client";

import { cn } from "@/lib/utils";
import { haptic } from "@/lib/haptics";

/**
 * An iOS switch, at the system's size (51×31) and with its detent: in the
 * app, flipping it ticks the Taptic Engine like a real UISwitch.
 */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        haptic("tick");
        onChange(!checked);
      }}
      className={cn(
        // A machined toggle: a squared track, a square key that slides.
        "hb-hit relative h-[31px] w-[51px] shrink-0 rounded-[3px] transition-colors duration-200 disabled:opacity-60",
        checked ? "bg-accent" : "bg-text/[0.12] shadow-[inset_0_0_0_1px_var(--color-border)]",
      )}
    >
      <span
        className={cn(
          "absolute left-0 top-[3px] size-[25px] rounded-[2px] transition-transform duration-200 ease-out",
          checked ? "translate-x-[23px] bg-on-accent" : "translate-x-[3px] bg-text/80",
        )}
      />
    </button>
  );
}
