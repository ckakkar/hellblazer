import { ImageResponse } from "next/og";
import { addDays, format, getISOWeek, isMonday, isValid, parseISO, subWeeks } from "date-fns";
import { getAuthedContext } from "@/lib/auth";
import { getStrengthLevels } from "@/lib/data/strength";
import { ShareLevel } from "@/lib/share-card-level";
import { getAccent, getUnit } from "@/lib/settings";
import { ACCENTS } from "@/lib/accents";
import { kgToLb } from "@/lib/units";
import { cardFontList, loadFonts } from "@/lib/share-card-fonts";
import { CARD, CardLabel, CardMark, CardPanel, CardSegments } from "@/lib/share-card-style";
import { gatherRecap } from "@/lib/weekly-recap";
import { streakPlan, weekStreak } from "@/lib/widget-moments";

export const dynamic = "force-dynamic";

/**
 * The week as a card to share: GET /api/share/week?week=yyyy-MM-dd (its
 * Monday). Workouts against the plan, sets and volume, the streak, the new
 * bests and the weak point to bring up, and the lifter's strength level.
 */
export async function GET(request: Request) {
  const week = new URL(request.url).searchParams.get("week") ?? "";
  const monday = parseISO(week);
  if (!isValid(monday) || !isMonday(monday)) return new Response("A week's Monday is required", { status: 400 });

  let context: Awaited<ReturnType<typeof getAuthedContext>>;
  try {
    context = await getAuthedContext();
  } catch {
    return new Response("Not signed in", { status: 401 });
  }
  const { supabase, user } = context;
  const lastDay = format(addDays(monday, 6), "yyyy-MM-dd");
  const [facts, levels, unit, accentKey, fonts, history, programs] = await Promise.all([
    gatherRecap(supabase, user.id, week),
    // The level is a footnote: a failed read leaves it off, not the card.
    getStrengthLevels().catch(() => null),
    getUnit(),
    getAccent(),
    loadFonts(),
    supabase
      .from("v_session_summary")
      .select("session_date, program_id, planned_per_week")
      .eq("user_id", user.id)
      .not("finished_at", "is", null)
      .gt("working_sets", 0)
      .gte("session_date", format(subWeeks(monday, 52), "yyyy-MM-dd"))
      .lte("session_date", lastDay),
    supabase.from("program").select("id, is_active, paused_at, pauses, program_day(id)").eq("user_id", user.id),
  ]);
  // A streak read that failed isn't a streak of nothing: no card beats a wrong one.
  if (history.error || programs.error) return new Response("Couldn't read your week. Try again.", { status: 503 });
  const workouts = (history.data ?? []).flatMap((r) =>
    r.session_date ? [{ date: r.session_date, programId: r.program_id, planned: r.planned_per_week }] : [],
  );
  const programList = programs.data ?? [];
  const plans = new Map(programList.map((p) => [p.id, streakPlan(p, lastDay)]));
  const streak = weekStreak(workouts, lastDay, plans, programList.find((p) => p.is_active)?.id ?? null);
  const accent = ACCENTS.find((a) => a.key === accentKey)?.swatch ?? ACCENTS[0].swatch;

  const shown = (kg: number) => (unit === "lb" ? kgToLb(kg) : kg);
  const trim = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));
  const volume = shown(facts.volumeKg);
  // As the app writes it: "6.5k" from a thousand up.
  const volumeText = volume >= 1000 ? `${trim(Math.round(volume / 100) / 10)}k` : String(Math.round(volume));
  const range =
    format(monday, "MMM") === format(addDays(monday, 6), "MMM")
      ? `${format(monday, "d")}–${format(addDays(monday, 6), "d MMM yyyy")}`
      : `${format(monday, "d MMM")} – ${format(addDays(monday, 6), "d MMM yyyy")}`;
  const planned = facts.planned;
  const segments = planned && planned <= 7 ? planned : null;

  // One lifter's workout, never kept by a shared cache (the weekly card's URL
  // is the same for everyone with the same Monday).
  const options: ConstructorParameters<typeof ImageResponse>[1] = {
    headers: { "Cache-Control": "private, no-store" }, width: 1080, height: 1350 };
  options.fonts = cardFontList(fonts);

  return new ImageResponse(
    (
      <div
        style={{
          width: 1080,
          height: 1350,
          display: "flex",
          flexDirection: "column",
          backgroundColor: CARD.ground,
          color: CARD.text,
          padding: 76,
          fontFamily: "Chakra",
        }}
      >
        {/* header */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <CardMark size={38} color={accent} />
            <div style={{ fontSize: 34, fontWeight: 700 }}>Fatty</div>
          </div>
          <CardLabel>{range}</CardLabel>
        </div>

        {/* title */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 60 }}>
          <CardLabel color={CARD.signal}>Your week</CardLabel>
          <div style={{ fontSize: 124, lineHeight: 1, marginTop: 10, fontWeight: 700, textTransform: "uppercase" }}>
            {`Week ${getISOWeek(monday)}`}
          </div>
        </div>

        {/* workouts against the plan */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44, width: 600 }}>
          <CardLabel>Workouts</CardLabel>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 18, marginTop: 8 }}>
            <div style={{ fontFamily: "Mono", fontSize: 148, lineHeight: 0.9, letterSpacing: -6 }}>{String(facts.sessions)}</div>
            {planned ? <div style={{ color: CARD.muted, fontSize: 44, marginBottom: 12 }}>{`of ${planned}`}</div> : null}
          </div>
          {segments ? (
            <div style={{ display: "flex", gap: 10, marginTop: 24, paddingLeft: 6, paddingRight: 6 }}>
              {Array.from({ length: segments }, (_, i) => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: 12,
                    backgroundColor: i < facts.sessions ? accent : CARD.track,
                    transform: "skewX(-24deg)",
                  }}
                />
              ))}
            </div>
          ) : null}
        </div>

        {/* sets, volume, streak */}
        <CardPanel style={{ marginTop: 52 }}>
          <div style={{ display: "flex", flex: 1, padding: "28px 0" }}>
            {[
              ["Sets", String(facts.sets)],
              ["Volume", `${volumeText} ${unit}`],
              ["Streak", streak === 1 ? "1 week" : `${streak} weeks`],
            ].map(([label, value], i) => (
              <div
                key={label}
                style={{ display: "flex", flexDirection: "column", flex: 1, padding: "0 30px", borderLeft: i === 0 ? "none" : `2px solid ${CARD.border}` }}
              >
                <CardLabel>{label}</CardLabel>
                <div style={{ fontFamily: "Mono", fontSize: 42, lineHeight: 1, marginTop: 14, whiteSpace: "nowrap" }}>{value}</div>
              </div>
            ))}
          </div>
        </CardPanel>

        {/* new bests: a ruled ledger, the records in the accent. One line a row,
            so three bests, the weak point and the level footer always fit;
            if anything ever doesn't, the ledger gives up rows, never the
            footer. */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 40, flexGrow: 1, minHeight: 0, overflow: "hidden" }}>
          <div style={{ display: "flex", paddingBottom: 10, borderBottom: `2px solid ${CARD.rule}` }}>
            <CardLabel>New bests</CardLabel>
          </div>
          {facts.bests.length > 0 ? (
            facts.bests.slice(0, 3).map((b, i) => (
              <div
                key={b.name}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 28,
                  borderTop: i === 0 ? "none" : `2px solid ${CARD.border}`,
                  padding: "10px 0",
                }}
              >
                <div style={{ fontSize: 34, lineHeight: 1.2, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{b.name}</div>
                <div style={{ fontFamily: "Mono", fontSize: 32, color: accent, flexShrink: 0 }}>{`${trim(Math.round(shown(b.topKg) * 2) / 2)} ${unit}`}</div>
              </div>
            ))
          ) : (
            <div style={{ fontSize: 32, color: CARD.muted, padding: "12px 0" }}>{"None this week. Next week's for breaking one."}</div>
          )}
          <div style={{ fontSize: 28, lineHeight: 1.2, color: CARD.muted, marginTop: 16, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {facts.weakest
              ? `${facts.weakest.label} got ${facts.weakest.sets} ${facts.weakest.sets === 1 ? "set" : "sets"}: bring it up next week.`
              : "Every weak point got its 10 sets."}
          </div>
        </div>

        {/* footer */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", paddingTop: 24 }}>
          <ShareLevel level={levels?.overall ?? null} accent={accent} />
          <CardLabel>hellblazer.vercel.app</CardLabel>
        </div>
      </div>
    ),
    options,
  );
}
