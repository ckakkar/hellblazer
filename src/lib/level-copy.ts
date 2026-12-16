/**
 * Strength levels in words: the one line that says what the next level
 * takes, as a set the lifter can go and do. Said from the numbers, like
 * the logger's coach line, never as a slogan.
 */
import { LEVEL_NAMES, LEVELS, isBodyweightLift, targetLoad, type LevelKey, type LiftLevel, type OverallLevel } from "@/lib/strength-levels";
import { toDisplayWeight, trimNum, type Unit } from "@/lib/units";

/** "105 kg × 5", "+12.5 kg × 12", or null when bodyweight alone does it. */
export function targetSet(lift: LiftLevel, unit: Unit): string | null {
  const next = lift.next;
  if (!next || next.weightKg == null) return null;
  const load = trimNum(targetLoad(next.weightKg, unit));
  // A pull-up or dip's target is weight added to the body; a barbell's is the bar.
  return `${isBodyweightLift(lift.name) ? "+" : ""}${load} ${unit} × ${next.reps}`;
}

/**
 * "105 kg × 5 on Barbell Bench Press makes it Advanced." For a pull-up or
 * dip that bodyweight alone can reach: "2 reps at bodyweight on Pull-Up
 * make it Novice." Null at Elite.
 */
export function nextLevelLine(lift: LiftLevel, unit: Unit): string | null {
  const next = lift.next;
  if (!next) return null;
  const level = LEVEL_NAMES[next.level];
  const set = targetSet(lift, unit);
  if (set) return `${set} on ${lift.name} makes it ${level}.`;
  const reps = next.reps === 1 ? "1 rep" : `${next.reps} reps`;
  return `${reps} at bodyweight on ${lift.name} ${next.reps === 1 ? "makes" : "make"} it ${level}.`;
}

/** "40% of the way to Advanced", or "The top level" at Elite. */
export function wayToNext(score: number): string {
  const i = Math.floor(score);
  if (i >= LEVELS.length - 1) return "The top level";
  // Floored (99.9% never reads as 100%), past float noise (2.4 − 2 is 0.3999…).
  const pct = Math.floor((score - i) * 100 + 1e-9);
  return `${pct}% of the way to ${LEVEL_NAMES[LEVELS[i + 1] as LevelKey]}`;
}

/**
 * The set a lift's level rests on, as a lifter writes it: "100 kg × 5";
 * for a pull-up or dip what was added, "+10 kg × 5", or "Bodyweight × 8".
 */
export function bestSet(lift: LiftLevel, unit: Unit): string {
  const { weightKg, reps } = lift.best;
  if (isBodyweightLift(lift.name)) {
    if (weightKg === 0) return `Bodyweight × ${reps}`;
    const shown = trimNum(toDisplayWeight(Math.abs(weightKg), unit));
    return `${weightKg > 0 ? "+" : "−"}${shown} ${unit} × ${reps}`;
  }
  return `${trimNum(toDisplayWeight(weightKg, unit))} ${unit} × ${reps}`;
}

/** The next level in a few words: "105 kg × 4 for Advanced", "2 reps for Novice". Null at Elite. */
export function nextShort(lift: LiftLevel, unit: Unit): string | null {
  const next = lift.next;
  if (!next) return null;
  const level = LEVEL_NAMES[next.level];
  const set = targetSet(lift, unit);
  if (set) return `${set} for ${level}`;
  return `${next.reps === 1 ? "1 rep" : `${next.reps} reps`} for ${level}`;
}

/** The overall level as the widgets read it (WidgetSnapshot.level), or null. */
export function snapshotLevel(overall: OverallLevel | null, unit: Unit) {
  if (!overall) return null;
  const nextKey = LEVELS[LEVELS.indexOf(overall.level) + 1];
  const target = overall.closest ? nextShort(overall.closest, unit) : null;
  return {
    key: overall.level,
    name: LEVEL_NAMES[overall.level],
    score: overall.score,
    next: nextKey ? LEVEL_NAMES[nextKey] : null,
    lifts: overall.lifts,
    focus: overall.closest && target ? { name: overall.closest.name, target } : null,
  };
}
