import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  LEVELS, LEVELED_LIFTS, ageFactor, daysBefore, hasLevel, isBodyweightLift, levelAt,
  levelMax, levelScore, liftLevels, overallLevel, targetLoad, thresholds,
  type LevelSet, type Lifter,
} from "@/lib/strength-levels";
import { fromDisplayWeight, lbToKg } from "@/lib/units";

// The Fatty 3 levels gate (B1, by QA): the engine's probes, kept so the
// fixes stay fixed. A case decided differently from QA's expectation is
// rewritten to the decision (said where).

const today = "2026-12-16";
const adult: Lifter = { sex: "male", birthDate: "1996-12-16" };
const bench = "Barbell Bench Press";
const standardSet = (overrides: Partial<LevelSet> = {}): LevelSet => ({
  exerciseId: "bench", name: bench, date: today, weightKg: 60, reps: 5, bodyweightKg: 80,
  ...overrides,
});
const library = [...readFileSync("supabase/seed.sql", "utf8")
  .matchAll(/^\s*\('([^']+)'\s*,\s*'[^']+'\s*,\s*'[^']+'\s*,\s*'[^']+'\s*,\s*'([^']+)'\s*,/gm)]
  .map(([, name, equipment]) => ({ name, equipment }));

describe("shared library coverage", () => {
  // Decided against QA's expectation (a level for every barbell lift): levels
  // are for lifts with standards worth trusting, the main lifts and their
  // close variants. The rest (curls, shrugs, hip thrusts, skull crushers…)
  // stay untouched by levels. What has to hold is the other way round: every
  // lift with a level is a barbell lift in the library, or a bodyweight one
  // counted on bodyweight.
  it("F3-B1-01 gives levels only to library lifts of the kind their standard is for", () => {
    const byName = new Map(library.map(({ name, equipment }) => [name, equipment]));
    for (const name of LEVELED_LIFTS) {
      expect([name, byName.get(name)]).toEqual([name, isBodyweightLift(name) ? "bodyweight" : "barbell"]);
    }
  });

  it("F3-B1-02 does not rate a seeded dumbbell movement using a barbell standard", () => {
    const dumbbells = library.filter(({ equipment }) => equipment === "dumbbell");
    expect(dumbbells.length).toBeGreaterThan(20);
    expect(dumbbells.filter(({ name }) => hasLevel(name)).map(({ name }) => name)).toEqual([]);
  });

  it("matches each seeded loaded pull-up and dip to its bodyweight standard", () => {
    const loaded = library.filter(({ name, equipment }) => equipment === "bodyweight" && name.startsWith("Weighted "));
    expect(loaded.map(({ name }) => name).sort()).toEqual(["Weighted Dip", "Weighted Pull-Up"]);
    expect(loaded.every(({ name }) => isBodyweightLift(name))).toBe(true);
  });
});

describe("threshold and target invariants", () => {
  it("F3-B1-03 awards Novice on an exact 69.657 kg pull-up estimate", () => {
    // At a bodyweight of 66.34, 67.41 × 31/30 and 66.34 × 1.05 both equal 69.657.
    const [lift] = liftLevels([standardSet({
      exerciseId: "pull-up", name: "Weighted Pull-Up", bodyweightKg: 66.34, weightKg: 1.07, reps: 1,
    })], adult, today);
    expect(lift.best.max).toBeCloseTo(69.657, 11);
    expect(lift.level).toBe("novice");
  });

  it("F3-B1-04 reaches the advertised level when the lb target is logged and round-tripped through kg storage", () => {
    const performance = standardSet({ bodyweightKg: 69.12, weightKg: 40, reps: 10 });
    const [lift] = liftLevels([performance], adult, today);
    const goal = lift.next!;
    const targetLb = targetLoad(goal.weightKg!, "lb");
    expect(levelMax(bench, lbToKg(targetLb), goal.reps, performance.bodyweightKg)).toBeGreaterThanOrEqual(goal.max);
    const logged = standardSet({ ...performance, weightKg: fromDisplayWeight(targetLb, "lb"), reps: goal.reps });
    expect(liftLevels([performance, logged], adult, today)[0].level).toBe(goal.level);
  });

  it("F3-B1-05 produces an achievable next level after the lifter's newer bodyweight changes", () => {
    const old = standardSet({ date: "2026-06-01", bodyweightKg: 60, weightKg: 50 });
    const recent = standardSet({ date: "2026-12-15", bodyweightKg: 100, weightKg: 60 });
    const [lift] = liftLevels([old, recent], adult, today);
    expect(lift.best.date).toBe(old.date);
    const goal = lift.next!;
    const logged = standardSet({ bodyweightKg: 100, weightKg: targetLoad(goal.weightKg!, "kg"), reps: goal.reps });
    const rerated = liftLevels([old, recent, logged], adult, today);
    expect(rerated[0].level).toBe(goal.level);
  });

  it("F3-B1-06 retains the strongest valid Elite performance when a weaker one is logged later", () => {
    const strongest = standardSet({ date: "2026-11-30", weightKg: 200, reps: 1 });
    const later = standardSet({ weightKg: 150, reps: 1 });
    const [lift] = liftLevels([strongest, later], adult, today);
    expect(lift.level).toBe("elite");
    expect(lift.best).toMatchObject({ weightKg: 200, date: strongest.date });
  });

  it("F3-B1-08 yields no threshold for every unsupported exercise name", () => {
    for (const name of ["Leg Press", "toString", "constructor"]) {
      expect(hasLevel(name)).toBe(false);
      expect(thresholds(name, 80, "male", null)).toBeNull();
    }
  });

  it("F3-B1-09 rejects a bodyweight that would overflow instead of awarding Elite", () => {
    const sets = [standardSet({ name: "Pull-Up", weightKg: 0, bodyweightKg: Number.MAX_VALUE, reps: 12 })];
    expect(liftLevels(sets, adult, today)).toEqual([]);
  });

  it("keeps scores monotone with weight and reps and never raises an anchor's score for higher bodyweight", () => {
    const ages = [14, 20, 22, 23, 39, 40, 65, 80, null];
    const bodyweights = [36, 62, 80, 120, 250, 999];
    const sexes = ["male", "female", "other", null, "unspecified"];
    const reps = [1, 3, 6, 12, 13, 50];
    let cases = 0;
    const problems: string[] = [];
    for (const name of LEVELED_LIFTS) {
      for (const age of ages) for (const sex of sexes) {
        let preceding = Infinity;
        for (const bw of bodyweights) {
          const steps = thresholds(name, bw, sex, age)!;
          const base = levelScore(levelMax(name, 35, 5, bw)!, steps);
          if (!isBodyweightLift(name) && base > preceding) problems.push(`${name} bodyweight ${bw}`);
          if (!steps.every((step, i) => Number.isFinite(step) && (i === 0 || step > steps[i - 1]))) {
            problems.push(`${name} thresholds ${JSON.stringify(steps)}`);
          }
          preceding = base;
          for (const rep of reps) {
            const max = levelMax(name, 35, rep, bw)!;
            const score = levelScore(max, steps);
            if (levelScore(levelMax(name, 36, rep, bw)!, steps) < score) problems.push(`${name} weight at ${rep}`);
            if (levelScore(levelMax(name, 35, rep + 1, bw)!, steps) < score) problems.push(`${name} reps at ${rep}`);
            if (rep >= 12 && max !== levelMax(name, 35, 12, bw)) problems.push(`${name} cap at ${rep}`);
            cases++;
          }
        }
      }
    }
    expect(cases).toBe(LEVELED_LIFTS.length * 1620);
    expect(problems).toEqual([]);
  });

  it("checks rounded targets under stable demographics across configured lifts", () => {
    const misses: string[] = [];
    let checked = 0;
    for (const name of LEVELED_LIFTS) {
      for (const sex of ["male", "female", null]) for (const bodyweightKg of [48.25, 62, 80, 112.3, 180]) {
        for (const weightKg of [0, 7.5, 35, 60, 100, 150]) for (const reps of [1, 5, 12, 13]) {
          const set = standardSet({ name, bodyweightKg, weightKg, reps });
          const [lift] = liftLevels([set], { ...adult, sex }, today);
          if (!lift?.next) continue;
          const goal = lift.next;
          for (const unit of ["kg", "lb"] as const) {
            const displayed = goal.weightKg === null ? 0 : targetLoad(goal.weightKg, unit);
            const load = unit === "lb" ? lbToKg(displayed) : displayed;
            const lifted = levelMax(name, load, goal.reps, bodyweightKg);
            if (lifted === null || lifted + 1e-10 < goal.max || goal.reps > 12) {
              misses.push(JSON.stringify({ name, sex, bodyweightKg, weightKg, reps, unit, goal, displayed, lifted }));
            }
            checked++;
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(5_000);
    expect(misses).toEqual([]);
  });
});

describe("dates, demographic edges, accepted loads, and overall level", () => {
  it("keeps the documented rolling cutoff inclusive and excludes dates outside it", () => {
    const sets = [standardSet({ weightKg: 230, date: daysBefore(today, 366) }),
      standardSet({ weightKg: 100, date: daysBefore(today, 365) }),
      standardSet({ weightKg: 230, date: "2026-12-17" })];
    expect(liftLevels(sets, adult, today)[0].best).toMatchObject({ date: "2025-12-16", weightKg: 100 });
    expect(daysBefore("2024-03-01", 1)).toBe("2024-02-29");
  });

  it("uses March 1 in a non-leap year for a February 29 birthday, and honors a birth year alone", () => {
    const feb28 = standardSet({ date: "2026-02-28", weightKg: 46 });
    const mar1 = standardSet({ date: "2026-03-01", weightKg: 46 });
    const dated = { sex: "male", birthDate: "2008-02-29" };
    const fallback = { sex: "male", birthYear: 2008 };
    const [before] = liftLevels([feb28], dated, today);
    const [after] = liftLevels([mar1], dated, today);
    expect(before.score).toBeGreaterThan(after.score);
    expect(after.score).toBe(liftLevels([feb28], fallback, today)[0].score);
    expect(ageFactor(22)).toBeGreaterThan(ageFactor(23));
    expect(ageFactor(39)).toBeLessThan(ageFactor(40));
    expect(ageFactor(null)).toBe(1);
  });

  it("uses the same midpoint for unspecified, other and unexpected sex values", () => {
    const left = thresholds(bench, 84, "male", 32)!;
    const right = thresholds(bench, 84, "female", 32)!;
    const midpoint = left.map((x, i) => (x + right[i]) / 2);
    for (const sex of [null, undefined, "other", "", "Female", "unexpected"]) {
      expect(thresholds(bench, 84, sex, 32)).toEqual(midpoint);
    }
  });

  it("handles zero, nonfinite values, and assistance greater than whole load", () => {
    expect(levelMax(bench, 0, 5, 80)).toBeNull();
    expect(levelMax(bench, Number.NaN, 5, 80)).toBeNull();
    expect(levelMax("Pull-Up", 0, 5, 80)).toBeCloseTo(93.33333);
    expect(levelMax("Pull-Up", -20, 5, 80)).toBe(70);
    expect(levelMax("Pull-Up", -80, 5, 80)).toBeNull();
    for (const mass of [0, Number.NaN, Infinity]) expect(thresholds(bench, mass, "male", 30)).toBeNull();
  });

  it("uses the lower median of ranked scores and selects the newer genuinely tied set", () => {
    const rows = [standardSet(), standardSet({ exerciseId: "p", name: "Overhead Press", weightKg: 30 }),
      standardSet({ exerciseId: "d", name: "Deadlift", weightKg: 120 }),
      standardSet({ exerciseId: "s", name: "Barbell Back Squat", weightKg: 160 })];
    const lifts = liftLevels(rows, adult, today);
    const sorted = lifts.map(({ score }) => score).sort((a, b) => a - b);
    expect(overallLevel([...lifts].reverse())?.level).toBe(levelAt(sorted[1]));
    expect(LEVELS).toContain(overallLevel(lifts)?.level);
    const old = standardSet({ date: "2026-12-15" });
    expect(liftLevels([old, standardSet()], adult, today)[0].best.date).toBe(today);
  });
});
