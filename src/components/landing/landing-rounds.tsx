import { ScrollFloat } from "@/components/reactbits/scroll-float";
import { ScrollStack, ScrollStackItem } from "@/components/reactbits/scroll-stack";
import { LevelTrack } from "@/components/levels/level-track";
import { LEVEL_NAMES, levelAt, levelMax, levelScore, targetLoad, thresholds } from "@/lib/strength-levels";
import { EXAMPLE, kgText } from "./landing-standards";

/**
 * What using Fatty is, as three cards in the order a lifter meets them,
 * dealt as a deck: each card pins as it arrives and the one before settles
 * back under it (ScrollStack). Each shows the thing itself as the app draws
 * it (a lift on the bar, the lifts' levels, the streak), as an example,
 * beside a plain sentence about what it does.
 */

const SETS = [
  { n: 1, set: "70 kg × 12", last: "67.5 × 12" },
  { n: 2, set: "70 kg × 11", last: "67.5 × 11" },
  { n: 3, set: "70 kg × 11", last: "67.5 × 10" },
];

/**
 * The example lifter's levels, as Progress lists them: each lift's best set,
 * scored by the app's own standards (80 kg bodyweight), and the set that
 * takes it up next.
 */
const LIFTS = [
  { name: "Barbell Bench Press", kg: 85, reps: 5 },
  { name: "Barbell Back Squat", kg: 100, reps: 5 },
  { name: "Deadlift", kg: 150, reps: 5 },
].map((l) => {
  const steps = thresholds(l.name, EXAMPLE.bodyweightKg, EXAMPLE.sex, EXAMPLE.age)!;
  const score = levelScore(levelMax(l.name, l.kg, l.reps, EXAMPLE.bodyweightKg)!, steps);
  const at = Math.floor(score);
  const next = at < 4 ? targetLoad(steps[at] / (1 + l.reps / 30), "kg") : null;
  const nextName = at < 4 ? LEVEL_NAMES[levelAt(at + 1)] : null;
  return { ...l, score, level: LEVEL_NAMES[levelAt(score)], next: next && `${kgText(next)} kg × ${l.reps} for ${nextName}` };
});
const OVERALL = [...LIFTS].sort((a, b) => a.score - b.score)[1];

/** Twelve weeks on a four-day plan, this week under way. */
const WEEKS = [4, 4, 3, 4, 4, 4, 4, 4, 4, 4, 4, 2];
const STREAK = 8;

function Round({
  n,
  title,
  line,
  children,
}: {
  n: number;
  title: string;
  line: string;
  children: React.ReactNode;
}) {
  return (
    <div className="cy-frame grid grid-cols-1 gap-5 p-5 [--cut:18px] sm:gap-8 sm:p-8 lg:min-h-[min(36rem,78svh)] lg:grid-cols-12 lg:items-center lg:gap-12 lg:p-14 lg:[--cut:28px]">
      <div className="lg:col-span-5">
        <div className="flex items-end gap-4 lg:block">
          <p aria-hidden className="lp-outline tnum font-display text-[3.25rem] leading-[0.8] lg:text-[7rem]">
            {n}
          </p>
          <h3 className="text-[26px] font-bold uppercase leading-[1.05] tracking-[-0.005em] text-text lg:mt-5 lg:text-[44px]">{title}</h3>
        </div>
        <p className="mt-3 max-w-sm text-[15px] leading-[1.5] text-text/70 sm:text-[16px] lg:text-[18px]">{line}</p>
      </div>
      <div className="lg:col-span-7">{children}</div>
    </div>
  );
}

export function LandingRounds() {
  return (
    <section aria-label="What it keeps" className="px-3 pb-[12svh] pt-[6svh] sm:px-6 lg:px-10 xl:px-14">
      <div className="px-2 sm:px-2 lg:px-4">
        <ScrollFloat
          as="h2"
          text="On the record."
          className="text-[clamp(2.75rem,14vw,4.25rem)] font-bold uppercase leading-[0.92] text-text lg:text-[clamp(4.5rem,6.6vw,7.5rem)]"
        />
      </div>

      <ScrollStack className="mt-10 lg:mt-16">
        <ScrollStackItem>
          <Round
            n={1}
            title="Log the work"
            line="Big targets for a sweaty thumb, last time's numbers beside today's, and a line only when the numbers earn one."
          >
            {/* The exercise on the bar, as the logger draws it: in a targeting frame. */}
            <div className="cy-frame relative p-4 [--cut:12px] [--frame-fill:var(--color-bg)] [--frame:rgb(var(--signal-rgb)/0.22)] sm:p-5 lg:p-7">
              <span aria-hidden className="cy-brackets pointer-events-none absolute inset-2 [--frame:rgb(var(--signal-rgb)/0.6)]" />
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[20px] font-bold uppercase text-text lg:text-[24px]">Lat Pulldown</p>
                <p className="tnum text-[13px] text-muted">3 of 4 sets</p>
              </div>
              <ol className="mt-4 divide-y divide-signal/[0.12] border-y border-signal/25">
                {SETS.map((s) => (
                  <li key={s.n} className="flex items-baseline gap-3 px-1 py-2.5 text-[15px] lg:py-3 lg:text-[16px]">
                    <span className="tnum w-5 shrink-0 text-muted">{s.n}</span>
                    <span className="tnum flex-1 text-text">{s.set}</span>
                    <span className="tnum shrink-0 text-[13px] text-muted">last {s.last}</span>
                  </li>
                ))}
              </ol>
              <p className="mt-4 px-1 text-[15px] leading-5 text-accent-ink">11 reps at 70 kg on Lat Pulldown beats your best.</p>
            </div>
          </Round>
        </ScrollStackItem>

        <ScrollStackItem>
          <Round
            n={2}
            title="See your level"
            line="Each lift's best set in the last year, against the standards for your bodyweight, age and sex. The next level is a set to lift."
          >
            {/* The levels, as Progress lists them. */}
            <div className="cy-frame p-4 [--cut:12px] [--frame-fill:var(--color-bg)] [--frame:rgb(var(--signal-rgb)/0.22)] sm:p-5 lg:p-7">
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[20px] font-bold uppercase text-text lg:text-[24px]">Levels</p>
                <p className="text-[13px] text-muted">Overall {OVERALL.level}</p>
              </div>
              <ol className="mt-4 divide-y divide-signal/[0.12] border-y border-signal/25">
                {LIFTS.map((l) => (
                  <li key={l.name} className="px-1 py-3 lg:py-3.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="min-w-0 truncate text-[15px] text-text lg:text-[16px]">{l.name}</span>
                      <span className="shrink-0 text-[14px] font-semibold text-text">{l.level}</span>
                    </div>
                    <LevelTrack score={l.score} thin className="mt-2" />
                    <div className="tnum mt-2 flex items-baseline justify-between gap-3 text-[13px] text-muted">
                      <span>
                        {l.kg} kg × {l.reps}
                      </span>
                      <span className="truncate">{l.next ?? "The top level"}</span>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </Round>
        </ScrollStackItem>

        <ScrollStackItem>
          <Round
            n={3}
            title="Keep showing up"
            line="Weeks in a row on your plan, and how many workouts each one had. Miss a week and the count starts again."
          >
            <div className="cy-frame p-4 [--cut:12px] [--frame-fill:var(--color-bg)] [--frame:rgb(var(--signal-rgb)/0.22)] sm:p-5 lg:p-7">
              <p className="flex items-baseline gap-3">
                <span className="tnum font-display text-[4rem] leading-none text-text lg:text-[5.5rem]">{STREAK}</span>
                <span className="text-[15px] text-muted lg:text-[17px]">weeks in a row on plan</span>
              </p>
              {/* Workouts a week against a four-day plan, the last twelve weeks. */}
              <div aria-hidden className="mt-6 flex h-24 items-end gap-1.5 border-b border-signal/25 lg:h-32 lg:gap-2">
                {WEEKS.map((w, i) => (
                  <span
                    key={i}
                    className={i === WEEKS.length - 1 ? "flex-1 rounded-t-[1px] bg-signal/35" : "flex-1 rounded-t-[1px] bg-signal/85"}
                    style={{ height: `${(w / 4) * 100}%` }}
                  />
                ))}
              </div>
              <p className="tnum mt-3 flex justify-between text-[13px] text-muted">
                <span>12 weeks ago</span>
                <span>This week, 2 of 4</span>
              </p>
            </div>
          </Round>
        </ScrollStackItem>
      </ScrollStack>
    </section>
  );
}
