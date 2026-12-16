import { beforeEach, describe, expect, it, vi } from "vitest";
import { actor, query, unavailable } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ authed: vi.fn(), service: vi.fn(), revoke: vi.fn() }));

vi.mock("@/lib/auth", () => ({
  FRESH_SIGN_IN_MS: 600_000,
  getAuthedContext: mocks.authed,
  signedInWithin: async () => true,
}));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));
vi.mock("@/lib/apple", () => ({ revokeAppleToken: mocks.revoke }));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(`Redirect ${path}`); },
}));

import { deleteAccount } from "@/lib/actions/account";

beforeEach(() => vi.resetAllMocks());

function deletionFixture(failReadNumber?: number) {
  let token = { refresh_token: "apple-token-a", revoked_at: null as string | null };
  let reads = 0;
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  mocks.authed.mockResolvedValue({
    user: { id: actor, identities: [{ provider: "apple", last_sign_in_at: new Date().toISOString() }] },
    supabase: { auth: { signOut: vi.fn().mockResolvedValue({ error: null }) } },
  });
  mocks.service.mockReturnValue({
    auth: { admin: { deleteUser } },
    from: () => {
      const read = query(() => {
        reads += 1;
        if (reads === failReadNumber) return { data: null, error: unavailable };
        return { data: { ...token }, error: null };
      });
      read.update.mockImplementation((patch: { revoked_at: string }) => {
        const update = query(() => {
          const filters = new Map(update.eq.mock.calls.map(([key, value]) => [key, value]));
          if (filters.get("user_id") === actor && filters.get("refresh_token") === token.refresh_token) {
            token = { ...token, ...patch };
          }
          return { error: null };
        });
        return update;
      });
      return read;
    },
  });
  return {
    deleteUser,
    rotate: (refresh_token: string) => { token = { refresh_token, revoked_at: null }; },
    token: () => token,
  };
}

describe("F3-R2-01: deletion with a replacement Apple token still active", () => {
  it("blocks deletion when the post-revoke verification read fails", async () => {
    const { deleteUser, rotate, token } = deletionFixture(2);
    mocks.revoke.mockImplementationOnce(async () => {
      rotate("apple-token-b");
      return true;
    });
    const result = await deleteAccount().catch((error: Error) => error.message);
    expect(mocks.revoke.mock.calls).toEqual([["apple-token-a"]]);
    expect(token()).toEqual({ refresh_token: "apple-token-b", revoked_at: null });
    expect.soft(deleteUser).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false });
  });

  it("blocks deletion when a successful read confirms another unrevoked token after two rounds", async () => {
    const { deleteUser, rotate, token } = deletionFixture();
    mocks.revoke.mockImplementationOnce(async () => {
      rotate("apple-token-b");
      return true;
    }).mockImplementationOnce(async () => {
      rotate("apple-token-c");
      return true;
    });
    const result = await deleteAccount().catch((error: Error) => error.message);
    expect(mocks.revoke.mock.calls).toEqual([["apple-token-a"], ["apple-token-b"]]);
    expect(token()).toEqual({ refresh_token: "apple-token-c", revoked_at: null });
    expect.soft(deleteUser).not.toHaveBeenCalled();
    expect(result).toMatchObject({ ok: false });
  });
});
