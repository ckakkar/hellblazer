// Adopted from QA's R1 re-verify (.team/qa/r1/lifecycle.audit.test.ts):
// F3-A1-02 and F3-R1-01, with the double extended to model the token row's
// delete and a run where every write fails.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { actor, query, unavailable } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ authed: vi.fn(), service: vi.fn(), revoke: vi.fn() }));

vi.mock("@/lib/auth", () => ({
  FRESH_SIGN_IN_MS: 600_000,
  getAuthedContext: mocks.authed,
  signedInWithin: async () => true,
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));
vi.mock("@/lib/apple", () => ({ revokeAppleToken: mocks.revoke, exchangeAppleCode: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(`Redirect ${path}`);
  },
}));

import { deleteAccount } from "@/lib/actions/account";

beforeEach(() => vi.resetAllMocks());

type Token = { refresh_token: string; revoked_at: string | null } | null;

function appleFixtures(options: { markerError?: unknown; deleteError?: unknown; failedDeletes?: number } = {}) {
  let token: Token = { refresh_token: "fixture-revoked-token", revoked_at: null };
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  for (let i = 0; i < (options.failedDeletes ?? 2); i++) deleteUser.mockResolvedValueOnce({ error: unavailable });
  // A write matches the row only when every filter it was given does.
  const matches = (calls: unknown[][]) =>
    token !== null &&
    calls.every(([column, value]) =>
      column === "user_id" ? value === actor : column === "refresh_token" ? value === token!.refresh_token : false,
    );
  const from = vi.fn(() => {
    const read = query(() => ({ data: token ? { ...token } : null, error: null }));
    read.update.mockImplementation((patch: { revoked_at: string }) => {
      const write = query(() => {
        if (options.markerError) return { error: options.markerError };
        if (matches(write.eq.mock.calls)) token = { ...token!, ...patch };
        return { error: null };
      });
      return write;
    });
    read.delete.mockImplementation(() => {
      const write = query(() => {
        if (options.deleteError) return { error: options.deleteError };
        if (matches(write.eq.mock.calls)) token = null;
        return { error: null };
      });
      return write;
    });
    return read;
  });
  mocks.service.mockReturnValue({ from, auth: { admin: { deleteUser } } });
  mocks.authed.mockResolvedValue({
    user: { id: actor, identities: [{ provider: "apple", last_sign_in_at: new Date().toISOString() }] },
    supabase: { auth: { signOut: async () => ({ error: null }) } },
  });
  return {
    deleteUser,
    rotate: () => {
      token = { refresh_token: "fixture-new-token", revoked_at: null };
    },
    token: () => token,
  };
}

describe("F3-A1-02: deletion recovers when the revoke can't be marked", () => {
  it("drops the revoked token's row when the mark fails, so a retry deletes without Apple", async () => {
    const { deleteUser, token } = appleFixtures({ markerError: unavailable });
    // Apple lets go now, then is unreachable on the retry.
    mocks.revoke.mockResolvedValueOnce(true).mockResolvedValue(false);
    await expect(deleteAccount()).resolves.toMatchObject({ ok: false });
    expect(deleteUser).toHaveBeenCalledTimes(2);
    expect(token()).toBeNull();
    // Right after a fresh Apple sign-in, the account goes, with the manual steps shown.
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=apple");
    expect(deleteUser).toHaveBeenCalledTimes(3);
    expect(mocks.revoke).toHaveBeenCalledTimes(1);
  });

  it("asks Apple again when no write landed at all, and finishes once Apple answers", async () => {
    const { deleteUser } = appleFixtures({ markerError: unavailable, deleteError: unavailable });
    mocks.revoke.mockResolvedValue(true);
    await expect(deleteAccount()).resolves.toMatchObject({ ok: false });
    // Revoking a revoked token is a no-op at Apple (RFC 7009): the retry goes through.
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=1");
    expect(deleteUser).toHaveBeenCalledTimes(3);
    expect(mocks.revoke.mock.calls).toEqual([["fixture-revoked-token"], ["fixture-revoked-token"]]);
  });
});

describe("F3-R1-01: a token kept during deletion is revoked too", () => {
  it("marks only the token Apple revoked, and revokes the newer one before the retry deletes", async () => {
    const { rotate, token } = appleFixtures();
    // Another device signs in with Apple while the first revoke is in flight.
    mocks.revoke
      .mockImplementationOnce(async () => {
        rotate();
        return true;
      })
      .mockResolvedValue(true);
    const first = await deleteAccount();
    expect(first.ok).toBe(false);
    expect(mocks.revoke.mock.calls).toEqual([["fixture-revoked-token"], ["fixture-new-token"]]);
    expect(token()).toMatchObject({ refresh_token: "fixture-new-token", revoked_at: expect.any(String) });
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=1");
    expect(mocks.revoke).toHaveBeenCalledTimes(2);
  });

  it("revokes the newer token before deleting when the delete goes through first time", async () => {
    const { rotate, deleteUser } = appleFixtures({ failedDeletes: 0 });
    mocks.revoke
      .mockImplementationOnce(async () => {
        rotate();
        return true;
      })
      .mockResolvedValue(true);
    await expect(deleteAccount()).rejects.toThrow("Redirect /?deleted=1");
    expect(mocks.revoke.mock.calls).toEqual([["fixture-revoked-token"], ["fixture-new-token"]]);
    expect(deleteUser).toHaveBeenCalledTimes(1);
  });
});
