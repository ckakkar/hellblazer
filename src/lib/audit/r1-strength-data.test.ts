import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => mocks }));
vi.mock("@/lib/data/profile", () => ({ getProfile: async () => ({ sex: "male", birth_year: 1996 }) }));
vi.mock("@/lib/settings", () => ({ getToday: async () => "2026-12-16" }));

import { getStrengthLevels } from "@/lib/data/strength";
import { levelAt, levelScore, liftLevels, REACH_KG, targetLoad } from "@/lib/strength-levels";

it("verifies the agreed F3-B1-03/04 tolerance at, inside and outside the boundary", () => {
  const thresholds = [100, 150, 200, 250];
  expect(REACH_KG).toBe(0.01);
  expect(levelAt(levelScore(99.99, thresholds))).toBe("novice");
  expect(levelAt(levelScore(99.999, thresholds))).toBe("novice");
  expect(levelAt(levelScore(99.989, thresholds))).toBe("beginner");
  expect(levelAt(levelScore(249.99, thresholds))).toBe("elite");
});

it("F3-R1-02 uses the same tie-break for the target's current weigh-in and for today's sets", async () => {
  const today = "2026-12-16";
  const name = "Barbell Bench Press";
  const date = "2026-12-16T08:00:00.000Z";
  const bodyweights = [
    { id: "00000000-0000-4000-8000-000000000001", weight_kg: 75, date: today, created_at: date },
    { id: "00000000-0000-4000-8000-000000000002", weight_kg: 80, date: today, created_at: date },
  ];
  const set = { exerciseId: "bench", name, weightKg: 45, reps: 5, date: today, bodyweightKg: 80 };
  const rpcRow = { exercise_id: "bench", exercise_name: name, session_id: "session", session_date: today,
    weight_kg: 45, reps: 5, bodyweight_kg: 80 }; // level_sets orders by date, created_at, and id descending.
  mocks.from.mockImplementation(() => {
    const ordering: { key: "id" | "date" | "created_at"; direction: number }[] = [];
    const read = {
      select: () => read,
      lte: () => read,
      order: (key: "id" | "date" | "created_at", { ascending }: { ascending: boolean }) => {
        ordering.push({ key, direction: ascending ? 1 : -1 });
        return read;
      },
      limit: async (limit: number) => {
        const rows = [...bodyweights].sort((a, b) => {
          for (const { key, direction } of ordering) {
            const cmp = a[key].localeCompare(b[key]);
            if (cmp !== 0) return cmp * direction;
          }
          return 0;
        });
        return { data: rows.slice(0, limit), error: null };
      },
    };
    return read;
  });
  const pages = { order: () => pages, range: async (offset: number) => ({
    data: offset === 0 ? [rpcRow] : [], error: null,
  }) };
  mocks.rpc.mockReturnValue(pages);
  const state = await getStrengthLevels();
  const [lift] = state.lifts;
  const goal = lift.next!;
  const performed = { ...set, reps: goal.reps, weightKg: targetLoad(goal.weightKg!, "kg") };
  expect.soft(state.lifter.bodyweightKg).toBe(80);
  expect(liftLevels([set, performed], state.lifter, today)[0].level).toBe(goal.level);
});
