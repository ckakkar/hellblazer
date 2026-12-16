// Adopted from QA round 5 (F3-R5-02): a losing welcome writes no weigh-in.
import { expect, it, vi } from "vitest";
import { actor, query } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getAuthedContext: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { completeOnboarding } from "@/lib/actions/profile";

it("F3-R5-02 the losing welcome cannot write a later weigh-in after the winner completes", async () => {
  const saved = { user_id: actor, display_name: "", onboarded_at: null as string | null };
  const rowClaimed = Promise.withResolvers<void>();
  const bothOpened = Promise.withResolvers<void>();
  const weights: { user_id: string; date: string; weight_kg: number }[] = [];
  let openings = 0;
  const from = (table: string) => {
    if (table === "profile") {
      const profile = query({ error: null });
      profile.maybeSingle.mockImplementation(async () => {
        const data = { onboarded_at: saved.onboarded_at };
        if (++openings === 2) bothOpened.resolve();
        await bothOpened.promise;
        return { data, error: null };
      });
      profile.update.mockImplementation((details: { display_name?: string; onboarded_at: string }) => {
        const update = query(() => {
          const owner = update.eq.mock.calls.some(([column, value]) => column === "user_id" && value === actor);
          const pending = update.is.mock.calls.some(([column, value]) => column === "onboarded_at" && value === null);
          if (!owner || (pending && saved.onboarded_at != null)) return { data: [], error: null };
          Object.assign(saved, details);
          if (saved.display_name === "First profile") rowClaimed.resolve();
          return { data: [{ user_id: actor }], error: null };
        });
        return update;
      });
      profile.upsert.mockImplementation((details: Record<string, unknown>, options?: { ignoreDuplicates?: boolean }) => query(() => {
        if (!options?.ignoreDuplicates) Object.assign(saved, details);
        return { error: null };
      }));
      return profile;
    }
    expect(table).toBe("bodyweight_log");
    const weighing = query(async () => {
      const kg = weighing.eq.mock.calls.find(([column]) => column === "weight_kg")?.[1];
      // Pause the stale form before its weigh-in read, past the winner's
      // profile commit, while both earlier profile reads saw an open welcome.
      if (kg === 100) await rowClaimed.promise;
      return { data: weights.filter((row) => row.weight_kg === kg), error: null };
    });
    weighing.insert.mockImplementation((weight: (typeof weights)[number]) => query(() => {
      weights.push(weight);
      return { error: null };
    }));
    return weighing;
  };
  mocks.auth.mockResolvedValue({ user: { id: actor }, supabase: { from } });
  const results = await Promise.all([
    completeOnboarding({ displayName: "First profile", localDate: "2026-12-16", bodyweightKg: 80 }),
    completeOnboarding({ displayName: "Stale form", localDate: "2026-12-16", bodyweightKg: 100 }),
  ]);
  expect(results).toEqual([{ ok: true }, { ok: true }]);
  expect(saved.display_name).toBe("First profile");
  expect(weights.map((row) => row.weight_kg)).toEqual([80]);
});
