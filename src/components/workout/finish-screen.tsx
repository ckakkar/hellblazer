import { Portal } from "@/components/ui/portal";
import { LEVELS, LEVEL_NAMES, type LevelKey } from "@/lib/strength-levels";
import { LevelTrack } from "@/components/levels/level-track";
import { fitFigure } from "@/lib/utils";
import { DecryptText } from "@/components/reactbits/decrypt-text";

/**
 * The bell after the last set. The result word slams in with one flash of
 * the accent and decrypts as it lands, then what the workout did follows it
 * up: the lifts it took up a level, the records it broke, its numbers, read
 * out on the instrument grid. The word is the workout's own:
 * the level reached when a set took a lift up one, else "Done" ("Saved" for
 * a past workout logged afterwards). It covers the hand-off to the session
 * page, so it plays once and holds its last frame until that page arrives.
 * All CSS (`.hb-victory-*`); reduced motion shows the final frame.
 */
export function FinishScreen({
  saved = false,
  levelUps,
  records,
  stats,
}: {
  saved?: boolean;
  /** Each lift this workout took up a level, highest level first. */
  levelUps: { name: string; level: LevelKey }[];
  /** Personal records broken this session. */
  records: number;
  stats: { label: string; value: string; unit?: string }[];
}) {
  const top = levelUps[0];
  const word = saved ? "SAVED" : top ? LEVEL_NAMES[top.level].toUpperCase() : "DONE";
  const shown = levelUps.slice(0, 3);
  const more = levelUps.length - shown.length;
  return (
    <Portal>
      <div
        role="status"
        aria-live="assertive"
        className="hb-plate fixed inset-0 z-[60] flex flex-col justify-end overflow-hidden bg-bg"
      >
        <div
          aria-hidden
          className="hb-victory-art absolute inset-0"
          style={{
            background:
              "radial-gradient(90% 55% at 50% 18%, rgb(var(--accent-rgb) / 0.22), transparent 70%), linear-gradient(to top, var(--color-bg) 30%, transparent)",
          }}
        />
        <div aria-hidden className="hb-victory-art cy-grid absolute inset-0 [mask-image:linear-gradient(to_top,transparent_15%,black_70%)]" />
        {/* One flash of the accent as the word lands */}
        <div aria-hidden className="hb-victory-flash pointer-events-none absolute inset-0 bg-accent" />

        <div className="@container relative px-6 pb-[calc(env(safe-area-inset-bottom)+3.5rem)] sm:mx-auto sm:w-full sm:max-w-xl">
          {/* A level reached: its rungs fill in, up to the new one, before the word lands. */}
          {top && !saved && <LevelTrack score={LEVELS.indexOf(top.level)} arrive className="mb-8" />}
          <p className="hb-victory-rise cy-label mb-4 text-signal" style={{ animationDelay: "80ms" }}>
            {saved ? "Logged afterwards" : top ? "Level up" : "Workout complete"}
          </p>
          <div className="relative">
            <span aria-hidden className="hb-victory-slash absolute -bottom-3 -left-6 right-0 h-[3px] bg-accent" />
            {/* As big as the screen allows: "DONE" fills the width, and
                "INTERMEDIATE" shrinks to fit a 320pt phone. */}
            <p
              className="hb-victory-word font-display hb-fit relative leading-[0.92] text-text"
              style={fitFigure(word, "clamp(2.75rem, 26vw, 8rem)")}
            >
              <DecryptText text={word} delay={160} duration={520} />
            </p>
          </div>
          {shown.length > 0 && (
            <ul className="hb-victory-rise mt-6 space-y-1 text-[15px] font-medium text-text" style={{ animationDelay: "380ms" }}>
              {shown.map((u) => (
                <li key={u.name}>
                  {u.name} is {LEVEL_NAMES[u.level]} now.
                </li>
              ))}
              {more > 0 && <li className="text-text/60">And {more === 1 ? "1 more lift" : `${more} more lifts`}.</li>}
            </ul>
          )}
          {records > 0 && (
            <p
              className={`hb-victory-rise text-[15px] font-medium text-accent-ink ${shown.length > 0 ? "mt-2" : "mt-6"}`}
              style={{ animationDelay: "420ms" }}
            >
              {records === 1 ? "1 record broken" : `${records} records broken`}
            </p>
          )}
          <dl className="mt-7 grid grid-cols-[1.3fr_0.8fr_1.1fr] gap-3">
            {stats.map((s, i) => (
              <div key={s.label} className="hb-victory-rise @container min-w-0" style={{ animationDelay: `${480 + i * 90}ms` }}>
                <dt className="cy-label text-text/60">{s.label}</dt>
                <dd className="mt-1 flex h-7 items-end leading-none">
                  <span className="whitespace-nowrap">
                    <span
                      className="font-display hb-fit text-text"
                      style={fitFigure(s.value, "clamp(1.25rem, 6vw, 1.75rem)", s.unit ? "1.25rem" : "0px")}
                    >
                      {s.value}
                    </span>
                    {s.unit && <span className="ml-1 text-[13px] text-text/60">{s.unit}</span>}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </Portal>
  );
}
