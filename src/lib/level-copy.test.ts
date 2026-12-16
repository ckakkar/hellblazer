import { describe, expect, it } from "vitest";
import { bestSet, nextLevelLine, nextShort, targetSet, wayToNext } from "./level-copy";
import { liftLevels, type LevelSet } from "./strength-levels";

const man = { sex: "male" as const, birthDate: "1996-05-01" };
const lift = (over: Partial<LevelSet>) =>
  liftLevels(
    [{ exerciseId: "x", name: "Barbell Bench Press", weightKg: 80, reps: 5, date: "2026-12-01", bodyweightKg: 80, ...over }],
    man,
    "2026-12-16",
  )[0];

describe("nextLevelLine", () => {
  it("names the set that reaches the next level, rounded up to load", () => {
    expect(nextLevelLine(lift({}), "kg")).toBe("105 kg × 5 on Barbell Bench Press makes it Advanced.");
    // 102.86 kg is 226.8 lb: the next 5 lb up.
    expect(nextLevelLine(lift({}), "lb")).toBe("230 lb × 5 on Barbell Bench Press makes it Advanced.");
  });

  it("says added weight for a pull-up or dip", () => {
    const pull = lift({ name: "Pull-Up", weightKg: 0, reps: 15 });
    expect(targetSet(pull, "kg")).toBe("+12.5 kg × 12");
    expect(nextLevelLine(pull, "kg")).toBe("+12.5 kg × 12 on Pull-Up makes it Advanced.");
  });

  it("counts reps when bodyweight alone gets there", () => {
    expect(nextLevelLine(lift({ name: "Pull-Up", weightKg: -10, reps: 5 }), "kg")).toBe(
      "2 reps at bodyweight on Pull-Up make it Novice.",
    );
  });

  it("is null at Elite", () => {
    expect(nextLevelLine(lift({ weightKg: 200, reps: 1 }), "kg")).toBeNull();
  });
});

describe("wayToNext", () => {
  it("says how far through the level", () => {
    expect(wayToNext(2.4)).toBe("40% of the way to Advanced");
    expect(wayToNext(0)).toBe("0% of the way to Novice");
    expect(wayToNext(3.999)).toBe("99% of the way to Elite");
    expect(wayToNext(4)).toBe("The top level");
  });
});

describe("bestSet and nextShort", () => {
  it("write a barbell set as it was lifted, and the next one in short", () => {
    expect(bestSet(lift({}), "kg")).toBe("80 kg × 5");
    expect(bestSet(lift({}), "lb")).toBe("176.5 lb × 5");
    expect(nextShort(lift({}), "kg")).toBe("105 kg × 5 for Advanced");
  });

  it("write a pull-up by what was added, or taken off", () => {
    expect(bestSet(lift({ name: "Pull-Up", weightKg: 0, reps: 8 }), "kg")).toBe("Bodyweight × 8");
    expect(bestSet(lift({ name: "Weighted Pull-Up", weightKg: 10, reps: 5 }), "kg")).toBe("+10 kg × 5");
    expect(bestSet(lift({ name: "Pull-Up", weightKg: -10, reps: 5 }), "kg")).toBe("−10 kg × 5");
    expect(nextShort(lift({ name: "Pull-Up", weightKg: -10, reps: 5 }), "kg")).toBe("2 reps for Novice");
  });

  it("say nothing next at Elite", () => {
    expect(nextShort(lift({ weightKg: 300, reps: 1 }), "kg")).toBeNull();
  });
});
