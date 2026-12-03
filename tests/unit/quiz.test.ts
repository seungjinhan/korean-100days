import { describe, expect, it } from "vitest";
import { grade } from "../../src/lib/quiz";

describe("grade", () => {
  it("scores right, wrong and missing", () => {
    const items = [
      { id: "a", day: 1, answer: 0 },
      { id: "b", day: 2, answer: 1 },
      { id: "c", day: 3, answer: 2 },
    ];
    expect(grade(items, { a: 0, b: 0 })).toEqual({
      score: 33, correct: 1, total: 3,
      wrong: [{ id: "b", day: 2 }, { id: "c", day: 3 }],
    });
  });
});
