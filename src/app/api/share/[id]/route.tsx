import { ImageResponse } from "next/og";
import { format, parseISO } from "date-fns";
import { getSessionDetail } from "@/lib/data/sessions";
import { getStrengthLevels } from "@/lib/data/strength";
import { ShareLevel } from "@/lib/share-card-level";
import { getUnit, getAccent } from "@/lib/settings";
import { ACCENTS } from "@/lib/accents";
import { kgToLb } from "@/lib/units";
import { cardFontList, loadFonts } from "@/lib/share-card-fonts";
import { CARD, CardLabel, CardMark, CardPanel } from "@/lib/share-card-style";

export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    return new Response("Not found", { status: 404 });
  }
  const [session, levels, unit, accentKey, cardFonts] = await Promise.all([
    getSessionDetail(id),
    // The level is a footnote: a failed read leaves it off, not the card.
    getStrengthLevels().catch(() => null),
    getUnit(),
    getAccent(),
    loadFonts(),
  ]);
  if (!session) return new Response("Not found", { status: 404 });

  const accent = ACCENTS.find((a) => a.key === accentKey)?.swatch ?? ACCENTS[0].swatch;

  // Aggregate working sets → volume, count, and the best set per exercise.
  let volumeKg = 0;
  let sets = 0;
  const perEx: { name: string; weight: number; reps: number; est: number }[] = [];
  for (const se of session.session_exercise) {
    let best: { weight: number; reps: number; est: number } | null = null;
    for (const s of se.set) {
      if (s.is_warmup) continue;
      const w = Number(s.weight_kg);
      const reps = Number(s.reps);
      volumeKg += w * reps;
      sets += 1;
      const est = w * (1 + reps / 30);
      if (!best || est > best.est) best = { weight: w, reps, est };
    }
    if (best) perEx.push({ name: se.exercise?.name ?? "Exercise", ...best });
  }
  perEx.sort((a, b) => b.est - a.est);
  const topLifts = perEx.slice(0, 5);

  const toDisp = (kg: number) => Math.round((unit === "lb" ? kgToLb(kg) : kg) * 2) / 2;
  const trim = (n: number) =>
    Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
  const displayVolume = Math.round(unit === "lb" ? kgToLb(volumeKg) : volumeKg);
  const dateStr = session.date
    ? format(parseISO(session.date), "d MMM yyyy")
    : "";
  const d = session.duration_min;
  const durationStr = d
    ? d >= 60
      ? `${Math.floor(d / 60)}h ${d % 60}m`
      : `${d}m`
    : "-";

  const tiles: [string, string][] = [
    ["Sets", String(sets)],
    ["Exercises", String(perEx.length)],
    ["Duration", durationStr],
  ];

  // One lifter's workout, never kept by a shared cache (the weekly card's URL
  // is the same for everyone with the same Monday).
  const options: ConstructorParameters<typeof ImageResponse>[1] = {
    headers: { "Cache-Control": "private, no-store" },
    width: 1080,
    height: 1350,
  };
  options.fonts = cardFontList(cardFonts);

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
        {/* header: the mark, and the workout's date as a readout */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
            <CardMark size={38} color={accent} />
            <div style={{ fontSize: 34, fontWeight: 700 }}>Fatty</div>
          </div>
          <CardLabel>{dateStr}</CardLabel>
        </div>

        {/* title */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 84 }}>
          <CardLabel color={CARD.signal}>Workout logged</CardLabel>
          <div style={{ fontSize: 84, lineHeight: 1, marginTop: 14, fontWeight: 700, textTransform: "uppercase" }}>
            {session.title ?? "Session"}
          </div>
        </div>

        {/* hero volume */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 60 }}>
          <CardLabel>Volume</CardLabel>
          <div style={{ display: "flex", alignItems: "flex-end", gap: 18, marginTop: 10 }}>
            <div style={{ fontFamily: "Mono", fontSize: 160, lineHeight: 0.9, letterSpacing: -6 }}>
              {displayVolume.toLocaleString()}
            </div>
            <div style={{ color: CARD.muted, fontSize: 44, marginBottom: 16 }}>{unit}</div>
          </div>
        </div>

        {/* stats */}
        <CardPanel style={{ marginTop: 56 }}>
          <div style={{ display: "flex", flex: 1, padding: "30px 0" }}>
            {tiles.map(([label, value], i) => (
              <div
                key={label}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  flex: 1,
                  padding: "0 34px",
                  borderLeft: i === 0 ? "none" : `2px solid ${CARD.border}`,
                }}
              >
                <CardLabel>{label}</CardLabel>
                <div style={{ fontFamily: "Mono", fontSize: 54, lineHeight: 1, marginTop: 14 }}>{value}</div>
              </div>
            ))}
          </div>
        </CardPanel>

        {/* top lifts: a ruled ledger */}
        <div style={{ display: "flex", flexDirection: "column", marginTop: 44, flexGrow: 1 }}>
          <div style={{ display: "flex", paddingBottom: 10, borderBottom: `2px solid ${CARD.rule}` }}>
            <CardLabel>Top lifts</CardLabel>
          </div>
          {topLifts.map((l, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                borderTop: i === 0 ? "none" : `2px solid ${CARD.border}`,
                // Sized so five lifts still leave room for the level footer.
                padding: "13px 0",
              }}
            >
              <div style={{ fontSize: 34, flex: 1, minWidth: 0 }}>{l.name}</div>
              <div style={{ fontFamily: "Mono", fontSize: 32, flexShrink: 0 }}>
                {`${trim(toDisp(l.weight))} ${unit} × ${l.reps}`}
              </div>
            </div>
          ))}
        </div>

        {/* footer */}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", paddingTop: 28 }}>
          <ShareLevel level={levels?.overall ?? null} accent={accent} />
          <CardLabel>hellblazer.vercel.app</CardLabel>
        </div>
      </div>
    ),
    options,
  );
}
