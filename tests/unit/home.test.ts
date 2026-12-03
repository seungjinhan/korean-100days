import { describe, expect, it } from "vitest";
import { sectionMarks } from "../../src/lib/home";
import type { Progress } from "../../src/lib/progress";

const prog = (p: Partial<Progress>): Progress => ({
  v: 1, lang: null, last: null, completed: [], tests: {}, installDismissed: false, ...p,
});

describe("sectionMarks", () => {
  it("marks all 7 done when the day is completed", () => {
    const m = sectionMarks(prog({ completed: [3], last: { day: 3, section: "review" } }), 3);
    expect(Object.values(m)).toEqual(Array(7).fill("done"));
  });
  it("marks only the last section 'here' when the day is in progress", () => {
    const m = sectionMarks(prog({ completed: [], last: { day: 3, section: "grammar" } }), 3);
    expect(m.grammar).toBe("here");
    expect(m.dialogue).toBe("none");
    expect(m.review).toBe("none");
  });
  it("marks all none when last is on another day", () => {
    const m = sectionMarks(prog({ completed: [2], last: { day: 2, section: "review" } }), 3);
    expect(Object.values(m)).toEqual(Array(7).fill("none"));
  });
  it("marks all none with no progress", () => {
    expect(Object.values(sectionMarks(prog({}), 1))).toEqual(Array(7).fill("none"));
  });
});
