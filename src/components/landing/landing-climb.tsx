import type { CSSProperties } from "react";
import { EXAMPLE, kgText, landingLadder } from "./landing-standards";
import "./landing-climb.css";

/**
 * The climb: one lift taken up its five levels on a pinned stage as the page
 * scrolls, each rung with the weight for five that reaches it, and a
 * staircase lighting step by step underneath. One native scroll timeline, no
 * script; without it (or with reduced motion) the same five levels read as
 * a plain ladder.
 */
export function LandingClimb() {
  const ladder = landingLadder();
  const top = ladder.length;
  const figure = (i: number) => `${kgText(ladder[i].kg)} kg × ${EXAMPLE.reps}`;
  const under = (i: number) => (i === 0 ? `Under ${figure(1)}` : figure(i));

  return (
    <section className="climb hb-plate" aria-labelledby="climb-title">
      <div className="climb-stage" aria-hidden="true">
        <div className="climb-heading">
          <h2>The climb</h2>
          <span>One lift, five levels.</span>
        </div>
        <div className="climb-intro">
          <span className="climb-intro-zero font-display">0</span>
          <p className="font-display">Five<br />levels<br />a lift.</p>
          <span className="climb-intro-note">The bench, at {EXAMPLE.bodyweightKg} kg bodyweight.</span>
        </div>
        <div className="climb-scenes">
          {ladder.map((r, i) => (
            <div key={r.key} className={`climb-scene${r.n === top ? " climb-summit" : ""}`} style={{ "--r": r.n } as CSSProperties}>
              <span className="climb-number-window">
                <span className="climb-number font-display"><span>{r.n - 1}</span><span>{r.n}</span></span>
              </span>
              <div className="climb-copy">
                <p className="climb-rank">Level {r.n} of {top}</p>
                <h3 className="font-display">{r.name}</h3>
                <p className="climb-figure font-display">{under(i)}</p>
                <p className="climb-epithet">
                  {i === 0 ? "Where every lift starts." : `On the bench, for ${EXAMPLE.reps}.`}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="climb-rail"><span /></div>
        <div className="climb-floor">
          <div className="climb-staircase">
            {ladder.map((r) => (
              <div key={r.key} className={`climb-step${r.n === top ? " climb-step-summit" : ""}`} style={{ "--r": r.n } as CSSProperties}>
                <span className="climb-step-rise"><span className="climb-step-light" /><span className="climb-step-number">{r.n}</span></span>
              </div>
            ))}
          </div>
          <p className="climb-floor-note">Your best set moves a lift up.</p>
        </div>
      </div>

      {/* The ladder as a list: what a screen reader reads, and what shows
          without scroll timelines or with reduced motion. */}
      <div className="climb-directory">
        <h2 id="climb-title" className="climb-directory-title">
          <span className="sr-only">The climb: </span>The bench at {EXAMPLE.bodyweightKg} kg bodyweight, for {EXAMPLE.reps}.
        </h2>
        <ol className="climb-roster">
          {ladder.map((r, i) => (
            <li key={r.key} style={{ "--r": r.n } as CSSProperties}>
              <span className="climb-roster-name font-display">{r.name}</span>
              <span className="climb-roster-epithet">{under(i)}</span>
              <span className={`climb-roster-step${r.n === top ? " climb-roster-summit" : ""}`} aria-hidden="true">
                <span className="font-display">{r.n}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p className="climb-fallback-note">Your best set moves a lift up.</p>
    </section>
  );
}
