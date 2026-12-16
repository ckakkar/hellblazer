import { LEVELS, LEVEL_NAMES, type OverallLevel } from "@/lib/strength-levels";
import { CARD, CardLabel, CardSegments } from "@/lib/share-card-style";

/**
 * A share card's footer readout: the lifter's strength level, its rung and
 * the five segments filled as far as it's got (as LevelTrack draws them in
 * the app). No level yet (no bodyweight, or nothing rated) leaves the space
 * empty: a card says what's there, not what isn't.
 */
export function ShareLevel({ level, accent }: { level: OverallLevel | null; accent: string }) {
  if (!level) return <div style={{ display: "flex" }} />;
  return (
    <div style={{ display: "flex", flexDirection: "column", width: 440 }}>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <CardLabel>Strength level</CardLabel>
        <CardLabel color={CARD.signal}>{`${LEVELS.indexOf(level.level) + 1}/${LEVELS.length}`}</CardLabel>
      </div>
      <div style={{ color: CARD.text, fontSize: 40, fontWeight: 700, textTransform: "uppercase", marginTop: 8 }}>
        {LEVEL_NAMES[level.level]}
      </div>
      <div style={{ display: "flex", marginTop: 14 }}>
        <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
          <CardSegments score={level.score} color={accent} height={12} />
        </div>
      </div>
    </div>
  );
}
