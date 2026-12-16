import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getToday } from "@/lib/settings";

export const dynamic = "force-dynamic";

const EXPORT_PAGE = 1000;

/** RFC-4180 CSV cell: quote when it contains a comma, quote or line break. */
function cell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/**
 * A cell of free text the lifter typed (a session title, an exercise name).
 * Spreadsheets run a cell that starts with = + - @ (or a tab or CR) as a
 * formula, so those get a leading apostrophe, which shows as plain text.
 */
function text(v: string | null | undefined): string {
  const s = v ?? "";
  return cell(/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
}

type ExportRow = {
  id: string;
  set_number: number | null;
  weight_kg: number | null;
  reps: number | null;
  rpe: number | null;
  is_warmup: boolean | null;
  kind: string | null;
  created_at: string;
  session_exercise: {
    exercise: { name: string | null; primary_muscle: string | null } | null;
    session: { date: string | null; title: string | null } | null;
  } | null;
};

/**
 * Streams the signed-in lifter's entire set log as a CSV download. The proxy
 * doesn't run on /api routes, so this authenticates on its own; RLS still
 * scopes every row to the caller. All weights are canonical kg.
 */
export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Unauthorized", { status: 401 });

  // Paged: PostgREST caps a single response (1,000 rows by default), and one
  // unpaged read silently exported only the oldest sets once a lifter had
  // more. Each page starts after the last id the one before ended on
  // (keyset), never at a row count: a set deleted on another device mid-export
  // would shift every later offset by one and drop a set that's still there.
  // Sorted by when each set was logged once all are in.
  const rows: ExportRow[] = [];
  for (;;) {
    let page = supabase
      .from("set")
      .select(
        `id, set_number, weight_kg, reps, rpe, is_warmup, kind, created_at,
         session_exercise:session_exercise_id (
           exercise:exercise_id ( name, primary_muscle ),
           session:session_id ( date, title )
         )`,
      )
      .order("id", { ascending: true })
      .limit(EXPORT_PAGE);
    const last = rows.at(-1);
    if (last) page = page.gt("id", last.id);
    const { data, error } = await page;
    if (error) return new NextResponse("Export failed", { status: 500 });
    if (!data || data.length === 0) break;
    rows.push(...(data as unknown as ExportRow[]));
  }
  rows.sort((a, b) => (a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const header = [
    "date",
    "session",
    "exercise",
    "primary_muscle",
    "set_number",
    "type",
    "weight_kg",
    "reps",
    "rpe",
    "est_1rm_kg",
    "volume_kg",
  ];
  const lines = [header.join(",")];
  for (const r of rows) {
    const ex = r.session_exercise?.exercise;
    const sess = r.session_exercise?.session;
    const w = Number(r.weight_kg ?? 0);
    const reps = Number(r.reps ?? 0);
    const working = !r.is_warmup;
    lines.push(
      [
        cell(sess?.date),
        text(sess?.title),
        text(ex?.name),
        cell(ex?.primary_muscle),
        cell(r.set_number),
        // A drop or rest-pause set says so: they count in full, but aren't
        // straight sets.
        cell(working ? (r.kind ?? "working") : "warmup"),
        cell(w),
        cell(reps),
        cell(r.rpe ?? ""),
        cell(working ? Math.round(w * (1 + reps / 30) * 10) / 10 : ""),
        cell(working ? Math.round(w * reps * 10) / 10 : ""),
      ].join(","),
    );
  }

  const today = await getToday();
  return new NextResponse(lines.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="hell-blazer-export-${today}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
