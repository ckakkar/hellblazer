import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { actor, query, sessionId, unavailable } from "./db-double";

// The Fatty 3 server audit (A1, by QA): each finding's repro for the API
// routes, kept so the fix stays fixed. A case whose double modelled the code
// before its fix is rewritten against the fix (said where).

const mocks = vi.hoisted(() => ({
  context: vi.fn(),
  cookieClient: vi.fn(),
  service: vi.fn(),
  session: vi.fn(),
  fonts: vi.fn(),
  apnsConfigured: vi.fn(),
  sendApns: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ getAuthedContext: mocks.context }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.cookieClient }));
vi.mock("@/lib/supabase/service", () => ({ createServiceClient: mocks.service }));
vi.mock("@/lib/settings", () => ({ getToday: () => "2026-11-30", getUnit: () => "kg", getAccent: () => "red" }));
vi.mock("@/lib/data/profile", () => ({ getProfile: () => null }));
vi.mock("@/lib/data/sessions", () => ({ getSessionDetail: mocks.session }));
vi.mock("@/lib/share-card-fonts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/share-card-fonts")>()),
  loadFonts: mocks.fonts,
}));
vi.mock("@/lib/push", () => ({ pushConfigured: () => false, sendPush: vi.fn() }));
vi.mock("@/lib/apns", () => ({ apnsConfigured: mocks.apnsConfigured, sendApns: mocks.sendApns }));
vi.mock("@/lib/apple", () => ({ exchangeAppleCode: vi.fn() }));

import { GET as workoutCard } from "@/app/api/share/[id]/route";
import { GET as weekCard } from "@/app/api/share/week/route";
import { GET as reminders } from "@/app/api/cron/reminders/route";
import { GET as exportCsv } from "@/app/api/export/route";
import { POST as report } from "@/app/api/report/route";
import { GET as callback } from "@/app/auth/callback/route";
import { POST as native } from "@/app/auth/native/route";

const origin = "https://fatty.test";
const weekUrl = `${origin}/api/share/week?week=2026-11-30`;
const cronUrl = `${origin}/api/cron/reminders`;

beforeEach(() => {
  vi.resetAllMocks();
  mocks.apnsConfigured.mockReturnValue(false);
  // The real bundled fonts, the same buffers for every card, as in production.
  mocks.fonts.mockImplementation(async () =>
    (await vi.importActual<typeof import("@/lib/share-card-fonts")>("@/lib/share-card-fonts")).loadFonts(),
  );
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

function weekContext(historyError: unknown = null) {
  mocks.context.mockResolvedValue({
    user: { id: actor },
    supabase: { from: vi.fn((table: string) => {
      const read = query({ data: [], error: null });
      if (table === "program") read.maybeSingle.mockResolvedValue({ data: null, error: null });
      if (table === "v_session_summary" && historyError) {
        read.lte.mockReturnValue(query({ data: null, error: historyError }));
      }
      return read;
    }) },
  });
}

describe("authenticated share cards", () => {
  it("F3-A1-13 makes both user-specific image responses private and non-storable", async () => {
    vi.stubEnv("NODE_ENV", "production");
    mocks.session.mockResolvedValue({ date: "2026-11-30", duration_min: 20, title: "QA workout", session_exercise: [] });
    weekContext();
    const [workout, week] = await Promise.all([
      workoutCard(new Request(`${origin}/api/share/${sessionId}`), { params: Promise.resolve({ id: sessionId }) }),
      weekCard(new Request(weekUrl)),
    ]);
    const policies = [workout, week].map((res) => res.headers.get("cache-control"));
    await Promise.all([workout.arrayBuffer(), week.arrayBuffer()]);
    expect([workout.status, week.status]).toEqual([200, 200]);
    for (const policy of policies) {
      expect.soft(policy).toContain("no-store");
      expect.soft(policy).not.toContain("public");
    }
  });

  it("F3-A1-14 refuses to render a misleading week card when the streak history failed to load", async () => {
    weekContext(unavailable);
    const res = await weekCard(new Request(weekUrl)).catch(() => new Response(null, { status: 500 }));
    await res.arrayBuffer().catch(() => null);
    expect(res.status).toBeGreaterThanOrEqual(500);
  });

  // Rewritten against the fix: the fonts are in the repo (assets/fonts) and
  // read from disk, so there's no outage to fall back from. This renders the
  // weekly card with the real files.
  it("F3-A1-20 renders the weekly card with the bundled fonts", async () => {
    // As F3-A1-13 renders: the image renderer set up under production
    // settings breaks on a render under test settings in the same process,
    // a switch only a test makes.
    vi.stubEnv("NODE_ENV", "production");
    const real = await vi.importActual<typeof import("@/lib/share-card-fonts")>("@/lib/share-card-fonts");
    const fonts = await real.loadFonts();
    expect(fonts.text.byteLength).toBeGreaterThan(50_000);
    expect(fonts.display.byteLength).toBeGreaterThan(50_000);
    expect(fonts.mono.byteLength).toBeGreaterThan(50_000);
    weekContext();
    const response = await weekCard(new Request(weekUrl));
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  });

  it("rejects unsigned weekly card requests before reading card data", async () => {
    mocks.context.mockRejectedValue(new Error("Not authenticated"));
    expect((await weekCard(new Request(weekUrl))).status).toBe(401);
  });

  it("does not return an image if the account-scoped workout lookup returns no row", async () => {
    mocks.session.mockResolvedValue(null);
    const response = await workoutCard(new Request(`${origin}/api/share/${sessionId}`), {
      params: Promise.resolve({ id: sessionId }),
    });
    expect(response.status).toBe(404);
  });
});

describe("cron and telemetry", () => {
  it("F3-A1-15 marks a failed retention purge as an error even with push disabled", async () => {
    vi.stubEnv("CRON_SECRET", "unit-test-secret");
    const rpc = vi.fn().mockResolvedValue({ data: null, error: unavailable });
    mocks.service.mockReturnValue({ rpc });
    const response = await reminders(new NextRequest(cronUrl, { headers: { authorization: "Bearer unit-test-secret" } }))
      .catch(() => new Response(null, { status: 500 }));
    expect(rpc).toHaveBeenCalledWith("purge_deleted_sessions");
    expect(response.status).toBeGreaterThanOrEqual(500);
  });

  it("refuses to acquire a service client for a missing or wrong cron secret", async () => {
    vi.stubEnv("CRON_SECRET", "unit-test-secret");
    const response = await reminders(new NextRequest(cronUrl));
    expect(response.status).toBe(401);
    expect(mocks.service).not.toHaveBeenCalled();
  });

  // Rewritten against the fix: each device is checked as still this
  // lifter's just before the send, so the double honours the owner filter.
  it("F3-A1-23 does not send the old account's reminder after a phone changes accounts mid-run", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-30T16:00:00Z"));
    vi.stubEnv("CRON_SECRET", "unit-test-secret");
    mocks.apnsConfigured.mockReturnValue(true);
    mocks.sendApns.mockResolvedValue({ ok: true, gone: false });

    let owner = actor;
    const token = "fixture-apns-token";
    const from = (table: string) => {
      if (table === "apns_device") {
        const filters: Record<string, unknown> = {};
        const read = query(() => ({
          data: filters.user_id !== undefined && filters.user_id !== owner ? [] : [{ user_id: owner, token, timezone: "UTC" }],
          error: null,
        }));
        read.eq.mockImplementation((column: string, value: unknown) => {
          filters[column] = value;
          return read;
        });
        return Object.assign(read, {
          range: vi.fn(async (start: number) => ({
            data: start === 0 ? [{ user_id: owner, token, timezone: "UTC" }] : [], error: null,
          })),
        });
      }
      if (table === "profile") return query(() => {
        owner = "00000000-0000-4000-8000-00000000000e"; // the phone signed into its next account
        return { data: [{ user_id: actor, reminder_hour: 18, weekly_recap: false }], error: null };
      });
      if (table === "program") return query({ data: {
        id: sessionId, name: "Account A's private program", start_date: "2026-11-30", duration_weeks: 4,
        program_day: [{ id: sessionId, workout_template: { name: "QA lift" } }],
      }, error: null });
      return query({ data: [], error: null });
    };
    mocks.service.mockReturnValue({ from, rpc: vi.fn().mockResolvedValue({ data: 0, error: null }) });

    const response = await reminders(new NextRequest(cronUrl, { headers: { authorization: "Bearer unit-test-secret" } }));
    expect(owner).not.toBe(actor);
    expect(await response.json()).toMatchObject({ ok: true, failed: 0 });
    expect(mocks.sendApns).not.toHaveBeenCalled();
  });

  it("F3-A1-16 rejects an oversized telemetry request instead of reading it and dropping it as successful", async () => {
    const response = await report(new Request(`${origin}/api/report`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "render-error", route: `/${"x".repeat(8100)}` }),
    }));
    expect(response.status).toBe(413);
  });
});

describe("auth and export", () => {
  it.each(["browser", "native"])("F3-A1-17 preserves onboarding routing on a %s callback profile-read failure", async (flow) => {
    const profile = query({ data: null, error: unavailable });
    mocks.cookieClient.mockResolvedValue({
      from: () => profile,
      auth: {
        exchangeCodeForSession: vi.fn().mockResolvedValue({ error: null }),
        signInWithIdToken: vi.fn().mockResolvedValue({ data: { user: { id: actor } }, error: null }),
      },
    });
    const response = await (flow === "browser"
      ? callback(new Request(`${origin}/auth/callback?code=fixture`))
      : native(new Request(`${origin}/auth/native`, {
        method: "POST", headers: { origin },
        body: JSON.stringify({ provider: "google", idToken: "x".repeat(32), nonce: "n".repeat(32) }),
      }))).catch(() => new Response(null, { status: 500 }));
    expect(profile.maybeSingle).toHaveBeenCalled();
    const redirect = flow === "browser" ? response.headers.get("location") :
      (response.ok ? (await response.json()).redirect : null);
    expect(String(redirect)).not.toMatch(/\/welcome$/);
  });

  it("refuses a cross-origin native sign-in before creating an auth client", async () => {
    const response = await native(new Request(`${origin}/auth/native`, {
      method: "POST", headers: { origin: "https://other.test" }, body: "{}",
    }));
    expect(response.status).toBe(403);
    expect(mocks.cookieClient).not.toHaveBeenCalled();
  });

  it("exports no private workout data without an authenticated user", async () => {
    const from = vi.fn();
    mocks.cookieClient.mockResolvedValue({ from, auth: { getUser: async () => ({ data: { user: null } }) } });
    expect((await exportCsv()).status).toBe(401);
    expect(from).not.toHaveBeenCalled();
  });

  // Rewritten against the fix: pages are keyed by the last id (keyset), so the
  // double is a table read in id order after the id given, a page at a time.
  function setsTable(rows: { id: string; created_at: string; [k: string]: unknown }[], page: (after: string | null) => unknown) {
    return () => {
      let after: string | null = null;
      const read = {
        select: () => read,
        order: () => read,
        limit: () => read,
        gt: (_column: string, value: string) => {
          after = value;
          return read;
        },
        then: (ok: (v: unknown) => unknown, bad?: (e: unknown) => unknown) => Promise.resolve(page(after)).then(ok, bad),
      };
      return read;
    };
  }

  it("returns an export failure instead of a partial CSV when a page read fails", async () => {
    const rows = [{ id: "a", created_at: "1", set_number: 1 }, { id: "b", created_at: "2", set_number: 2 }];
    let pages = 0;
    const from = setsTable(rows, (after) =>
      pages++ === 0 ? { data: rows.filter((r) => !after || r.id > after).slice(0, 1), error: null } : { data: null, error: unavailable },
    );
    mocks.cookieClient.mockResolvedValue({ from, auth: { getUser: async () => ({ data: { user: { id: actor } } }) } });
    const response = await exportCsv();
    expect(pages).toBe(2);
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("Export failed");
  });

  it("F3-A1-22 includes a surviving set when an earlier set disappears between export pages", async () => {
    const rows: { id: string; created_at: string; [k: string]: unknown }[] = [
      { id: "a", created_at: "1", set_number: 1 },
      { id: "b", created_at: "2", set_number: 2, session_exercise: { exercise: { name: "Surviving set" } } },
    ];
    const from = setsTable(rows, (after) => {
      const data = rows.filter((r) => !after || r.id > after).slice(0, 1); // a server cap of 1
      if (!after) rows.shift(); // another device deleted the earlier set
      return { data, error: null };
    });
    mocks.cookieClient.mockResolvedValue({ from, auth: { getUser: async () => ({ data: { user: { id: actor } } }) } });
    const response = await exportCsv();
    expect(response.status).toBe(200);
    const csv = await response.text();
    expect(csv).toContain("Surviving set");
    expect(csv.trim().split("\n")).toHaveLength(3);
  });
});
