import { LEVELS, LEVEL_NAMES, targetLoad, thresholds, type LevelKey } from "@/lib/strength-levels";

/** The landing's example lifter: the bench at 80 kg bodyweight, a man of 30. */
export const EXAMPLE = { lift: "Barbell Bench Press", bodyweightKg: 80, sex: "male", age: 30, reps: 5 } as const;

export type LandingRung = {
  key: LevelKey;
  name: string;
  /** 1 to 5, bottom first. */
  n: number;
  /** The weight for five that reaches this level (kg); for Beginner, the one that leaves it. */
  kg: number;
};

/**
 * The example lift's five levels, bottom first, each with the weight for
 * five that reaches it, from the same standards the app measures with
 * (strength-levels.ts): the page can't say a number the app wouldn't.
 */
export function landingLadder(): LandingRung[] {
  const steps = thresholds(EXAMPLE.lift, EXAMPLE.bodyweightKg, EXAMPLE.sex, EXAMPLE.age);
  if (!steps) throw new Error(`${EXAMPLE.lift} has no standards`);
  const forFive = (max: number) => targetLoad(max / (1 + EXAMPLE.reps / 30), "kg");
  return LEVELS.map((key, i) => ({
    key,
    name: LEVEL_NAMES[key],
    n: i + 1,
    kg: forFive(steps[Math.max(0, i - 1)]),
  }));
}

/** "77.5" */
export const kgText = (kg: number) => (Number.isInteger(kg) ? String(kg) : kg.toFixed(1));
