// Adopted from QA round 4 (F3-R4-03): two welcome forms pass the first
// read together; the database's conditional write decides which one lands.
import { expect, it, vi } from "vitest";
import { actor, query } from "@/lib/audit/db-double";

const mocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/lib/auth", () => ({ getAuthedContext: mocks.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { completeOnboarding } from "@/lib/actions/profile";

it("F3-R4-03 keeps a completed welcome profile when two forms pass the initial read together", async () => {
  const row = { display_name: "Cyrus", onboarded_at: null as string | null };
  const twoReads = Promise.withResolvers<void>();
  const primaryWrite = Promise.withResolvers<void>();
  let reads = 0;
  const from = vi.fn(() => {
    const profile = query({ error: null });
    profile.maybeSingle.mockImplementation(async () => {
      const snapshot = { onboarded_at: row.onboarded_at };
      if (++reads === 2) twoReads.resolve();
      await twoReads.promise;
      return { data: snapshot, error: null };
    });
    // Postgres re-checks `onboarded_at is null` on the row the first write
    // committed, so the second (the stale Skip) matches nothing.
    profile.update.mockImplementation((patch: { display_name?: string; onboarded_at: string }) => query(async () => {
      if (patch.display_name === "Cyrus") await primaryWrite.promise;
      const ok = row.onboarded_at == null;
      if (ok) Object.assign(row, patch);
      if (patch.display_name === "Newly chosen name") primaryWrite.resolve();
      return { data: ok ? [{ user_id: actor }] : [], error: null };
    }));
    profile.upsert.mockImplementation((patch: Record<string, unknown>, opts?: { ignoreDuplicates?: boolean }) => query(async () => {
      if (!opts?.ignoreDuplicates) Object.assign(row, patch);
      return { error: null };
    }));
    return profile;
  });
  mocks.auth.mockResolvedValue({ user: { id: actor }, supabase: { from } });
  await Promise.all([
    completeOnboarding({ displayName: "Newly chosen name" }),
    completeOnboarding({ displayName: "Cyrus", sex: null, birthDate: null, heightCm: null }),
  ]);
  expect(row.display_name).toBe("Newly chosen name");
});
