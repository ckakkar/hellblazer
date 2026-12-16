import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { actor, exerciseId, query, sessionId, unavailable } from "./db-double";

// The Fatty 3 server audit (A1, by QA): each finding's repro, kept so the
// fix stays fixed. A case whose double modelled the code before its fix is
// rewritten against the fix (said where).

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  fresh: vi.fn(),
  service: vi.fn(),
  cookieClient: vi.fn(),
  revokeAppleToken: vi.fn(),
  lastPerformances: vi.fn(),
  redirect: vi.fn((path: string) => { throw new Error(`Redirect ${path}`); }),
}));

vi.mock("@/lib/auth", () => ({
  FRESH_SIGN_IN_MS: 600_000,
  getAuthedContext: mocks.context,
  signedInWithin: mocks.fresh,
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.cookieClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));
vi.mock("@/lib/apple", () => ({ revokeAppleToken: mocks.revokeAppleToken }));
vi.mock("@/lib/apns", () => ({ apnsConfigured: () => true, sendApns: vi.fn() }));
vi.mock("@/lib/push", () => ({ pushConfigured: () => false, sendPush: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/lib/settings", () => ({ getToday: async () => "2026-11-30" }));
vi.mock("@/lib/widget-push", () => ({ nudgeWidgets: vi.fn() }));
vi.mock("@/lib/data/sessions", () => ({ getLastPerformances: mocks.lastPerformances }));

import { deleteAccount } from "@/lib/actions/account";
import { signOut } from "@/lib/actions/auth";
import { completeOnboarding, updateProfileDetails } from "@/lib/actions/profile";
import { skipWorkout } from "@/lib/actions/programs";
import { addSessionExercise, clearHistory, discardSession, replaySet } from "@/lib/actions/sessions";
import { createTemplate } from "@/lib/actions/templates";
import { linkWatch } from "@/lib/actions/watch";
import { savePushSubscription, sendTestPush } from "@/lib/actions/push";

beforeEach(() => vi.resetAllMocks());

function appleAccount(apple: { refresh_token: string; revoked_at?: string | null } | null, adminError: unknown = null) {
  const signOut = vi.fn().mockResolvedValue({ error: null });
  const deleteUser = vi.fn().mockResolvedValue({ error: adminError });
  const identity = { provider: "apple", last_sign_in_at: new Date().toISOString() };
  mocks.context.mockResolvedValue({ supabase: { auth: { signOut } }, user: { id: actor, identities: [identity] } });
  mocks.fresh.mockResolvedValue(true);
  const tokens = query({ data: apple, error: null });
  mocks.service.mockReturnValue({
    from: vi.fn(() => tokens),
    auth: { admin: { deleteUser } },
  });
  return Object.assign(deleteUser, { tokens });
}

describe("account lifecycle", () => {
  // Decided against QA's expectation (refuse): right after a Sign in with
  // Apple that still kept no token (Apple's exchange failing), refusing would
  // leave the account undeletable for as long as the exchange fails, against
  // the same App Store rules. It's deleted, and the page it lands on says how
  // to remove Fatty from the Apple ID by hand.
  it("F3-A1-01 deletes a freshly re-signed Apple account with no token, and says what's left", async () => {
    const deleteUser = appleAccount(null);
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=apple");
    expect(mocks.revokeAppleToken).not.toHaveBeenCalled();
    expect(deleteUser).toHaveBeenCalledWith(actor);
  });

  // Rewritten against the fix: the delete is tried twice; past that, the
  // answer says Apple let go, and a retry skips the revoke (revoked_at).
  it("F3-A1-02 records Apple's revoke so a retry after a failed delete finishes it", async () => {
    const deleteUser = appleAccount({ refresh_token: "fixture-refresh-token" }, unavailable);
    mocks.revokeAppleToken.mockResolvedValue(true);
    const result = await deleteAccount();
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("off your Apple ID") });
    expect(deleteUser.tokens.update).toHaveBeenCalledWith({ revoked_at: expect.any(String) });

    const retry = appleAccount({ refresh_token: "fixture-refresh-token", revoked_at: "2026-11-30T10:00:00Z" });
    mocks.revokeAppleToken.mockClear();
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=1");
    expect(mocks.revokeAppleToken).not.toHaveBeenCalled();
    expect(retry).toHaveBeenCalledWith(actor);
  });

  it("counts a user already gone (a retry after a lost reply) as deleted", async () => {
    appleAccount({ refresh_token: "fixture-refresh-token", revoked_at: "2026-11-30T10:00:00Z" }, { status: 404, message: "User not found" });
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=1");
  });

  it("F3-A1-03 surfaces a sign-out failure instead of redirecting as if signed out", async () => {
    const storage = new Map([["qa-session", JSON.stringify({
      access_token: "fixture-access-token",
      refresh_token: "fixture-refresh-token",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      user: { id: actor },
    })]]);
    const fetch = vi.fn(async () => new Response('{"message":"QA injected auth outage"}', { status: 500 }));
    const client = createClient("https://database.test", "fixture-anon-key", {
      auth: {
        storageKey: "qa-session", autoRefreshToken: false, detectSessionInUrl: false,
        storage: {
          getItem: (key) => storage.get(key) ?? null,
          setItem: (key, value) => { storage.set(key, value); },
          removeItem: (key) => { storage.delete(key); },
        },
      },
      global: { fetch },
    });
    mocks.cookieClient.mockResolvedValue(client);
    await signOut().catch(() => {});
    expect(fetch).toHaveBeenCalled();
    expect({ redirected: mocks.redirect.mock.calls.length > 0, stillSignedIn: storage.has("qa-session") })
      .not.toEqual({ redirected: true, stillSignedIn: true });
  });

  it("stops deletion before touching the service client when the sign-in is stale", async () => {
    const deleteUser = appleAccount({ refresh_token: "fixture-refresh-token" });
    mocks.fresh.mockResolvedValue(false);
    await expect(deleteAccount()).resolves.toMatchObject({ ok: false, signInAgain: true });
    expect(deleteUser).not.toHaveBeenCalled();
    expect(mocks.service).not.toHaveBeenCalled();
  });
});

describe("partial writes and failed reads", () => {
  it("F3-A1-04 leaves history intact when another step of the same wipe fails", async () => {
    const rows = new Set(["session", "deleted_session", "program_skip"]);
    const from = vi.fn((table: string) => query(() => {
      if (table === "deleted_session") return { error: unavailable };
      rows.delete(table);
      return { error: null };
    }));
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from, rpc: vi.fn().mockResolvedValue({ error: unavailable }) } });
    await expect(clearHistory()).rejects.toBe(unavailable);
    expect([...rows]).toEqual(["session", "deleted_session", "program_skip"]);
  });

  it("F3-A1-05 keeps a set logged between the empty-workout check and the discard restorable", async () => {
    const duringDiscard = new Set<string>();
    const hasSets = query(() => {
      const data = [...duringDiscard];
      duringDiscard.add("set synced from the other device");
      return { data, error: null };
    });
    const deleteSession = query(() => {
      duringDiscard.clear(); // models the session -> exercise -> set cascade
      return { error: null };
    });
    const rpc = vi.fn().mockResolvedValue({ data: sessionId, error: null });
    const from = vi.fn((table: string) => table === "session_exercise" ? hasSets : deleteSession);
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from, rpc } });
    await discardSession({ id: sessionId });
    expect.soft(deleteSession.delete).not.toHaveBeenCalled();
    expect(rpc).toHaveBeenCalled();
  });

  // Rewritten against the fix: the weight is checked for (a retry adds no
  // second one) and saved before the welcome is marked done.
  it("F3-A1-06 does not report successful onboarding after an opted-in weight fails to save", async () => {
    // The welcome claims itself first (F3-R5-02); a weight that then fails
    // gives the claim back, so the lifter isn't let in without it.
    const profile = query({ error: null });
    profile.update.mockImplementation(() => query({ data: [{ user_id: actor }], error: null }));
    const weights = [query({ data: [], error: null }), query({ data: null, error: unavailable })];
    const from = vi.fn((table: string) => (table === "profile" ? profile : weights.shift()!));
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    const result = await completeOnboarding({ bodyweightKg: 78, localDate: "2026-11-30" });
    expect(result).toEqual({ ok: false, error: "save" });
    expect(profile.update).toHaveBeenLastCalledWith({ onboarded_at: null });
  });

  it("finishes the welcome on a retry without a second weight", async () => {
    const profile = query({ error: null });
    profile.update.mockImplementation(() => query({ data: [{ user_id: actor }], error: null }));
    const found = query({ data: [{ id: "weight" }], error: null });
    const from = vi.fn((table: string) => (table === "profile" ? profile : found));
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    await expect(completeOnboarding({ bodyweightKg: 78, localDate: "2026-11-30" })).resolves.toEqual({ ok: true });
    expect(found.insert).not.toHaveBeenCalled();
    // The welcome is stamped by a conditional write (see F3-R4-03).
    expect(profile.update).toHaveBeenCalledWith(expect.objectContaining({ onboarded_at: expect.any(String) }));
  });

  it("F3-A1-07 does not overwrite omitted demographic fields during a display-name edit", async () => {
    const profile = query({ error: null });
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from: () => profile } });
    await updateProfileDetails({ displayName: "New name" });
    expect(profile.upsert).toHaveBeenCalledWith({ user_id: actor, display_name: "New name" });
  });

  it("F3-A1-08 does not insert at position zero when reading the last template failed", async () => {
    const read = query({ data: null, error: unavailable });
    const write = query({ data: { id: sessionId }, error: null });
    const from = vi.fn().mockReturnValueOnce(read).mockReturnValueOnce(write);
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    await createTemplate({ name: "New split" }).catch(() => {});
    expect(write.insert).not.toHaveBeenCalledWith(expect.objectContaining({ position: 0 }));
  });

  it("F3-A1-09 keeps a saved movement visible to callers when its optional history lookup fails", async () => {
    const write = query({ data: { id: exerciseId }, error: null });
    const from = vi.fn().mockReturnValue(write);
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    mocks.lastPerformances.mockRejectedValue(unavailable);
    await expect(addSessionExercise({ sessionId, exerciseId })).resolves.toMatchObject({ id: exerciseId });
  });

  // Rewritten against the fix: the new link is withdrawn when the stale
  // ones can't be retired (its token was never handed out).
  it("F3-A1-10 surfaces a failure to retire stale device links", async () => {
    const write = query({ data: { id: "new-link" }, error: null });
    const read = query({ data: null, error: unavailable });
    const withdraw = query({ error: null });
    const from = vi.fn().mockReturnValueOnce(write).mockReturnValueOnce(read).mockReturnValueOnce(withdraw);
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    const result = await linkWatch().then(() => "linked", (error: unknown) => error);
    expect(result).toBe(unavailable);
    expect(withdraw.delete).toHaveBeenCalled();
    expect(withdraw.eq).toHaveBeenCalledWith("id", "new-link");
  });

  it("stops an outbox write queued for a different signed-in account", async () => {
    const from = vi.fn();
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    await expect(replaySet({
      id: sessionId, sessionExerciseId: exerciseId, userId: sessionId, setNumber: 1,
      weightKg: 40, reps: 8, rpe: null, isWarmup: false,
    })).resolves.toMatchObject({ ok: false, wrongAccount: true });
    expect(from).not.toHaveBeenCalled();
  });

  it("F3-A1-21 distinguishes a failed program-day read from a missing program day", async () => {
    const from = vi.fn(() => query({ data: null, error: unavailable }));
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from } });
    await expect(skipWorkout({ programDayId: sessionId })).rejects.toBe(unavailable);
    expect(from).not.toHaveBeenCalledWith("program_skip");
  });
});

describe("notifications", () => {
  // Rewritten against the fix: saving and taking the endpoint off any other
  // account is one transaction (claim_push_subscription), so it can't half-happen.
  it("F3-A1-11 moves this browser's push subscription in one step, or fails", async () => {
    const rpc = vi.fn().mockResolvedValue({ data: null, error: unavailable });
    const from = vi.fn();
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { rpc, from } });
    await expect(savePushSubscription({
      endpoint: "https://fcm.googleapis.com/fcm/send/qa-fixture",
      p256dh: "fixture-p256dh",
      auth: "fixture-auth",
    })).rejects.toBe(unavailable);
    expect(rpc).toHaveBeenCalledWith("claim_push_subscription", expect.objectContaining({
      p_endpoint: "https://fcm.googleapis.com/fcm/send/qa-fixture",
    }));
    expect(from).not.toHaveBeenCalled();
    expect(mocks.service).not.toHaveBeenCalled();
  });

  it("F3-A1-12 distinguishes a failed test-push lookup from a missing subscription", async () => {
    const lookup = query({ data: null, error: unavailable });
    mocks.context.mockResolvedValue({ user: { id: actor }, supabase: { from: () => lookup } });
    const result = await sendTestPush().catch(() => ({ ok: false, error: "read_failed" }));
    expect(lookup.select).toHaveBeenCalled();
    expect(result).not.toEqual({ ok: false, error: "no_subscription" });
  });
});
