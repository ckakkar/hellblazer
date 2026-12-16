import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { LEVEL_NAMES } from "@/lib/strength-levels";
import { nextLevelLine } from "@/lib/level-copy";
import type { StrengthLevels } from "@/lib/data/strength";
import type { Unit } from "@/lib/units";
import { cn, fitFigure } from "@/lib/utils";
import { LevelTrack } from "./level-track";

/* ── Your level ────────────────────────────────────────────────────────────
   Home opens on where the lifter stands: their level across the lifts they
   train, set in the wide cut at poster size, the five rungs from Beginner
   to Elite filled to it, and the one set that moves something up next. No
   art: the lifter's own numbers are the poster.

   Motion (globals.css, `.hb-hero-*`), transform/opacity only: the words
   rise in and the rungs fill once, which is the level being read out.
   Nothing loops; reduced motion shows the finished frame. */
export function LevelHero({
  levels,
  unit,
  className,
}: {
  levels: StrengthLevels;
  unit: Unit;
  className?: string;
}) {
  const { overall, lifts, missing } = levels;
  const name = overall ? LEVEL_NAMES[overall.level] : "No level yet";
  const next = overall?.closest ? nextLevelLine(overall.closest, unit) : null;

  return (
    <section
      aria-labelledby="level-heading"
      className={cn(
        "@container relative [--level-max:clamp(3rem,16cqi,4.5rem)] md:[--level-max:5rem] lg:[--level-max:8rem]",
        className,
      )}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="hb-hero-rise text-[15px] font-medium text-muted lg:text-[17px]">Your level</p>
        {overall && (
          <Link
            href="/progress#levels"
            className="hb-hit -mr-1 inline-flex items-center gap-0.5 rounded-full py-1 pl-2 pr-1 text-[13px] font-medium text-muted transition-colors hover:text-text active:text-text"
          >
            Every lift
            <ChevronRight className="size-3.5" />
          </Link>
        )}
      </div>
      <h1
        id="level-heading"
        className={cn(
          "hb-hero-rise font-display hb-fit mt-2 leading-[0.9] lg:mt-3 lg:leading-[0.86]",
          overall ? "text-text" : "text-text/70",
        )}
        style={{ animationDelay: "60ms", ...fitFigure(name, "var(--level-max)") }}
      >
        {name}
      </h1>
      <p
        className="hb-hero-rise mt-3 max-w-[34rem] text-[15px] text-muted lg:mt-4 lg:text-[17px]"
        style={{ animationDelay: "120ms" }}
      >
        {overall
          ? lifts.length === 1
            ? `From your best set on ${lifts[0].name} this year.`
            : `From your best sets on ${lifts.length} lifts this year.`
          : missing.bodyweight
            ? "Your lifts get a level once the app knows your bodyweight."
            : "Squats, bench, deadlifts, overhead press, rows, pull-ups and dips each get a level. Log one and yours shows here."}
      </p>

      <LevelTrack
        score={overall?.score ?? null}
        arrive={!!overall}
        className="mt-6 max-w-[30rem] lg:mt-8"
      />

      {next ? (
        <p className="hb-hero-rise mt-3 max-w-[34rem] text-[15px] text-text lg:text-[17px]" style={{ animationDelay: "420ms" }}>
          {next}
        </p>
      ) : overall ? (
        <p className="hb-hero-rise mt-3 text-[15px] text-text" style={{ animationDelay: "420ms" }}>
          Every lift you train is Elite.
        </p>
      ) : missing.bodyweight ? (
        <Link
          href="/settings#bodyweight"
          className="hb-hit mt-3 inline-flex items-center gap-0.5 text-[15px] font-medium text-text"
        >
          Add your bodyweight
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </section>
  );
}
