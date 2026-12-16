import { expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const db = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));
vi.mock("@/lib/settings", () => ({ getToday: async () => "2026-12-16" }));
vi.mock("@/components/ui/link-pending", () => ({ LinkPending: ({ children }: { children: React.ReactNode }) => children }));

import { LiftTrends } from "@/components/charts/lift-trends";
import { getTopLiftTrends } from "@/lib/data/analytics";

it("F3-R2-07 does not label a May PR as a training session in the December 12-week window", async () => {
  const lift = {
    exercise_id: "bench", exercise_name: "Barbell Bench Press", sessions_logged: 20,
    last_est_1rm: 100, best_est_1rm: 100,
  };
  db.rpc.mockResolvedValue({ data: [lift], error: null });
  const allPoints = [{ exercise_id: lift.exercise_id, session_date: "2026-05-01", best_est_1rm: 100 }];
  db.from.mockImplementation((table: string) => {
    let since = "";
    let page: [number, number] | undefined;
    const query = {
      select: () => query,
      in: () => query,
      gte: (_column: string, date: string) => { since = date; return query; },
      order: () => query,
      // A real page: selectAll asks again after a short one.
      range: (from: number, to: number) => { page = [from, to]; return query; },
      then: (resolve: (result: unknown) => unknown) => Promise.resolve(resolve({
        data: table === "exercise" ? [{ id: lift.exercise_id, mechanic: "compound" }]
          : allPoints.filter((row) => row.session_date >= since).slice(page?.[0] ?? 0, page ? page[1] + 1 : undefined),
        error: null,
      })),
    };
    return query;
  });
  const trends = await getTopLiftTrends(3, 12);
  const html = renderToStaticMarkup(<LiftTrends lifts={trends} unit="kg" />);
  expect.soft(html).not.toContain("New this block");
  expect(html).not.toContain("One session");
});
