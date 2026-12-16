import Link from "next/link";
import { LEVEL_NAMES } from "@/lib/strength-levels";
import { bestSet, nextShort } from "@/lib/level-copy";
import type { StrengthLevels } from "@/lib/data/strength";
import type { Unit } from "@/lib/units";
import { SectionLabel } from "@/components/ui/page-header";
import { LevelTrack } from "./level-track";

/**
 * Every lift with a level, strongest first, as a ruled ledger: the lift and
 * its level, a thin track filled to it, the set it rests on and the set
 * that takes it up. A row opens that lift above. What's missing for the
 * levels to be right (bodyweight, sex) is said under it, with where to fix it.
 */
export function LevelLedger({ levels, unit }: { levels: StrengthLevels; unit: Unit }) {
  const { lifts, overall, missing, unrated } = levels;
  return (
    <section id="levels" aria-labelledby="levels-heading" className="scroll-mt-24">
      <SectionLabel
        action={overall ? <span className="text-[13px] text-muted">Overall {LEVEL_NAMES[overall.level]}</span> : null}
      >
        <span id="levels-heading">Levels</span>
      </SectionLabel>

      {lifts.length === 0 ? (
        <p className="border-y border-text/[0.12] px-1 py-4 text-[15px] leading-6 text-muted">
          {missing.bodyweight
            ? "Your lifts get a level once the app knows your bodyweight."
            : "Squats, bench, deadlifts, overhead press, rows, pull-ups and dips each get a level, Beginner to Elite, from your best set this year. Log one and it shows here."}
        </p>
      ) : (
        <ol className="divide-y divide-text/[0.08] border-y border-text/[0.12]">
          {lifts.map((lift) => {
            const next = nextShort(lift, unit);
            return (
              <li key={lift.exerciseId}>
                <Link
                  href={`/progress?exercise=${lift.exerciseId}`}
                  className="-mx-1 block rounded-lg px-2 py-3 transition-colors hover:bg-text/[0.03] active:bg-text/[0.07]"
                >
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[15px] font-medium text-text">{lift.name}</span>
                    <span className="shrink-0 text-[15px] text-text">{LEVEL_NAMES[lift.level]}</span>
                  </span>
                  <LevelTrack score={lift.score} thin className="mt-2" />
                  <span className="mt-1.5 flex items-baseline justify-between gap-3 text-[13px] text-muted">
                    <span className="tnum shrink-0">{bestSet(lift, unit)}</span>
                    <span className="tnum min-w-0 text-right">{next ?? "The top level"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      {(unrated > 0 || (missing.sex && lifts.length > 0)) && (
        <div className="mt-3 space-y-2 px-1 text-[13px] leading-5 text-muted">
          {unrated > 0 && (
            <p>
              {unrated === 1 ? "One more lift gets" : `${unrated} more lifts get`} a level once you log your bodyweight.{" "}
              <Link href="/settings#bodyweight" className="hb-hit font-medium text-text">
                Add it
              </Link>
            </p>
          )}
          {missing.sex && lifts.length > 0 && (
            <p>
              Levels use the middle of the men&apos;s and women&apos;s standards until you add your sex.{" "}
              <Link href="/settings#about-you" className="hb-hit font-medium text-text">
                Add it
              </Link>
            </p>
          )}
        </div>
      )}
    </section>
  );
}
