/**
 * Strength levels: where each lift stands, from Beginner to Elite, and the
 * next number that moves it up. They're worked out from the lifter's own
 * sets every time (never stored), so they move the moment a set is logged,
 * and the web, the widgets and the watch all read the same answer.
 *
 * Fatty's own standards. A level is a lift's estimated one-rep max against
 * a threshold set by the lifter's bodyweight, sex and age:
 *
 * - Four anchor lifts (squat, bench, deadlift, overhead press) have
 *   thresholds written as multiples of bodyweight at a reference bodyweight
 *   (80 kg for men, 62 kg for women). Away from that bodyweight they scale
 *   with bodyweight to the power 2/3, as strength does: a heavier lifter
 *   needs more kilos but a smaller multiple of their weight, a lighter one
 *   fewer kilos but a bigger multiple.
 * - Other barbell lifts are a share of an anchor (a front squat is about
 *   0.82 of a back squat), so they need no table of their own.
 * - Pull-ups and dips are counted on the whole load moved, bodyweight plus
 *   anything added, as a plain multiple of bodyweight: a heavier body is
 *   already the harder lift.
 * - Age: thresholds are full from 23 to 39. Younger and older lifters get a
 *   gentler bar, along the shape of the age coefficients lifting
 *   federations use (about 1% a year through the forties, steeper after;
 *   a few percent a year below 23).
 * - Sex: "other", or none given, uses the midpoint of the two tables.
 *
 * Only the main barbell lifts, their close variants and loaded bodyweight
 * lifts get a level: a kilo means the same thing on every barbell, while
 * dumbbells (one or both?), cables and machines differ from gym to gym, and
 * accessories (curls, shrugs, hip thrusts) have no standards worth trusting.
 * Those lifts are measured against the lifter's own best instead.
 *
 * The estimate is Epley's (weight × (1 + reps / 30)), the one the app uses
 * everywhere, with two limits so a level is never earned on a guess: only
 * straight working sets count (a drop or rest-pause set isn't a true set of
 * that many), and reps above 12 count as 12 (a set of 20 proves 12, while
 * Epley's guess from 20 runs high). The best set of the last year counts,
 * each against the bodyweight on the day it was lifted. The next level is a
 * set to lift now, so it's worked out at today's bodyweight and age. A set
 * within a hundredth of a kilo of a threshold reaches it (REACH_KG).
 */
import { ageOn } from "@/lib/age";
import type { Unit } from "@/lib/units";
import { KG_PER_LB } from "@/lib/units";

export const LEVELS = ["beginner", "novice", "intermediate", "advanced", "elite"] as const;
export type LevelKey = (typeof LEVELS)[number];

export const LEVEL_NAMES: Record<LevelKey, string> = {
  beginner: "Beginner",
  novice: "Novice",
  intermediate: "Intermediate",
  advanced: "Advanced",
  elite: "Elite",
};

/** Reps above this count as this many: past it, Epley's guess runs high. */
export const REP_CAP = 12;
/** How far back a set still counts toward a level. */
export const LEVEL_WINDOW_DAYS = 365;

/**
 * A set this close under a threshold (kg, on the estimate) reaches it.
 * Weights are kept to the hundredth of a kilo, so a target lifted exactly as
 * shown, in pounds say (90 lb is kept as 40.82 kg), can land a few
 * thousandths short, and float arithmetic can land it a hair short too.
 */
export const REACH_KG = 0.01;

type Anchor = "squat" | "bench" | "deadlift" | "press";
type Body = "pullup" | "dip";
type StandardSex = "male" | "female";

/**
 * Novice, Intermediate, Advanced and Elite, as multiples of bodyweight at
 * the reference bodyweight. Anything logged below Novice is Beginner.
 */
const ANCHORS: Record<StandardSex, Record<Anchor, readonly [number, number, number, number]>> = {
  male: {
    squat: [1.0, 1.5, 2.0, 2.6],
    bench: [0.75, 1.1, 1.5, 1.9],
    deadlift: [1.25, 1.8, 2.4, 3.0],
    press: [0.5, 0.7, 0.95, 1.2],
  },
  female: {
    squat: [0.65, 1.0, 1.45, 1.9],
    bench: [0.4, 0.6, 0.85, 1.15],
    deadlift: [0.85, 1.25, 1.75, 2.3],
    press: [0.3, 0.45, 0.6, 0.8],
  },
};

const REFERENCE_KG: Record<StandardSex, number> = { male: 80, female: 62 };

/** Whole load moved (bodyweight plus added) as a multiple of bodyweight. */
const BODY: Record<StandardSex, Record<Body, readonly [number, number, number, number]>> = {
  male: {
    pullup: [1.05, 1.3, 1.6, 1.9],
    dip: [1.1, 1.4, 1.75, 2.1],
  },
  female: {
    pullup: [0.9, 1.1, 1.3, 1.55],
    dip: [0.95, 1.2, 1.5, 1.8],
  },
};

type Standard = { anchor: Anchor; share: number } | { body: Body };

/**
 * The lifts that get a level, by their name in the shared exercise library
 * (a lifter's own custom exercise never matches, whatever it's called).
 */
export const STANDARDS: Readonly<Record<string, Standard>> = {
  "Barbell Back Squat": { anchor: "squat", share: 1 },
  "Front Squat": { anchor: "squat", share: 0.82 },
  "Barbell Bench Press": { anchor: "bench", share: 1 },
  "Incline Barbell Press": { anchor: "bench", share: 0.82 },
  "Close-Grip Bench Press": { anchor: "bench", share: 0.9 },
  Deadlift: { anchor: "deadlift", share: 1 },
  "Trap Bar Deadlift": { anchor: "deadlift", share: 1.08 },
  "Romanian Deadlift": { anchor: "deadlift", share: 0.72 },
  "Overhead Press": { anchor: "press", share: 1 },
  "Standing Military Press": { anchor: "press", share: 1 },
  "Push Press": { anchor: "press", share: 1.25 },
  "Barbell Row": { anchor: "deadlift", share: 0.5 },
  "Pendlay Row": { anchor: "deadlift", share: 0.48 },
  "Pull-Up": { body: "pullup" },
  "Chin-Up": { body: "pullup" },
  "Weighted Pull-Up": { body: "pullup" },
  "Chest Dip": { body: "dip" },
  "Weighted Dip": { body: "dip" },
};

/** The library names that get a level, for the database to filter on. */
export const LEVELED_LIFTS: readonly string[] = Object.keys(STANDARDS);

export function hasLevel(name: string): boolean {
  return Object.hasOwn(STANDARDS, name);
}

/** Counted on bodyweight plus whatever was added (pull-ups, dips). */
export function isBodyweightLift(name: string): boolean {
  return hasLevel(name) && "body" in STANDARDS[name];
}

/**
 * How much gentler the bar is at an age: 1 from 23 to 39, above 1 either
 * side. Thresholds are divided by it.
 */
export function ageFactor(age: number | null): number {
  if (age == null || !Number.isFinite(age)) return 1;
  const a = Math.min(80, Math.max(14, age));
  if (a < 23) return 1 + 0.003 * (23 - a) ** 2;
  if (a > 39) return 1 + 0.008 * (a - 39) + 0.0004 * (a - 39) ** 2;
  return 1;
}

function sexes(sex: string | null | undefined): StandardSex[] {
  if (sex === "male") return ["male"];
  if (sex === "female") return ["female"];
  return ["male", "female"];
}

function mean(xs: number[]): number {
  return xs.reduce((a, b) => a + b, 0) / xs.length;
}

/**
 * The estimated one-rep max (kg) each level starts at, Novice to Elite, for
 * this lift, bodyweight, sex and age. For pull-ups and dips it's the whole
 * load (bodyweight included). Null for a lift with no level or no usable
 * bodyweight.
 */
export function thresholds(
  name: string,
  bodyweightKg: number,
  sex: string | null | undefined,
  age: number | null,
): [number, number, number, number] | null {
  if (!hasLevel(name) || !(bodyweightKg > 0) || !Number.isFinite(bodyweightKg)) return null;
  const standard = STANDARDS[name];
  const ease = ageFactor(age);
  const out = [0, 1, 2, 3].map((i) =>
    mean(
      sexes(sex).map((s) => {
        if ("body" in standard) return BODY[s][standard.body][i] * bodyweightKg;
        const ref = REFERENCE_KG[s];
        const atRef = ANCHORS[s][standard.anchor][i] * ref;
        return standard.share * atRef * (bodyweightKg / ref) ** (2 / 3);
      }),
    ) / ease,
  );
  // A bodyweight too large to work with gives no thresholds, not Infinity.
  if (!out.every(Number.isFinite)) return null;
  return out as [number, number, number, number];
}

/**
 * A set's estimated one-rep max as levels count it: reps capped at 12, and
 * for pull-ups and dips the bodyweight added in (an assisted set, logged as
 * a negative weight, takes it off). Null for a set that can't count.
 */
export function levelMax(
  name: string,
  weightKg: number,
  reps: number,
  bodyweightKg: number | null,
): number | null {
  if (!Number.isInteger(reps) || reps < 1 || !Number.isFinite(weightKg)) return null;
  const load = isBodyweightLift(name) ? (bodyweightKg != null && bodyweightKg > 0 ? bodyweightKg + weightKg : null) : weightKg;
  if (load == null || load <= 0) return null;
  const max = load * (1 + Math.min(reps, REP_CAP) / 30);
  return Number.isFinite(max) ? max : null;
}

/**
 * Where an estimate sits as one number: the level's index plus how far it
 * is toward the next (0.5 = halfway from Intermediate to Advanced is 2.5).
 * Elite is 4 and goes no higher. A threshold is reached within REACH_KG.
 */
export function levelScore(max: number, steps: readonly number[]): number {
  if (!(max > 0) || !Number.isFinite(max)) return 0;
  const reached = (t: number) => max >= t - REACH_KG;
  if (!reached(steps[0])) return max / steps[0];
  for (let i = 0; i < steps.length - 1; i++) {
    if (!reached(steps[i + 1])) return i + 1 + Math.max(0, max - steps[i]) / (steps[i + 1] - steps[i]);
  }
  return steps.length;
}

export function levelAt(score: number): LevelKey {
  return LEVELS[Math.max(0, Math.min(LEVELS.length - 1, Math.floor(score)))];
}

/** One working set, with the lifter's bodyweight on the day (null if unknown). */
export type LevelSet = {
  exerciseId: string;
  name: string;
  weightKg: number;
  reps: number;
  /** yyyy-MM-dd */
  date: string;
  bodyweightKg: number | null;
  warmup?: boolean;
  kind?: string | null;
};

export type Lifter = {
  sex: string | null | undefined;
  birthDate?: string | null;
  birthYear?: number | null;
  /** Today's bodyweight (the latest weigh-in): the next level's target is
   *  for a set lifted now, so it's worked out at this, not the best set's. */
  bodyweightKg?: number | null;
};

export type NextLevel = {
  level: LevelKey;
  /** The estimate (kg) it starts at: whole load for pull-ups and dips. */
  max: number;
  /**
   * What reaching it takes at the reps of the lifter's best set, in kg on
   * the bar (added weight for pull-ups and dips). Null when that rep count
   * gets there at bodyweight alone: then `reps` says how many it takes.
   */
  weightKg: number | null;
  reps: number;
};

export type LiftLevel = {
  exerciseId: string;
  name: string;
  level: LevelKey;
  score: number;
  /** The set it rests on. */
  best: { weightKg: number; reps: number; date: string; bodyweightKg: number | null; max: number };
  next: NextLevel | null;
};

function ageAt(lifter: Lifter, date: string): number | null {
  if (lifter.birthDate) return ageOn(lifter.birthDate, date);
  if (lifter.birthYear) return Number(date.slice(0, 4)) - lifter.birthYear;
  return null;
}

/** yyyy-MM-dd this many days before `day`. */
export function daysBefore(day: string, days: number): string {
  const t = Date.parse(`${day}T12:00:00Z`) - days * 86_400_000;
  return new Date(t).toISOString().slice(0, 10);
}

function nextStep(name: string, steps: readonly number[], score: number, reps: number, bodyweightKg: number | null): NextLevel | null {
  const i = Math.floor(score);
  if (i >= steps.length) return null;
  const max = steps[i];
  const r = Math.min(reps, REP_CAP);
  const load = max / (1 + r / 30);
  if (isBodyweightLift(name)) {
    const bw = bodyweightKg ?? 0;
    if (load > bw) return { level: LEVELS[i + 1], max, weightKg: load - bw, reps: r };
    // Bodyweight alone gets there: how many reps it takes.
    const need = Math.max(1, Math.ceil(30 * (max / bw - 1) - 1e-9));
    return { level: LEVELS[i + 1], max, weightKg: null, reps: need };
  }
  return { level: LEVELS[i + 1], max, weightKg: load, reps: r };
}

/**
 * Every lift with a level that the lifter trained in the last year, at the
 * level of its best set. Sets without a bodyweight for pull-ups and dips,
 * warm-ups, drop and rest-pause sets, and anything older than a year are
 * left out. Strongest level first.
 */
export function liftLevels(sets: readonly LevelSet[], lifter: Lifter, today: string): LiftLevel[] {
  const since = daysBefore(today, LEVEL_WINDOW_DAYS);
  const best = new Map<string, { set: LevelSet; max: number; score: number; past: number }>();
  let latest: LevelSet | null = null;
  for (const s of sets) {
    if (!hasLevel(s.name) || s.warmup || s.kind === "drop" || s.kind === "rest_pause") continue;
    if (s.date < since || s.date > today) continue;
    const bw = s.bodyweightKg;
    if (bw == null || !(bw > 0)) continue;
    const max = levelMax(s.name, s.weightKg, s.reps, bw);
    const steps = thresholds(s.name, bw, lifter.sex, ageAt(lifter, s.date));
    if (max == null || !steps) continue;
    if (!latest || s.date > latest.date) latest = s;
    const score = levelScore(max, steps);
    // How far past Elite's start, for sets the score can't tell apart (both
    // Elite): the stronger one is the best, whichever came later.
    const past = max / steps[steps.length - 1];
    const cur = best.get(s.exerciseId);
    // Exact ties keep the later set: the newer bodyweight and date are the truer.
    if (
      !cur ||
      score > cur.score ||
      (score === cur.score && (past > cur.past || (past === cur.past && s.date > cur.set.date)))
    ) {
      best.set(s.exerciseId, { set: s, max, score, past });
    }
  }
  // Without a weigh-in to go on, the latest set's bodyweight is the nearest to today's.
  const nowBw = lifter.bodyweightKg != null && lifter.bodyweightKg > 0 ? lifter.bodyweightKg : latest?.bodyweightKg ?? null;
  const nowAge = ageAt(lifter, today);
  return [...best.values()]
    .map(({ set, max, score }) => {
      // The next level is a set to lift now: today's thresholds, at today's
      // bodyweight and age (the best set's own, without a weigh-in).
      const bw = nowBw ?? set.bodyweightKg;
      const steps = bw != null ? thresholds(set.name, bw, lifter.sex, nowAge) : null;
      return {
        exerciseId: set.exerciseId,
        name: set.name,
        level: levelAt(score),
        score,
        best: { weightKg: set.weightKg, reps: set.reps, date: set.date, bodyweightKg: set.bodyweightKg, max },
        next: steps ? nextStep(set.name, steps, score, set.reps, bw) : null,
      };
    })
    .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
}

export type OverallLevel = {
  level: LevelKey;
  /** The middle lift's score (see levelScore): where the track fills to. */
  score: number;
  /** Lifts it's drawn from. */
  lifts: number;
  /** The lift to work on next: of those at the overall level or under it
   *  (the ones that hold it there), the nearest its next level, as a share of
   *  the way still to go. Above them only once none of those can go up. */
  closest: LiftLevel | null;
};

/**
 * The lifter's level across their lifts: the middle one (the lower of the
 * two middles), so one standout lift doesn't carry it and one neglected
 * lift doesn't sink it. Null before any lift has a level.
 */
export function overallLevel(lifts: readonly LiftLevel[]): OverallLevel | null {
  if (lifts.length === 0) return null;
  // Flooring keeps order, so the middle score's level is the middle level.
  const scores = lifts.map((l) => l.score).sort((a, b) => a - b);
  const score = scores[Math.floor((scores.length - 1) / 2)];
  const level = levelAt(score);
  const at = LEVELS.indexOf(level);
  const nearest = (pool: readonly LiftLevel[]) => {
    let best: LiftLevel | null = null;
    let bestGap = Infinity;
    for (const l of pool) {
      if (!l.next) continue;
      const gap = l.next.max / l.best.max - 1;
      if (gap < bestGap) {
        best = l;
        bestGap = gap;
      }
    }
    return best;
  };
  // A lift already above the overall level going higher doesn't move it.
  const closest = nearest(lifts.filter((l) => LEVELS.indexOf(l.level) <= at)) ?? nearest(lifts);
  return { level, score, lifts: lifts.length, closest };
}

/**
 * A target weight as the lifter would load it: rounded UP to the next
 * 2.5 kg or 5 lb, so lifting it really does reach the level. In the
 * lifter's unit.
 */
export function targetLoad(kg: number, unit: Unit): number {
  if (unit === "lb") return Math.ceil(kg / KG_PER_LB / 5 - 1e-9) * 5;
  return Math.ceil(kg / 2.5 - 1e-9) * 2.5;
}

/**
 * Where each lift with a level stood before a workout, so the logger can
 * tell when a set in it moves the lift up: today's thresholds (at the
 * latest weigh-in) and the score of the lift's best set this year, null
 * for a lift not trained in it. Null without a bodyweight to go on.
 */
export type LevelBaseline = {
  bodyweightKg: number;
  lifts: Record<string, { name: string; steps: [number, number, number, number]; score: number | null }>;
};

export function levelBaseline(
  sets: readonly LevelSet[],
  lifter: Lifter,
  today: string,
  /** The workout's date: its sets are measured at the lifter's age then (and
   *  `lifter.bodyweightKg` should be their weight then), as Progress does. */
  on: string = today,
): LevelBaseline | null {
  const bw = lifter.bodyweightKg;
  if (bw == null || !(bw > 0) || !Number.isFinite(bw)) return null;
  const age = ageAt(lifter, on);
  const scores = new Map<string, number>();
  for (const l of liftLevels(sets, lifter, today)) scores.set(l.name, Math.max(scores.get(l.name) ?? 0, l.score));
  const lifts: LevelBaseline["lifts"] = {};
  for (const name of LEVELED_LIFTS) {
    const steps = thresholds(name, bw, lifter.sex, age);
    if (steps) lifts[name] = { name, steps, score: scores.get(name) ?? null };
  }
  return { bodyweightKg: bw, lifts };
}

/** A set's score against a lift's baseline thresholds; null when it can't count. */
export function setScore(
  lift: { name: string; steps: readonly number[] },
  weightKg: number,
  reps: number,
  bodyweightKg: number,
): number | null {
  const max = levelMax(lift.name, weightKg, reps, bodyweightKg);
  return max == null ? null : levelScore(max, lift.steps);
}

/**
 * The level a lift reaches when a set takes it up one or more, else null.
 * A lift with no score before (first trained this year) doesn't level up:
 * its first set is where it starts, not a step.
 */
export function levelUp(before: number | null, after: number | null): LevelKey | null {
  if (before == null || after == null) return null;
  return Math.floor(after) > Math.floor(before) ? levelAt(after) : null;
}
