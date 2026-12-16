import { LEVELS, LEVEL_NAMES, levelAt } from "@/lib/strength-levels";
import { wayToNext } from "@/lib/level-copy";
import { cn } from "@/lib/utils";

/**
 * Where a level sits, as five rungs from Beginner to Elite: each level
 * reached is filled, and the next one fills as far as the lifter has got
 * toward it. The accent, because it's live: it moves with the next set.
 * With `arrive`, the fill draws in once, rung after rung (transform only;
 * reduced motion shows it filled).
 */
export function LevelTrack({
  score,
  arrive = false,
  className,
  thin = false,
}: {
  /** Null before there's a level: five empty rungs. */
  score: number | null;
  arrive?: boolean;
  className?: string;
  /** A row's track (the ledger) rather than the hero's. */
  thin?: boolean;
}) {
  const fill = (i: number) =>
    score == null ? 0 : i === 0 ? 1 : Math.min(1, Math.max(0, score - (i - 1)));
  return (
    <div
      role="img"
      aria-label={score == null ? "No level yet" : `${LEVEL_NAMES[levelAt(score)]}. ${wayToNext(score)}.`}
      className={cn("flex", thin ? "gap-0.5" : "gap-[3px]", className)}
    >
      {/* Slanted segments, like a gauge's: the cut is the shape's own
          (clip-path), and a full one gives off the accent's light. */}
      {LEVELS.map((level, i) => (
        <span
          key={level}
          className={cn(
            "relative flex-1 overflow-hidden bg-text/[0.1]",
            thin
              ? "h-1"
              : "h-[7px] [clip-path:polygon(3px_0,100%_0,calc(100%-3px)_100%,0_100%)]",
          )}
        >
          {fill(i) > 0 && (
            <span
              className={cn(
                "absolute inset-y-0 left-0 bg-accent",
                !thin && fill(i) === 1 && "shadow-[0_0_10px_rgb(var(--accent-rgb)/0.5)]",
                arrive && "hb-hero-step",
              )}
              style={{ width: `${fill(i) * 100}%`, ...(arrive ? { animationDelay: `${240 + i * 90}ms` } : {}) }}
            />
          )}
        </span>
      ))}
    </div>
  );
}
