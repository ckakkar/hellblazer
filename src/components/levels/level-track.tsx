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
      className={cn("flex", thin ? "gap-0.5" : "gap-1", className)}
    >
      {LEVELS.map((level, i) => (
        <span
          key={level}
          className={cn("relative flex-1 overflow-hidden rounded-full bg-text/[0.12]", thin ? "h-1" : "h-1.5")}
        >
          {fill(i) > 0 && (
            <span
              className={cn("absolute inset-y-0 left-0 rounded-full bg-accent", arrive && "hb-hero-step")}
              style={{ width: `${fill(i) * 100}%`, ...(arrive ? { animationDelay: `${240 + i * 90}ms` } : {}) }}
            />
          )}
        </span>
      ))}
    </div>
  );
}
