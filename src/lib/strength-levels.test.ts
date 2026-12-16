import { describe, expect, it } from "vitest";
import {
  ageFactor,
  daysBefore,
  hasLevel,
  LEVELED_LIFTS,
  levelAt,
  levelBaseline,
  levelMax,
  levelScore,
  levelUp,
  liftLevels,
  overallLevel,
  setScore,
  targetLoad,
  thresholds,
  type LevelSet,
} from "./strength-levels";

const TODAY = "2026-12-16";
const man = { sex: "male", birthDate: "1996-05-01" }; // 30
const set = (over: Partial<LevelSet>): LevelSet => ({
  exerciseId: "bench",
  name: "Barbell Bench Press",
  weightKg: 80,
  reps: 5,
  date: "2026-12-01",
  bodyweightKg: 80,
  ...over,
});

describe("thresholds", () => {
  it("are the table's multiples at the reference bodyweight", () => {
    expect(thresholds("Barbell Back Squat", 80, "male", 30)).toEqual([80, 120, 160, 208]);
    const f = thresholds("Barbell Bench Press", 62, "female", 30)!;
    expect(f.map((x) => Math.round(x * 100) / 100)).toEqual([24.8, 37.2, 52.7, 71.3]);
  });

  it("ask a heavier lifter for more kilos but a smaller multiple", () => {
    const light = thresholds("Deadlift", 60, "male", 30)!;
    const ref = thresholds("Deadlift", 80, "male", 30)!;
    const heavy = thresholds("Deadlift", 120, "male", 30)!;
    for (let i = 0; i < 4; i++) {
      expect(light[i]).toBeLessThan(ref[i]);
      expect(heavy[i]).toBeGreaterThan(ref[i]);
      expect(light[i] / 60).toBeGreaterThan(ref[i] / 80);
      expect(heavy[i] / 120).toBeLessThan(ref[i] / 80);
    }
  });

  it("take derived lifts as a share of their anchor", () => {
    const squat = thresholds("Barbell Back Squat", 90, "male", 30)!;
    const front = thresholds("Front Squat", 90, "male", 30)!;
    front.forEach((x, i) => expect(x).toBeCloseTo(squat[i] * 0.82, 9));
  });

  it("count pull-ups and dips as plain multiples of bodyweight", () => {
    expect(thresholds("Pull-Up", 100, "male", 30)).toEqual([105, 130, 160, 190]);
    expect(thresholds("Weighted Dip", 50, "female", 30)).toEqual([47.5, 60, 75, 90]);
  });

  it("use the midpoint of both tables for other or no sex", () => {
    const m = thresholds("Barbell Back Squat", 70, "male", 30)!;
    const f = thresholds("Barbell Back Squat", 70, "female", 30)!;
    for (const sex of ["other", null, undefined, ""]) {
      const mid = thresholds("Barbell Back Squat", 70, sex, 30)!;
      mid.forEach((x, i) => expect(x).toBeCloseTo((m[i] + f[i]) / 2, 9));
    }
  });

  it("go up level by level for every lift, sex and bodyweight", () => {
    for (const name of ["Barbell Back Squat", "Pendlay Row", "Chin-Up", "Push Press", "Romanian Deadlift"]) {
      for (const sex of ["male", "female", null]) {
        for (const bw of [40, 62, 80, 150]) {
          const t = thresholds(name, bw, sex, 30)!;
          for (let i = 1; i < 4; i++) expect(t[i]).toBeGreaterThan(t[i - 1]);
        }
      }
    }
  });

  it("are null for a lift without a level, or no usable bodyweight", () => {
    expect(thresholds("Dumbbell Bench Press", 80, "male", 30)).toBeNull();
    expect(thresholds("Leg Press", 80, "male", 30)).toBeNull();
    expect(thresholds("Barbell Back Squat", 0, "male", 30)).toBeNull();
    expect(thresholds("Barbell Back Squat", -5, "male", 30)).toBeNull();
    expect(thresholds("Barbell Back Squat", Number.NaN, "male", 30)).toBeNull();
    expect(thresholds("Barbell Back Squat", Infinity, "male", 30)).toBeNull();
  });

  it("only match the shared library's exact names", () => {
    expect(hasLevel("Deadlift")).toBe(true);
    expect(hasLevel("deadlift")).toBe(false);
    expect(hasLevel("toString")).toBe(false);
    expect(hasLevel("constructor")).toBe(false);
  });
});

describe("ageFactor", () => {
  it("is 1 from 23 to 39 and for an unknown age", () => {
    for (const a of [23, 30, 39, null]) expect(ageFactor(a)).toBe(1);
    expect(ageFactor(Number.NaN)).toBe(1);
  });

  it("eases the bar either side, more the further out, within limits", () => {
    expect(ageFactor(50)).toBeCloseTo(1.1364, 4);
    expect(ageFactor(60)).toBeCloseTo(1.3444, 4);
    expect(ageFactor(16)).toBeCloseTo(1.147, 4);
    expect(ageFactor(45)).toBeLessThan(ageFactor(55));
    expect(ageFactor(20)).toBeLessThan(ageFactor(15));
    expect(ageFactor(95)).toBe(ageFactor(80));
    expect(ageFactor(10)).toBe(ageFactor(14));
  });

  it("lowers thresholds for older lifters", () => {
    const at30 = thresholds("Deadlift", 80, "male", 30)!;
    const at55 = thresholds("Deadlift", 80, "male", 55)!;
    at55.forEach((x, i) => expect(x).toBeLessThan(at30[i]));
  });
});

describe("levelMax", () => {
  it("is Epley with reps over 12 counted as 12", () => {
    expect(levelMax("Barbell Back Squat", 100, 5, 80)).toBeCloseTo(116.667, 3);
    expect(levelMax("Barbell Back Squat", 100, 12, 80)).toBeCloseTo(140, 9);
    expect(levelMax("Barbell Back Squat", 100, 20, 80)).toBeCloseTo(140, 9);
  });

  it("adds bodyweight for pull-ups and dips, and takes assistance off", () => {
    expect(levelMax("Pull-Up", 0, 10, 80)).toBeCloseTo(106.667, 3);
    expect(levelMax("Weighted Pull-Up", 20, 5, 80)).toBeCloseTo(116.667, 3);
    expect(levelMax("Pull-Up", -20, 6, 80)).toBeCloseTo(72, 9);
    expect(levelMax("Pull-Up", -90, 6, 80)).toBeNull();
    expect(levelMax("Pull-Up", 0, 10, null)).toBeNull();
  });

  it("is null for a set that can't count", () => {
    expect(levelMax("Deadlift", 100, 0, 80)).toBeNull();
    expect(levelMax("Deadlift", 100, 2.5, 80)).toBeNull();
    expect(levelMax("Deadlift", 0, 5, 80)).toBeNull();
    expect(levelMax("Deadlift", Number.NaN, 5, 80)).toBeNull();
  });
});

describe("levelScore and levelAt", () => {
  const steps = [100, 200, 300, 400];
  it("place an estimate between the thresholds", () => {
    expect(levelScore(50, steps)).toBe(0.5);
    expect(levelScore(100, steps)).toBe(1);
    expect(levelScore(250, steps)).toBe(2.5);
    expect(levelScore(399.98, steps)).toBeLessThan(4);
    // Within a hundredth of a kilo reaches it (REACH_KG): kept weights and
    // float arithmetic can land that far short of a target lifted as shown.
    expect(levelScore(399.99, steps)).toBe(4);
    expect(levelScore(400, steps)).toBe(4);
    expect(levelScore(99.995, steps)).toBe(1);
    expect(levelScore(9000, steps)).toBe(4);
    expect(levelScore(0, steps)).toBe(0);
    expect(levelScore(-3, steps)).toBe(0);
  });

  it("names the level a score is in", () => {
    expect(levelAt(0)).toBe("beginner");
    expect(levelAt(0.99)).toBe("beginner");
    expect(levelAt(1)).toBe("novice");
    expect(levelAt(2.5)).toBe("intermediate");
    expect(levelAt(3.999)).toBe("advanced");
    expect(levelAt(4)).toBe("elite");
    expect(levelAt(-1)).toBe("beginner");
    expect(levelAt(99)).toBe("elite");
  });
});

describe("liftLevels", () => {
  it("rates a lift by its best set and says what the next level takes", () => {
    // 80 kg man, bench thresholds 60 / 88 / 120 / 152; 80 × 5 ≈ 93.3: Intermediate.
    const [bench] = liftLevels([set({}), set({ weightKg: 70, reps: 5, date: "2026-11-01" })], man, TODAY);
    expect(bench.level).toBe("intermediate");
    expect(bench.best).toMatchObject({ weightKg: 80, reps: 5, date: "2026-12-01" });
    expect(bench.next).toMatchObject({ level: "advanced", max: 120, reps: 5 });
    expect(bench.next!.weightKg).toBeCloseTo(102.857, 3);
    expect(targetLoad(bench.next!.weightKg!, "kg")).toBe(105);
  });

  it("leaves out warm-ups, drop and rest-pause sets, and other lifts", () => {
    const sets = [
      set({ weightKg: 140, warmup: true }),
      set({ weightKg: 140, kind: "drop" }),
      set({ weightKg: 140, kind: "rest_pause" }),
      set({ exerciseId: "db", name: "Dumbbell Bench Press", weightKg: 140 }),
      set({ weightKg: 60, reps: 5 }),
    ];
    const lifts = liftLevels(sets, man, TODAY);
    expect(lifts).toHaveLength(1);
    expect(lifts[0].best.weightKg).toBe(60);
  });

  it("counts only the last year, and nothing dated after today", () => {
    const sets = [
      set({ weightKg: 150, date: daysBefore(TODAY, 366) }),
      set({ weightKg: 150, date: "2026-12-17" }),
      set({ weightKg: 70, date: daysBefore(TODAY, 365) }),
    ];
    const [bench] = liftLevels(sets, man, TODAY);
    expect(bench.best.weightKg).toBe(70);
    expect(bench.best.date).toBe("2025-12-16");
  });

  it("needs a bodyweight on the day", () => {
    expect(liftLevels([set({ bodyweightKg: null })], man, TODAY)).toEqual([]);
    expect(liftLevels([set({ bodyweightKg: 0 })], man, TODAY)).toEqual([]);
  });

  it("weighs each set against the bodyweight it was lifted at", () => {
    // The same 100 kg bench is a bigger lift at 70 kg than at 100 kg.
    const lighter = set({ weightKg: 100, reps: 1, bodyweightKg: 70, date: "2026-06-01" });
    const heavier = set({ weightKg: 100, reps: 1, bodyweightKg: 100, date: "2026-12-01" });
    const [bench] = liftLevels([heavier, lighter], man, TODAY);
    expect(bench.best.date).toBe("2026-06-01");
  });

  it("says how many reps at bodyweight reach the next level when no weight is needed", () => {
    // 80 kg man, pull-up thresholds 84 / 104 / 128 / 152; 5 assisted reps at -10.
    const [pull] = liftLevels([set({ exerciseId: "pu", name: "Pull-Up", weightKg: -10, reps: 5 })], man, TODAY);
    expect(pull.level).toBe("beginner");
    expect(pull.next).toMatchObject({ level: "novice", weightKg: null, reps: 2 });
    // 84 kg at bodyweight: 80 × (1 + 2/30) = 85.3 ≥ 84, 1 rep = 82.7 < 84.
  });

  it("asks for added weight on a bodyweight lift when reps alone won't do", () => {
    // 12 pull-ups at 80 kg = 112: Intermediate; Advanced (128) at 12 reps needs +11.4 kg.
    const [pull] = liftLevels([set({ exerciseId: "pu", name: "Pull-Up", weightKg: 0, reps: 15 })], man, TODAY);
    expect(pull.level).toBe("intermediate");
    expect(pull.next!.reps).toBe(12);
    expect(pull.next!.weightKg).toBeCloseTo(128 / 1.4 - 80, 6);
  });

  it("has no next level at Elite", () => {
    const [bench] = liftLevels([set({ weightKg: 200, reps: 1 })], man, TODAY);
    expect(bench.level).toBe("elite");
    expect(bench.next).toBeNull();
  });

  it("is empty with no sets", () => {
    expect(liftLevels([], man, TODAY)).toEqual([]);
  });
});

describe("overallLevel", () => {
  const lift = (exerciseId: string, name: string, weightKg: number) => set({ exerciseId, name, weightKg, reps: 1 });

  it("is the middle level, the lower middle for an even count", () => {
    // 80 kg man, singles (× 31/30). Squat 200 → 206.7 of 160/208: Advanced; bench 90 → 93
    // of 88/120: Intermediate; deadlift 90 → 93 under 100: Beginner.
    const three = liftLevels(
      [lift("sq", "Barbell Back Squat", 200), lift("bp", "Barbell Bench Press", 90), lift("dl", "Deadlift", 90)],
      man,
      TODAY,
    );
    expect(three.map((l) => l.level)).toEqual(["advanced", "intermediate", "beginner"]);
    expect(overallLevel(three)!.level).toBe("intermediate");
    expect(overallLevel(three)!.score).toBe(three[1].score);
    const two = liftLevels([lift("sq", "Barbell Back Squat", 200), lift("bp", "Barbell Bench Press", 90)], man, TODAY);
    expect(overallLevel(two)!.level).toBe("intermediate");
  });

  it("points at the lift nearest its next level", () => {
    const lifts = liftLevels(
      [lift("sq", "Barbell Back Squat", 150), lift("bp", "Barbell Bench Press", 90)],
      man,
      TODAY,
    );
    // Squat 155 of 160 (3% to go) is closer than bench 93 of 120 (29%).
    expect(overallLevel(lifts)!.closest!.name).toBe("Barbell Back Squat");
  });

  it("points at a lift holding the overall level, not one already above it", () => {
    const lifts = liftLevels(
      [
        // RDL 158 of 138/173: Advanced, 9% from Elite, but it can't move the middle.
        // Squat 134 of 160: 19% to go. Bench 72 of 88: 22% to go.
        lift("rdl", "Romanian Deadlift", 153),
        lift("sq", "Barbell Back Squat", 130),
        lift("bp", "Barbell Bench Press", 70),
      ],
      man,
      TODAY,
    );
    expect(lifts.map((l) => l.level)).toEqual(["advanced", "intermediate", "novice"]);
    const overall = overallLevel(lifts)!;
    expect(overall.level).toBe("intermediate");
    expect(overall.closest!.name).toBe("Barbell Back Squat");
  });

  it("is null with no lifts, and has no closest when all are Elite", () => {
    expect(overallLevel([])).toBeNull();
    const elite = liftLevels([lift("bp", "Barbell Bench Press", 300)], man, TODAY);
    expect(overallLevel(elite)).toMatchObject({ level: "elite", closest: null });
  });
});

describe("targetLoad", () => {
  it("rounds up to the next 2.5 kg or 5 lb", () => {
    expect(targetLoad(100, "kg")).toBe(100);
    expect(targetLoad(100.01, "kg")).toBe(102.5);
    expect(targetLoad(102.857, "kg")).toBe(105);
    expect(targetLoad(100, "lb")).toBe(225);
    expect(targetLoad(102.0582, "lb")).toBe(225);
    expect(targetLoad(102.06, "lb")).toBe(230);
  });
});

describe("levelBaseline and levelUp", () => {
  const set = (over: Partial<LevelSet>): LevelSet => ({
    exerciseId: "bench",
    name: "Barbell Bench Press",
    weightKg: 80,
    reps: 5,
    date: "2026-12-01",
    bodyweightKg: 80,
    ...over,
  });
  const lifter = { sex: "male" as const, birthDate: "1996-05-01", bodyweightKg: 80 };

  it("gives every leveled lift today's thresholds, and the score of the ones trained", () => {
    const base = levelBaseline([set({})], lifter, "2026-12-16");
    expect(base).not.toBeNull();
    const bench = base!.lifts["Barbell Bench Press"];
    expect(bench.score).toBeCloseTo(liftLevels([set({})], lifter, "2026-12-16")[0].score, 9);
    expect(base!.lifts["Barbell Back Squat"].score).toBeNull();
    expect(Object.keys(base!.lifts).sort()).toEqual([...LEVELED_LIFTS].sort());
  });

  it("is null without a bodyweight", () => {
    expect(levelBaseline([set({})], { ...lifter, bodyweightKg: null }, "2026-12-16")).toBeNull();
  });

  it("names the level a set reaches when it crosses one", () => {
    const base = levelBaseline([set({})], lifter, "2026-12-16")!;
    const bench = base.lifts["Barbell Bench Press"];
    const before = bench.score;
    // 80 × 5 is Intermediate here; the next level's bar at five reps is Advanced.
    expect(levelAt(before!)).toBe("intermediate");
    const heavier = setScore(bench, 105, 5, 80);
    expect(levelUp(before, heavier)).toBe("advanced");
    expect(levelUp(before, setScore(bench, 85, 5, 80))).toBeNull();
    // A lift first trained this year starts where it starts: no level up.
    expect(levelUp(null, heavier)).toBeNull();
  });

  it("counts a pull-up's whole load, bodyweight in", () => {
    const base = levelBaseline([set({ exerciseId: "pull", name: "Pull-Up", weightKg: 0, reps: 5 })], lifter, "2026-12-16")!;
    const pull = base.lifts["Pull-Up"];
    expect(setScore(pull, 0, 5, 80)).toBeCloseTo(pull.score!, 9);
    expect(setScore(pull, 30, 5, 80)!).toBeGreaterThan(pull.score!);
  });
});
