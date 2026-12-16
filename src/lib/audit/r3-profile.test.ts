// The welcome action's contract, from QA rounds 3 to 6 (F3-R3-03, F3-R3-04,
// F3-R4-03, F3-R5-02, F3-R6-01). The welcome is one transaction now
// (complete_onboarding): races, lost replies and a weigh-in that fails are
// the database's to settle, and supabase/tests/complete_onboarding.test.sql
// checks them on a real Postgres. Here: the action validates before any
// call, sends that one call with only what was given, and maps its answer.
import { beforeEach, expect, it, vi } from "vitest";
import { actor, unavailable } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getAuthedContext: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { completeOnboarding } from "@/lib/actions/profile";

function db(answer: { data?: boolean | null; error: unknown } = { data: true, error: null }) {
  const rpc = vi.fn(async () => answer);
  const from = vi.fn();
  mocks.auth.mockResolvedValue({ user: { id: actor }, supabase: { rpc, from } });
  return { rpc, from };
}

beforeEach(() => vi.resetAllMocks());

it("sends the details and the first weigh-in as one transaction, and no table writes", async () => {
  const { rpc, from } = db();
  const payload = { displayName: "  QA lifter  ", sex: "female" as const, birthDate: "1996-02-29", heightCm: 170, bodyweightKg: 72, localDate: "2026-12-16", username: "retired-field", user_id: "fixture-other" };
  expect(await completeOnboarding(payload)).toEqual({ ok: true });
  expect(rpc).toHaveBeenCalledTimes(1);
  expect(rpc).toHaveBeenCalledWith("complete_onboarding", {
    p_display_name: "QA lifter",
    p_sex: "female",
    p_birth_date: "1996-02-29",
    p_height_cm: 170,
    p_weight_kg: 72,
    p_weigh_date: "2026-12-16",
  });
  expect(from).not.toHaveBeenCalled();
});

it("F3-R3-03 a Skip sends no details, so it can never clear one", async () => {
  const { rpc } = db();
  await completeOnboarding({ displayName: null, sex: null, birthDate: null, heightCm: null, bodyweightKg: null, localDate: "2026-12-16" });
  expect(rpc).toHaveBeenCalledWith("complete_onboarding", {});
});

it("F3-R4-03 a welcome already done (another form, or a lost reply) is still a success", async () => {
  db({ data: false, error: null });
  expect(await completeOnboarding({ displayName: "Stale form" })).toEqual({ ok: true });
});

it.each([{ displayName: "  " }, { heightCm: 261 }, { bodyweightKg: 19.99 }, { bodyweightKg: Number.NaN }, { localDate: "later" }])("refuses invalid input %o before any call", async (payload) => {
  const { rpc, from } = db();
  expect(await completeOnboarding(payload)).toEqual({ ok: false, error: "invalid" });
  expect(rpc).not.toHaveBeenCalled();
  expect(from).not.toHaveBeenCalled();
});

it("F3-R7-01 refuses a weight without its day before saving anything", async () => {
  const { rpc } = db();
  expect(await completeOnboarding({ displayName: "Entered weight", bodyweightKg: 81 })).toEqual({ ok: false, error: "invalid" });
  expect(rpc).not.toHaveBeenCalled();
});

it("F3-R3-04 refuses an impossible birthday before saving anything", async () => {
  const { rpc } = db();
  expect(await completeOnboarding({ birthDate: "1995-02-29", bodyweightKg: 72, localDate: "2026-12-16" })).toEqual({ ok: false, error: "invalid" });
  expect(rpc).not.toHaveBeenCalled();
});

it("F3-R6-01 a transaction that fails (the weigh-in with it) keeps the lifter on the welcome", async () => {
  db({ data: null, error: unavailable });
  expect(await completeOnboarding({ bodyweightKg: 91.2, localDate: "2026-12-16" })).toEqual({ ok: false, error: "save" });
});

it("does not call anything when authentication fails", async () => {
  const { rpc } = db();
  mocks.auth.mockRejectedValueOnce(new Error("Not authenticated"));
  await expect(completeOnboarding({})).rejects.toThrow("Not authenticated");
  expect(rpc).not.toHaveBeenCalled();
});
