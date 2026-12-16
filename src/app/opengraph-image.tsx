import { ImageResponse } from "next/og";
import { loadFonts } from "@/lib/share-card-fonts";
import { LEVEL_NAMES, LEVELS } from "@/lib/strength-levels";

// The link preview (WhatsApp, iMessage, X): the landing's poster, set in
// type. Built once at build time; nothing in it is per lifter.
export const alt = "Fatty: every lift has a level. The five levels, Beginner to Elite, stacked as a ladder.";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

const TEXT = "#f4f2ee";
const MUTED = "#8e8c88";
const RED = "#df2d28";
const FLAME =
  "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.072-2.143-.224-4.054 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.153.433-2.294 1-3a2.5 2.5 0 0 0 2.5 2.5z";
/** The lit rung, as on the landing: the middle one. */
const LIT = 2;

export default async function OpengraphImage() {
  const fonts = await loadFonts();
  const display = "Archivo Expanded";
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          backgroundColor: "#000000",
          backgroundImage: "radial-gradient(60% 70% at 82% 40%, rgba(223,45,40,0.2), rgba(0,0,0,0) 70%)",
          color: TEXT,
          fontFamily: "Archivo",
          padding: 64,
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 560 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
            <svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke={RED} strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round">
              <path d={FLAME} />
            </svg>
            <div style={{ fontSize: 30 }}>Fatty</div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ fontFamily: display, fontSize: 84, lineHeight: 0.92, letterSpacing: -3 }}>Every lift</div>
            <div style={{ fontFamily: display, fontSize: 84, lineHeight: 0.92, letterSpacing: -3 }}>has a level.</div>
            <div style={{ marginTop: 26, fontSize: 26, lineHeight: 1.35, color: MUTED }}>
              A strength log for the gym floor, measured against the standards for your bodyweight, age and sex.
            </div>
          </div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "flex-end", alignItems: "flex-end", flexGrow: 1 }}>
          {[...LEVELS].reverse().map((key) => {
            const i = LEVELS.indexOf(key);
            return (
              <div
                key={key}
                style={{
                  fontFamily: display,
                  fontSize: 56,
                  lineHeight: 1.02,
                  letterSpacing: -2,
                  color: i === LIT ? RED : i < LIT ? "rgba(244,242,238,0.4)" : "rgba(244,242,238,0.14)",
                }}
              >
                {LEVEL_NAMES[key]}
              </div>
            );
          })}
        </div>
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Archivo", data: fonts.text, weight: 500, style: "normal" },
        { name: "Archivo Expanded", data: fonts.display, weight: 700, style: "normal" },
      ],
    },
  );
}
