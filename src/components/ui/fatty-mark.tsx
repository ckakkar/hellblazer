import { cn } from "@/lib/utils";

/**
 * Fatty's mark: an F cut from the app's own geometry (chamfered corners,
 * arms ending in a 45-degree blade). The same path as the app icon and
 * launch screens (scripts/fatty-mark.mjs); change both together. Fills with
 * the text colour, so `text-accent` paints it in the lifter's accent.
 */
export function FattyMark({ className, label }: { className?: string; label?: string }) {
  return (
    <svg
      viewBox="232 232 560 560"
      className={cn("shrink-0", className)}
      fill="currentColor"
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d="M338,232 L734,232 L614,352 L410,352 L410,452 L642,452 L532,562 L410,562 L410,792 L338,792 L290,744 L290,280 Z" />
    </svg>
  );
}
