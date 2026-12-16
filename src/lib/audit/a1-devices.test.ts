import { beforeEach, describe, expect, it, vi } from "vitest";
import { actor, exerciseId, query, sessionId, unavailable } from "./db-double";

// The Fatty 3 server audit (A1, by QA): the device endpoints' repros, kept so
// the fixes stay fixed.

const mocks = vi.hoisted(() => ({ service: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));
vi.mock("@/lib/widget-push", () => ({ refreshWidgets: vi.fn(), widgetDevices: async () => [] }));
vi.mock("next/server", () => ({ after: vi.fn() }));

import { POST as finishPhone } from "@/app/api/device/finish/route";
import { GET as snapshot } from "@/app/api/device/snapshot/route";
import { POST as writeWatch } from "@/app/api/watch/[action]/route";
import { hashWatchToken } from "@/lib/watch/token";

const token = "fixture-device-token-that-never-leaves-qa";
const setId = "00000000-0000-4000-8000-00000000000d";

function request(path: string, body?: object) {
  return new Request(`https://fatty.test${path}`, {
    method: body ? "POST" : "GET",
    headers: { authorization: `Bearer ${token}` },
    body: body ? JSON.stringify(body) : undefined,
  });
}

function link() {
  return query({ data: { id: "qa-link", user_id: actor, last_seen_at: new Date().toISOString() }, error: null });
}

beforeEach(() => vi.resetAllMocks());

describe("phone finish", () => {
  it("F3-A1-18 acknowledges a committed finish even if the optional watch-state refresh fails", async () => {
    const workout = {
      id: sessionId, title: "QA recovery workout", created_at: new Date(Date.now() - 30 * 60_000).toISOString(),
      finished_at: null as string | null,
    };
    const movement = {
      id: exerciseId, exercise_id: exerciseId, exercise: { name: "Bench Press" },
      set: [{ id: setId, set_number: 1, weight_kg: 60, reps: 8, is_warmup: false }],
    };
    const querySession = () => {
      const row = query(() => ({ data: workout.finished_at ? null : workout, error: null }));
      row.update.mockImplementation((patch: { finished_at: string }) => query(() => {
        workout.finished_at = patch.finished_at;
        return { error: null };
      }));
      return row;
    };
    const from = vi.fn((table: string) => {
      switch (table) {
        case "watch_link": return link();
        case "session": return querySession();
        case "session_exercise": return query({ data: [movement], error: null });
        case "set": return query({ data: [{ rpe: 7 }], error: null });
        case "program": return query({ data: null, error: unavailable });
        default: return query({ data: [], error: null });
      }
    });
    mocks.service.mockReturnValue({ from, rpc: vi.fn().mockResolvedValue({ data: [], error: null }) });

    const first = await finishPhone(request("/api/device/finish", {}));
    expect(workout.finished_at).toEqual(expect.any(String));
    const firstBody = await first.json();
    if (first.status !== 200 || firstBody.status !== "finished") {
      const retry = await finishPhone(request("/api/device/finish", {}));
      expect.soft((await retry.json()).status).toBe("finished");
    }
    expect(firstBody).toMatchObject({ status: "finished", sessionId });
  });
});

describe("watch set retry and authentication", () => {
  const save = () => writeWatch(request("/api/watch/set", {
    id: setId, sessionExerciseId: exerciseId, setNumber: 1, weight: 60, reps: 8,
  }), { params: Promise.resolve({ action: "set" }) });

  it("F3-A1-19 treats simultaneous retries of an identical set as an idempotent success", async () => {
    const savedIds = new Set<string>();
    let firstUpdateDone: () => void = () => {};
    const bothUpdates = new Promise<void>((resolve) => { firstUpdateDone = resolve; });
    let updateCount = 0;
    const setQuery = () => {
      const row = query({ error: null });
      row.update.mockReturnValue(query(async () => {
        updateCount++;
        const data = savedIds.has(setId) ? [{ id: setId }] : [];
        if (updateCount === 2) firstUpdateDone();
        await bothUpdates;
        return { data, error: null };
      }));
      row.insert.mockImplementation(({ id }: { id: string }) => query(() => {
        if (savedIds.has(id)) return { error: { code: "23505", message: "duplicate id" } };
        savedIds.add(id);
        return { error: null };
      }));
      return row;
    };
    const from = vi.fn((table: string) => {
      if (table === "watch_link") return link();
      if (table === "session_exercise") return query({ data: { id: exerciseId }, error: null });
      if (table === "set") return setQuery();
      throw new Error(`Unexpected ${table} lookup`);
    });
    mocks.service.mockReturnValue({ from });

    const replies = await Promise.all([save(), save()]);
    expect([...savedIds]).toEqual([setId]);
    expect(replies.map(({ status }) => status).sort()).toEqual([200, 200]);
  });

  it("retries a watch set when its owner lookup fails and performs no mutation", async () => {
    const credential = link();
    const lookup = query({ data: null, error: unavailable });
    const from = vi.fn((table: string) => table === "watch_link" ? credential : lookup);
    mocks.service.mockReturnValue({ from });
    const response = await save();
    expect(response.status).toBe(500);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(credential.eq).toHaveBeenCalledWith("token_hash", hashWatchToken(token));
    expect(credential.eq).toHaveBeenCalledWith("kind", "watch");
    expect(lookup.eq).toHaveBeenCalledWith("user_id", actor);
    expect(from).not.toHaveBeenCalledWith("set");
  });

  it("does not produce a replacement phone snapshot on a device-link read outage", async () => {
    const credential = query({ data: null, error: unavailable });
    const from = vi.fn(() => credential);
    mocks.service.mockReturnValue({ from });
    const response = await snapshot(request("/api/device/snapshot"));
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
    expect(credential.eq).toHaveBeenCalledWith("kind", "phone");
    expect(from).toHaveBeenCalledTimes(1);
  });
});
