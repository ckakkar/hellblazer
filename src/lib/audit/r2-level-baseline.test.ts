import { beforeEach, expect, it, vi } from "vitest";
import { unavailable } from "@/lib/audit/db-double";

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
const sessions = vi.hoisted(() => ({ detail: vi.fn(), exercises: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));
vi.mock("@/lib/data/profile", () => ({ getProfile: async () => ({ sex: "male", birth_year: 1996 }) }));
vi.mock("@/lib/settings", () => ({
  getToday: async () => "2026-12-16",
  getUnit: async () => "kg",
  getShowRpe: async () => false,
}));
vi.mock("@/lib/data/sessions", () => ({
  getSessionDetail: sessions.detail,
  getLastPerformances: async () => ({}),
  getLastWorkoutDate: async () => null,
  getExercisePRs: async () => ({}),
  sessionTargets: () => ({}),
}));
vi.mock("@/lib/data/exercises", () => ({ getExercises: sessions.exercises, getUsualExerciseIds: async () => [] }));
vi.mock("@/lib/data/lift-notes", () => ({ getLiftNotes: async () => ({}) }));
vi.mock("@/lib/surface", () => ({ isIPadApp: async () => false }));
vi.mock("@/lib/live-board", () => ({ boardIsOver: () => false, liveBoard: () => [] }));
vi.mock("@/components/usual-lifts", () => ({ UsualLiftsProvider: () => null }));
vi.mock("@/app/(app)/log/[id]/session-logger", () => ({ SessionLogger: () => null }));
vi.mock("@/app/(app)/log/[id]/live-view", () => ({ LiveView: () => null }));

import LoggerPage from "@/app/(app)/log/[id]/page";
import { getLevelBaseline } from "@/lib/data/strength";
import { levelAt, levelBaseline, levelUp, liftLevels, setScore, type LevelSet } from "@/lib/strength-levels";
import { fromDisplayWeight, toDisplayWeight } from "@/lib/units";

const day = "2026-12-16";
const workout = "session-in-progress";
const bench = "Barbell Bench Press";
const exercises = [
  { id: "bench", name: bench, user_id: null },
  { id: "custom-bench", name: bench, user_id: "fixture-owner" },
  { id: "pull-up", name: "Pull-Up", user_id: null },
  { id: "front-squat", name: "Front Squat", user_id: null },
];

const historical: LevelSet = {
  exerciseId: "bench", name: bench, weightKg: 60, reps: 5, date: "2026-12-02", bodyweightKg: 80,
};

const lifter = { sex: "male", birthYear: 1996, bodyweightKg: 100 };

function feedLevelSets(sets: LevelSet[], error: unknown = null) {
  const pages = {
    order: () => pages,
    range: async (offset: number) => ({
      error,
      data: offset === 0 ? sets.map((set) => ({
        exercise_id: set.exerciseId, exercise_name: set.name, session_date: set.date,
        weight_kg: set.weightKg, reps: set.reps, bodyweight_kg: set.bodyweightKg,
      })) : [],
    }),
  };
  db.rpc.mockReturnValue(pages);
}

beforeEach(() => {
  vi.resetAllMocks();
  // Weigh-ins: 80 kg up to December 15th, 100 kg from the 16th.
  db.from.mockImplementation(() => {
    let upTo = "";
    const read = {
      select: () => read,
      order: () => read,
      lte: (_column: string, date: string) => { upTo = date; return read; },
      limit: async () => ({ data: [{ weight_kg: upTo <= "2026-12-15" ? 80 : 100 }], error: null }),
    };
    return read;
  });
  feedLevelSets([historical]);
});

it("requests the yearly baseline with this session excluded and keys it to the library exercise ID", async () => {
  feedLevelSets([
    historical,
    { ...historical, date: "2026-12-17", weightKg: 200 },
    { ...historical, exerciseId: "front-squat", name: "Front Squat", date: "2025-12-15", weightKg: 200 },
  ]);
  const base = (await getLevelBaseline(workout, day, exercises))!;
  expect(db.rpc).toHaveBeenCalledWith("level_sets", expect.objectContaining({
    p_since: "2025-12-16",
    p_exclude_session: workout,
  }));
  expect(levelAt(base.lifts.bench.score!)).toBe("novice");
  expect(base.lifts["custom-bench"]).toBeUndefined();
  const first = base.lifts["front-squat"];
  expect(first.score).toBeNull();
  expect(levelUp(first.score, setScore(first, 300, 8, base.bodyweightKg))).toBeNull();
});

it("opens the actual logger page and passes a null baseline when the level RPC errors", async () => {
  const session = { id: workout, finished_at: null, date: "2026-12-15", session_exercise: [] };
  sessions.detail.mockResolvedValue(session);
  sessions.exercises.mockResolvedValue(exercises);
  feedLevelSets([], unavailable);
  const page = await LoggerPage({ params: Promise.resolve({ id: workout }), searchParams: Promise.resolve({}) });
  expect(page.props.children.props).toMatchObject({ session, levels: null });
});

it("counts unweighted and assisted pull-ups, with the 12-rep cap", () => {
  const pullUp = { ...historical, exerciseId: "pull-up", name: "Pull-Up", weightKg: -15, reps: 5 };
  const sameWeight = { ...lifter, bodyweightKg: 80 };
  const baseline = levelBaseline([pullUp], sameWeight, day)!;
  const lift = baseline.lifts["Pull-Up"];
  expect(levelAt(lift.score!)).toBe("beginner");
  expect(levelUp(lift.score, setScore(lift, -5, 8, 80))).toBe("novice");
  expect(levelUp(lift.score, setScore(lift, 0, 12, 80))).toBe("intermediate");
  expect(setScore(lift, 0, 13, 80)).toBe(setScore(lift, 0, 12, 80));
  expect(setScore(lift, -80, 12, 80)).toBeNull();
});

it("F3-R2-04 rates a resumed session on the body's weight on that session date", async () => {
  sessions.detail.mockResolvedValue({ id: workout, finished_at: null, date: "2026-12-15", session_exercise: [] });
  sessions.exercises.mockResolvedValue(exercises);
  const page = await LoggerPage({ params: Promise.resolve({ id: workout }), searchParams: Promise.resolve({}) });
  const base = page.props.children.props.levels as NonNullable<Awaited<ReturnType<typeof getLevelBaseline>>>;
  const lift = base.lifts.bench;
  const resumedSet = { ...historical, date: "2026-12-15", weightKg: 80, reps: 5 };
  const [ledger] = liftLevels([historical, resumedSet], lifter, day);
  expect(ledger.level).toBe("intermediate");
  expect(levelUp(lift.score, setScore(lift, resumedSet.weightKg, resumedSet.reps, base.bodyweightKg))).toBe(ledger.level);
});

it("keeps canonical kilos when a historical pound display rounds across a level boundary", () => {
  const name = "Romanian Deadlift";
  const base = levelBaseline([{ ...historical, name, weightKg: 130 }], { ...lifter, bodyweightKg: 80 }, day)!;
  const lift = base.lifts[name];
  const canonicalKg = 157.06;
  const displayLb = toDisplayWeight(canonicalKg, "lb");
  const roundedKg = fromDisplayWeight(displayLb, "lb");
  expect(displayLb).toBe(346.5);
  expect(roundedKg).toBe(157.17);
  const canonical = setScore(lift, canonicalKg, 3, base.bodyweightKg);
  const loggerConversion = setScore(lift, roundedKg, 3, base.bodyweightKg);
  expect(levelAt(canonical!)).toBe("advanced");
  expect(levelAt(loggerConversion!)).toBe("elite");
});
