import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { LandingClimb } from "./landing-climb";
import { landingLadder } from "./landing-standards";
import { levelMax, levelScore, thresholds, levelAt } from "@/lib/strength-levels";

describe("the landing's climb", () => {
  it("lists the five levels bottom first, as a real ordered list", () => {
    const html = renderToStaticMarkup(<LandingClimb />);
    const list = html.slice(html.indexOf('<ol class="climb-roster"'), html.indexOf("</ol>", html.indexOf('<ol class="climb-roster"')));
    expect(list.match(/<li /g)).toHaveLength(5);
    const order = ["Beginner", "Novice", "Intermediate", "Advanced", "Elite"].map((n) => list.indexOf(n));
    expect(order.every((at, i) => at >= 0 && (i === 0 || at > order[i - 1]))).toBe(true);
  });

  it("says only numbers the app's standards agree with", () => {
    const ladder = landingLadder();
    const steps = thresholds("Barbell Bench Press", 80, "male", 30)!;
    for (const rung of ladder.slice(1)) {
      // Each rung's weight for five reaches exactly its level, and 2.5 kg less doesn't.
      expect(levelAt(levelScore(levelMax("Barbell Bench Press", rung.kg, 5, 80)!, steps))).toBe(rung.key);
      expect(levelAt(levelScore(levelMax("Barbell Bench Press", rung.kg - 2.5, 5, 80)!, steps))).not.toBe(rung.key);
    }
    expect(ladder[0].kg).toBe(ladder[1].kg);
    const html = renderToStaticMarkup(<LandingClimb />);
    expect(html).toContain(`Under ${ladder[1].kg} kg × 5`);
  });

  it("hides the pinned stage from screen readers, which read the list", () => {
    const html = renderToStaticMarkup(<LandingClimb />);
    expect(html).toMatch(/<div class="climb-stage" aria-hidden="true">/);
    expect(html).toContain('aria-labelledby="climb-title"');
    expect(html).toContain('id="climb-title"');
  });
});
