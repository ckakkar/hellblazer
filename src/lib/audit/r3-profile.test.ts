// Adopted from QA round 3 (F3-R3-03, F3-R3-04).
import { beforeEach, expect, it, vi } from "vitest";
import { actor, query, unavailable } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getAuthedContext: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { completeOnboarding } from "@/lib/actions/profile";

function profileFixture(writeError: unknown = null) {
  const row: Record<string, unknown> = { user_id: actor };
  const profile = query({ error: null });
  const weight = query({ error: null, data: [] });
  profile.upsert.mockImplementation((patch: Record<string, unknown>) => {
    const error = writeError ?? (patch.birth_date === "1995-02-29" ? { code: "22008", message: "Invalid calendar date" } : null);
    if (!error) Object.assign(row, patch);
    return query({ error });
  });
  // The welcome's write is conditional (only while onboarded_at is null);
  // the insert for a missing row ignores one that's there.
  profile.update.mockImplementation((patch: Record<string, unknown>) => {
    const ok = !writeError && row.onboarded_at == null;
    if (ok) Object.assign(row, patch);
    return query({ data: ok ? [{ user_id: actor }] : [], error: writeError });
  });
  profile.upsert.mockImplementationOnce((patch: Record<string, unknown>, opts?: { ignoreDuplicates?: boolean }) => {
    if (opts?.ignoreDuplicates) return query({ error: writeError });
    Object.assign(row, patch);
    return query({ error: writeError });
  });
  // The action reads whether the welcome's already done before it writes.
  profile.maybeSingle.mockImplementation(async () => ({ data: { onboarded_at: row.onboarded_at ?? null }, error: null }));
  const from = vi.fn((table: string) => (table === "profile" ? profile : weight));
  mocks.auth.mockResolvedValue({ user: { id: actor }, supabase: { from } });
  return { row, profile, weight, from };
}

beforeEach(() => vi.resetAllMocks());

it("normalizes valid optional details and ignores the removed username and caller-supplied owner", async () => {
  const { row, weight } = profileFixture();
  const payload = { displayName: "  QA lifter  ", sex: "female" as const, birthDate: "1996-02-29", heightCm: 170, bodyweightKg: 72, localDate: "2026-12-16", username: "retired-field", user_id: "fixture-other" };
  expect(await completeOnboarding(payload)).toEqual({ ok: true });
  expect(row).toMatchObject({ user_id: actor, display_name: "QA lifter", sex: "female", birth_date: "1996-02-29", birth_year: 1996, height_cm: 170 });
  expect(row).not.toHaveProperty("username");
  expect(weight.insert).toHaveBeenCalledWith({ user_id: actor, date: "2026-12-16", weight_kg: 72 });
});

it.each([{ displayName: "  " }, { heightCm: 261 }, { bodyweightKg: 19.99 }, { bodyweightKg: Number.NaN }, { localDate: "later" }])("refuses invalid input %o before writes", async (payload) => {
  const { from } = profileFixture();
  expect(await completeOnboarding(payload)).toEqual({ ok: false, error: "invalid" });
  expect(from).not.toHaveBeenCalled();
});

it("F3-R3-04 rejects an impossible birthday before saving the first weigh-in", async () => {
  const { weight, row } = profileFixture();
  const result = await completeOnboarding({ birthDate: "1995-02-29", bodyweightKg: 72, localDate: "2026-12-16" });
  expect(row).not.toHaveProperty("onboarded_at");
  expect.soft(weight.insert).not.toHaveBeenCalled();
  expect(result).toEqual({ ok: false, error: "invalid" });
});

it("does not write when authentication fails and reports a refused profile write", async () => {
  const { from } = profileFixture(unavailable);
  mocks.auth.mockRejectedValueOnce(new Error("Not authenticated"));
  await expect(completeOnboarding({})).rejects.toThrow("Not authenticated");
  expect(from).not.toHaveBeenCalled();
  expect(await completeOnboarding({})).toEqual({ ok: false, error: "save" });
});

it("F3-R3-03 preserves saved profile details when a second already-open welcome flow submits Skip", async () => {
  const { row } = profileFixture();
  expect(await completeOnboarding({ displayName: "My name", sex: "female", birthDate: "1996-02-29", heightCm: 170 })).toEqual({ ok: true });
  expect(row.onboarded_at).toEqual(expect.any(String));
  expect(row).toMatchObject({ display_name: "My name", sex: "female", birth_date: "1996-02-29", height_cm: 170 });
  await completeOnboarding({ displayName: null, sex: null, birthDate: null, heightCm: null, bodyweightKg: null, localDate: "2026-12-16" });
  expect(row).toMatchObject({ display_name: "My name", sex: "female", birth_date: "1996-02-29", height_cm: 170 });
});
