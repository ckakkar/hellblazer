import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { LEVELS, LEVEL_NAMES } from "@/lib/strength-levels";
import { nextLevelLine, wayToNext } from "@/lib/level-copy";
import type { StrengthLevels } from "@/lib/data/strength";
import type { Unit } from "@/lib/units";
import { cn, fitFigure } from "@/lib/utils";
import { LevelTrack } from "./level-track";

/* ── Your level ────────────────────────────────────────────────────────────
   Home opens on a readout of where the lifter stands: their level across
   the lifts they train in a bracketed frame, the rung it sits on, the five
   segments from Beginner to Elite filled to it, and the one set that moves
   something up next. No art: the lifter's own numbers are the readout.

   Motion (globals.css, `.hb-hero-*`), transform/opacity only: the words
   rise in and the segments fill once, which is the level being read out.
   Nothing loops; reduced motion shows the finished frame. */
export function LevelHero({
  levels,
  unit,
  compact = false,
  className,
}: {
  levels: StrengthLevels;
  unit: Unit;
  /** Under the next workout on Home: the same readout at a reading size,
   *  without the line on where the level comes from. */
  compact?: boolean;
  className?: string;
}) {
  const { overall, lifts, missing } = levels;
  const name = overall ? LEVEL_NAMES[overall.level] : "No level yet";
  const next = overall?.closest ? nextLevelLine(overall.closest, unit) : null;
  const rung = overall ? LEVELS.indexOf(overall.level) + 1 : null;
  const Heading = compact ? "h2" : "h1";

  return (
    <section
      aria-labelledby="level-heading"
      className={cn(
        "@container cy-frame p-5 [--cut:16px] sm:p-6",
        compact
          ? "[--level-max:clamp(1.875rem,10cqi,2.625rem)] md:[--level-max:3rem] lg:[--level-max:3.25rem]"
          : "[--level-max:clamp(2.25rem,13cqi,3.5rem)] md:[--level-max:4rem] lg:p-8 lg:[--level-max:6rem]",
        className,
      )}
    >
      <span aria-hidden className="cy-brackets pointer-events-none absolute inset-2" />
      <div className="flex items-center justify-between gap-3">
        <p className="hb-hero-rise cy-label text-muted">Strength level</p>
        {rung != null && (
          <p className="hb-hero-rise cy-label text-signal" aria-label={`Level ${rung} of ${LEVELS.length}`}>
            {rung}/{LEVELS.length}
          </p>
        )}
      </div>
      <Heading
        id="level-heading"
        className={cn(
          "hb-hero-rise font-display hb-fit mt-3 uppercase leading-[0.95] lg:mt-4",
          overall ? "text-text" : "text-text/70",
        )}
        style={{ animationDelay: "60ms", ...fitFigure(name, "var(--level-max)") }}
      >
        {name}
      </Heading>

      <LevelTrack score={overall?.score ?? null} arrive={!!overall} className="mt-4 lg:mt-6" />

      <div className="mt-3 flex items-baseline justify-between gap-3 text-[13px]">
        <span className="hb-hero-rise text-muted" style={{ animationDelay: "120ms" }}>
          {overall
            ? wayToNext(overall.score)
            : missing.bodyweight
              ? "Needs your bodyweight"
              : "No lifts with a level yet"}
        </span>
        {overall && (
          <Link
            href="/progress#levels"
            className="hb-hit -mr-1 inline-flex shrink-0 items-center gap-0.5 py-1 pl-2 pr-1 font-medium text-muted transition-colors hover:text-text active:text-text"
          >
            Every lift
            <ChevronRight className="size-3.5" />
          </Link>
        )}
      </div>

      {next ? (
        <p className="hb-hero-rise mt-4 max-w-[34rem] text-[15px] text-text lg:text-[17px]" style={{ animationDelay: "420ms" }}>
          {next}
        </p>
      ) : overall ? (
        <p className="hb-hero-rise mt-4 text-[15px] text-text" style={{ animationDelay: "420ms" }}>
          Every lift you train is Elite.
        </p>
      ) : missing.bodyweight ? (
        <Link
          href="/settings#bodyweight"
          className="hb-hit mt-4 inline-flex items-center gap-0.5 text-[15px] font-medium text-text"
        >
          Add your bodyweight
          <ChevronRight className="size-4" />
        </Link>
      ) : null}
      {!(compact && overall) && (
        <p className="hb-hero-rise mt-1.5 max-w-[34rem] text-[13px] text-muted" style={{ animationDelay: "480ms" }}>
          {overall
            ? lifts.length === 1
              ? `From your best set on ${lifts[0].name} this year.`
              : `From your best sets on ${lifts.length} lifts this year.`
            : missing.bodyweight
              ? "Your lifts get a level once the app knows your bodyweight."
              : "Squats, bench, deadlifts, overhead press, rows, pull-ups and dips each get a level. Log one and yours shows here."}
        </p>
      )}
    </section>
  );
}
