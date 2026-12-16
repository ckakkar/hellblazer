// Adopted from QA round 3 (F3-R3-01 and the 2.9 payload contracts).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { unavailable } from "@/lib/audit/db-double";
import { hashWatchToken } from "@/lib/watch/token";

const mocks = vi.hoisted(() => ({ service: vi.fn() }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));

import { GET as phoneSnapshot } from "@/app/api/device/snapshot/route";
import { GET as watchState } from "@/app/api/watch/[action]/route";

const actor = "00000000-0000-4000-8000-00000000000a";
const other = "00000000-0000-4000-8000-00000000000b";
const day = "2026-12-16";
const now = `${day}T08:00:00Z`;
const phone = "p".repeat(43);
const watch = "w".repeat(43);
const bench = "Barbell Bench Press";
type Row = Record<string, unknown>;

function fixture({ failLevel = false, withLevel = true } = {}) {
  const tables: Record<string, Row[]> = {
    watch_link: [
      { id: "phone-a", user_id: actor, kind: "phone", token_hash: hashWatchToken(phone), last_seen_at: now },
      { id: "watch-a", user_id: actor, kind: "watch", token_hash: hashWatchToken(watch), last_seen_at: now },
    ],
    profile: [
      { user_id: actor, sex: "male", birth_year: 1996 },
      { user_id: other, sex: "female", birth_year: 1966 },
    ],
    bodyweight_log: [
      { user_id: actor, weight_kg: 80, date: day },
      { user_id: other, weight_kg: 125, date: day },
    ],
    workout_template: [
      { id: "qa-template-own", user_id: actor, name: "QA own template", template_exercise: [{ id: "qa-move" }], position: 1 },
      { id: "qa-template-other", user_id: other, name: "QA other template", template_exercise: [], position: 0 },
    ],
    template_exercise: [
      { id: "qa-move", template_id: "qa-template-own", user_id: actor, exercise_id: "bench", position: 0, target_sets: 3, target_rep_range: "5–8", rest_seconds: 90, exercise: { name: bench } },
    ],
    v_session_summary: [
      { user_id: actor, title: "QA bench day", session_date: day, working_sets: 3, program_id: null, planned_per_week: null, created_at: now },
      { user_id: other, title: "QA other workout", session_date: day, working_sets: 9, program_id: null, planned_per_week: null, created_at: now },
    ],
  };
  const levelRows = [
    ...(withLevel ? [{ exercise_id: "bench", exercise_name: bench, session_id: "own", session_date: day, weight_kg: 80, reps: 5, bodyweight_kg: 80, user_id: actor }] : []),
    { exercise_id: "bench", exercise_name: bench, session_id: "other", session_date: day, weight_kg: 300, reps: 8, bodyweight_kg: 125, user_id: other },
  ];
  function read(rows: Row[], error: unknown = null) {
    let hits = [...rows];
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { hits = hits.filter((row) => row[key] === value); return query; },
      is: (key: string, value: unknown) => { hits = hits.filter((row) => (row[key] ?? null) === value); return query; },
      lt: (key: string, value: string) => { hits = hits.filter((row) => String(row[key]) < value); return query; },
      lte: (key: string, value: string) => { hits = hits.filter((row) => String(row[key]) <= value); return query; },
      gte: (key: string, value: string) => { hits = hits.filter((row) => String(row[key]) >= value); return query; },
      gt: (key: string, value: number) => { hits = hits.filter((row) => Number(row[key]) > value); return query; },
      in: (key: string, values: unknown[]) => { hits = hits.filter((row) => values.includes(row[key])); return query; },
      order: () => query,
      limit: (n: number) => { hits = hits.slice(0, n); return query; },
      range: (from: number, to: number) => { hits = hits.slice(from, to + 1); return query; },
      maybeSingle: () => Promise.resolve({ data: hits[0] ?? null, error }),
      then: <T>(resolve: (result: { data: Row[]; error: unknown }) => T) => Promise.resolve({ data: hits, error }).then(resolve),
    };
    return query;
  }
  return {
    from: vi.fn((table: string) => read(tables[table] ?? [])),
    rpc: vi.fn((name: string, args: Row) => {
      if (name !== "level_sets") return read([]);
      return read(levelRows.filter((row) => row.user_id === args.p_user), failLevel ? unavailable : null);
    }),
  };
}

function phoneRequest(token?: string) {
  return new Request("https://fixture.invalid/api/device/snapshot", { headers: token ? { authorization: `Bearer ${token}` } : {} });
}
function watchRequest(token?: string) {
  return watchState(new Request("https://fixture.invalid/api/watch/state", { headers: token ? { authorization: `Bearer ${token}` } : {} }), {
    params: Promise.resolve({ action: "state" }),
  });
}
// QA's probe wrote each payload to a file; the adopted test only checks them.
function record(name: string, data: unknown) {
  void name;
  void data;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  return () => vi.useRealTimers();
});

describe("2.9-compatible watch and phone response contracts", () => {
  it("scopes the new level to the token's user and sends no legacy rank fields", async () => {
    const db = fixture();
    mocks.service.mockReturnValue(db);
    const [widgetRes, watchRes] = await Promise.all([phoneSnapshot(phoneRequest(phone)), watchRequest(watch)]);
    expect([widgetRes.status, watchRes.status]).toEqual([200, 200]);
    const [widget, state] = await Promise.all([widgetRes.json(), watchRes.json()]);
    expect(widget).not.toHaveProperty("fighter");
    expect(widget).toMatchObject({ level: { name: "Intermediate" }, workouts: [{ templateId: "qa-template-own" }], setsThisWeek: 3 });
    expect(state).toMatchObject({ you: { rank: null, level: { name: "Intermediate" }, last: { title: "QA bench day" } }, options: [{ templateId: "qa-template-own", plan: [{ name: bench }] }] });
    const levelUsers = db.rpc.mock.calls.filter(([name]) => name === "level_sets").map(([, params]) => params.p_user);
    expect(new Set(levelUsers)).toEqual(new Set([actor]));
    record("phone-payload.json", widget);
    record("watch-payload.json", state);
  });

  it("returns null level fields for a lifter with no eligible set", async () => {
    mocks.service.mockReturnValue(fixture({ withLevel: false }));
    const [widget, state] = await Promise.all([phoneSnapshot(phoneRequest(phone)).then((r) => r.json()), watchRequest(watch).then((r) => r.json())]);
    expect(widget).not.toHaveProperty("fighter");
    expect(widget).toMatchObject({ level: null });
    expect(state.you).toMatchObject({ rank: null, level: null });
  });

  it("rejects a missing token and rejects the other device's token before reading levels", async () => {
    const db = fixture();
    mocks.service.mockReturnValue(db);
    const responses = await Promise.all([phoneSnapshot(phoneRequest()), phoneSnapshot(phoneRequest(watch)), watchRequest(), watchRequest(phone)]);
    expect(responses.map((r) => r.status)).toEqual([401, 401, 401, 401]);
    expect(db.rpc).not.toHaveBeenCalled();
  });

  it("preserves today's watch start plan when only the level read fails", async () => {
    mocks.service.mockReturnValue(fixture({ failLevel: true }));
    const response = await watchRequest(watch);
    expect(response.status).toBe(200);
    const state = await response.json();
    expect(state).toMatchObject({ options: [{ templateId: "qa-template-own", plan: [{ name: bench }] }], week: { sets: 3 } });
    record("watch-level-outage-payload.json", state);
  });

  it("F3-R3-01 keeps the existing widget updates available during a strength-level outage", async () => {
    mocks.service.mockReturnValue(fixture({ failLevel: true }));
    const response = await phoneSnapshot(phoneRequest(phone));
    expect.soft(response.status).toBe(200);
    const body = await response.json();
    expect(body).not.toHaveProperty("fighter");
    expect(body).toMatchObject({ workouts: [{ templateId: "qa-template-own" }], setsThisWeek: 3 });
    // Absent, not null: null says "no level yet"; absent says "couldn't read
    // it", and the phone keeps the one it had.
    expect(body).not.toHaveProperty("level");
  });
});
