import { beforeEach, describe, expect, it, vi } from "vitest";

// The Fatty 3 levels gate (B1, by QA): the server read's probes, kept so the
// fixes stay fixed.
import { LEVELED_LIFTS, isBodyweightLift } from "@/lib/strength-levels";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), profile: vi.fn() }));
// The latest weigh-in read: none, unless a case says otherwise.
const weighIn = { data: [] as { weight_kg: string }[], error: null as unknown };
const bodyweightRead = { select: () => bodyweightRead, lte: () => bodyweightRead, order: () => bodyweightRead, limit: async () => weighIn };
vi.mock("@/lib/supabase/server", () => ({ createClient: () => ({ rpc: mocks.rpc, from: () => bodyweightRead }) }));
vi.mock("@/lib/data/profile", () => ({ getProfile: mocks.profile }));
vi.mock("@/lib/settings", () => ({ getToday: () => "2026-12-16" }));

import { getLevelSets, getStrengthLevels } from "@/lib/data/strength";

const baseRow = {
  exercise_id: "bench", exercise_name: "Barbell Bench Press", session_id: "session",
  session_date: "2026-12-16", weight_kg: "80.00", reps: 4, bodyweight_kg: "81.15",
};

function pages(...results: { data: unknown[] | null; error: unknown }[]) {
  const range = vi.fn(async (from: number) => results[from] ?? { data: [], error: null });
  const order = vi.fn();
  const query = { order, range };
  order.mockReturnValue(query);
  mocks.rpc.mockReturnValue(query);
  return { order, range };
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.profile.mockResolvedValue({ sex: "male", birth_year: 1996 });
});

describe("the server level read", () => {
  it("F3-B1-07 keeps future workouts out of both strength levels and missing-bodyweight summaries", async () => {
    pages({ data: [{ ...baseRow, session_date: "2026-12-17", bodyweight_kg: null }], error: null });
    const state = await getStrengthLevels();
    expect(state.lifts).toEqual([]);
    expect(state).toMatchObject({ unrated: 0, missing: { bodyweight: false } });
  });

  it("asks the RPC for the correct names and stable order and preserves nullable bodyweight", async () => {
    const { order, range } = pages(
      { data: [baseRow], error: null },
      { data: [{ ...baseRow, session_id: "session-2", bodyweight_kg: null }], error: null },
    );
    const rows = await getLevelSets("2025-12-16", "excluded");
    expect(mocks.rpc).toHaveBeenCalledWith("level_sets", {
      p_names: LEVELED_LIFTS, p_body_names: LEVELED_LIFTS.filter(isBodyweightLift),
      p_since: "2025-12-16", p_exclude_session: "excluded",
    });
    expect(order.mock.calls).toEqual([
      ["exercise_id"], ["session_id"], ["exercise_id"], ["session_id"],
      ["exercise_id"], ["session_id"], ["exercise_id"], ["session_id"],
    ]);
    expect(range.mock.calls).toEqual([[0, 999], [1, 1], [1, 1000], [2, 2]]);
    expect(rows).toMatchObject([{ weightKg: 80, bodyweightKg: 81.15 }, { weightKg: 80, bodyweightKg: null }]);
  });

  it("surfaces an RPC error rather than returning a partial history", async () => {
    const error = { code: "08006", message: "QA injected database outage" };
    pages({ data: [baseRow], error: null }, { data: null, error });
    await expect(getLevelSets("2025-12-16")).rejects.toBe(error);
  });

  it("distinguishes a real, recent unrated lift from an empty training log", async () => {
    pages({ data: [{ ...baseRow, bodyweight_kg: null }], error: null });
    await expect(getStrengthLevels()).resolves.toMatchObject({
      lifts: [], overall: null, unrated: 1, missing: { bodyweight: true, sex: false },
    });
  });
});
