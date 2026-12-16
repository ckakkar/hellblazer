import { ImageResponse } from "next/og";
import { cardFontList, loadFonts } from "@/lib/share-card-fonts";
import { CARD, CardLabel, CardMark } from "@/lib/share-card-style";
import { LEVEL_NAMES, LEVELS } from "@/lib/strength-levels";

// The link preview (WhatsApp, iMessage, X): the five levels read out as a
// gauge, the lit one in the accent. Built once at build time; nothing in it
// is per lifter.
export const alt = "Fatty: every lift has a level. The five levels, Beginner to Elite, read out as a gauge.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The lit level: the middle one. */
const LIT = 2;

export default async function OpengraphImage() {
  const fonts = await loadFonts();
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: CARD.ground,
          backgroundImage:
            "linear-gradient(rgba(46,230,255,0.06) 1px, transparent 1px), linear-gradient(90deg, rgba(46,230,255,0.06) 1px, transparent 1px)",
          backgroundSize: "40px 40px",
          color: CARD.text,
          fontFamily: "Chakra",
          padding: 64,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 600 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <CardMark size={36} color={CARD.acid} />
            <div style={{ fontSize: 32, fontWeight: 700 }}>Fatty</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontSize: 86, lineHeight: 0.95, fontWeight: 700, textTransform: "uppercase" }}>Every lift</div>
            <div style={{ fontSize: 86, lineHeight: 0.95, fontWeight: 700, textTransform: "uppercase" }}>has a level.</div>
            <div style={{ marginTop: 26, fontSize: 26, lineHeight: 1.35, color: CARD.muted }}>
              A strength log for the gym floor, measured against the standards for your bodyweight, age and sex.
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", flexGrow: 1, paddingLeft: 56 }}>
          {[...LEVELS].reverse().map((key) => {
            const i = LEVELS.indexOf(key);
            const lit = i === LIT;
            return (
              <div
                key={key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "10px 0",
                  borderTop: `2px solid ${lit ? CARD.acid : CARD.border}`,
                }}
              >
                <div
                  style={{
                    fontSize: 40,
                    fontWeight: 700,
                    textTransform: "uppercase",
                    // As on the landing's ladder: the lit level in acid, the ones
                    // climbed in signal, the ones to come in muted (legible
                    // when the preview is shown small).
                    color: lit ? CARD.acid : i < LIT ? "rgba(46,230,255,0.62)" : CARD.muted,
                  }}
                >
                  {LEVEL_NAMES[key]}
                </div>
                <CardLabel color={lit ? CARD.acid : CARD.muted}>{`${i + 1}/${LEVELS.length}`}</CardLabel>
              </div>
            );
          })}
        </div>
      </div>
    ),
    { ...size, fonts: cardFontList(fonts) },
  );
}
