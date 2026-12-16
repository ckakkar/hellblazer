import { LEVELS, LEVEL_NAMES, type OverallLevel } from "@/lib/strength-levels";

/**
 * A share card's footer mark: the lifter's strength level and its five
 * rungs, filled as far as it's got (as LevelTrack draws it in the app). No
 * level yet (no bodyweight, or nothing rated) leaves the space empty: a
 * card says what's there, not what isn't.
 */
export function ShareLevel({
  level,
  accent,
  track,
  muted,
  display,
}: {
  level: OverallLevel | null;
  accent: string;
  track: string;
  muted: string;
  display: string;
}) {
  if (!level) return <div style={{ display: "flex" }} />;
  const fill = (i: number) => (i === 0 ? 1 : Math.min(1, Math.max(0, level.score - (i - 1))));
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 420 }}>
      <div style={{ color: muted, fontSize: 26 }}>Strength level</div>
      <div style={{ color: accent, fontSize: 34, fontFamily: display, letterSpacing: -1, marginTop: 6 }}>
        {LEVEL_NAMES[level.level]}
      </div>
      <div style={{ display: "flex", gap: 8, marginTop: 16 }}>
        {LEVELS.map((key, i) => (
          <div key={key} style={{ display: "flex", flex: 1, height: 10, borderRadius: 5, backgroundColor: track }}>
            <div style={{ width: `${fill(i) * 100}%`, height: 10, borderRadius: 5, backgroundColor: accent }} />
          </div>
        ))}
      </div>
    </div>
  );
}
