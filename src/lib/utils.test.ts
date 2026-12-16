import { describe, expect, it } from "vitest";
import { displayEm, fitFigure } from "./utils";

describe("displayEm", () => {
  // Measured in the browser at 100px: the estimate must never come in under.
  it.each([
    ["INTERMEDIATE", 6.73],
    ["ADVANCED", 5.03],
    ["12,450", 3.17],
    ["1:05:32", 3.38],
    ["NOT TIMED", 5.03],
  ])("%s is at least its measured width", (text, measured) => {
    expect(displayEm(text) * 1.02).toBeGreaterThanOrEqual(measured);
    expect(displayEm(text)).toBeLessThan(measured * 1.1);
  });
});

describe("fitFigure", () => {
  it("fits the widest of several words", () => {
    const style = fitFigure(["Novice", "Intermediate"], "3rem") as Record<string, string>;
    expect(Number(style["--fit-em"])).toBeCloseTo(displayEm("Intermediate") * 1.02, 2);
    expect(style["--fit-max"]).toBe("3rem");
    expect(style["--fit-reserve"]).toBe("0px");
  });
});
