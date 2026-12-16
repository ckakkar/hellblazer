// Adopted from QA round 3 (F3-R3-02). The double also answers the
// unfiltered read of which lifts were trained in the window.
import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ stats: vi.fn(), from: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mocks.from }) }));
vi.mock("@/lib/settings", () => ({ getToday: async () => "2026-12-16" }));
vi.mock("@/lib/data/exercise-stats", () => ({ getExerciseStats: mocks.stats }));

import { getTopLiftTrends } from "@/lib/data/analytics";

type Point = { exercise_id: string; session_date: string; best_est_1rm: number };

function seed(points: Point[], candidates: { id: string; count: number }[]) {
  mocks.stats.mockResolvedValue(candidates.map(({ id, count }) => ({ exercise_id: id, exercise_name: id, sessions_logged: count, best_est_1rm: 100 })));
  mocks.from.mockImplementation((table: string) => {
    let ids: Set<string> | null = null;
    let since = "";
    let through = "9999-12-31";
    const query = {
      select: () => query,
      in: (_column: string, values: string[]) => { ids = new Set(values); return query; },
      gte: (_column: string, value: string) => { since = value; return query; },
      lte: (_column: string, value: string) => { through = value; return query; },
      order: () => query,
      range: () => query,
      then: (resolve: (result: unknown) => unknown) => Promise.resolve(resolve({
        data: table === "exercise" ? [...(ids ?? [])].map((id) => ({ id, mechanic: "compound" })) : points.filter((row) => (ids === null || ids.has(row.exercise_id)) && row.session_date >= since && row.session_date <= through),
        error: null,
      })),
    };
    return query;
  });
}

beforeEach(() => vi.resetAllMocks());

it("F3-R3-02 includes a current lift when all sixteen more-trained lifts are outside the window", async () => {
  const inactive = Array.from({ length: 16 }, (_, i) => ({ id: `historical-lift-${i}`, count: 20 - i }));
  const oldPoints = inactive.map(({ id }) => ({ exercise_id: id, best_est_1rm: 100, session_date: "2026-05-01" }));
  seed([...oldPoints, { exercise_id: "Back squat", best_est_1rm: 90, session_date: "2026-12-12" }], [...inactive, { id: "Back squat", count: 1 }]);
  expect(await getTopLiftTrends(3, 12)).toMatchObject([{ exerciseId: "Back squat", current: 90 }]);
});

it("returns the latest in-window estimate when the candidate has recent history", async () => {
  seed([
    { exercise_id: "Back squat", best_est_1rm: 80, session_date: "2026-12-01" },
    { exercise_id: "Back squat", best_est_1rm: 100, session_date: "2026-12-12" },
  ], [{ id: "Back squat", count: 2 }]);
  expect(await getTopLiftTrends(3, 12)).toMatchObject([{ exerciseId: "Back squat", current: 100, changePct: 25 }]);
});
