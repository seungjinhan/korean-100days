import { describe, expect, it } from "vitest";
import { SECTIONS, nextSection, prevSection, sectionFromHash, sectionIndex } from "../../src/lib/lesson-nav";
import { SECTION_IDS } from "../../src/lib/progress";

describe("lesson-nav", () => {
  it("SECTIONS is the spec order from progress.ts", () => {
    expect(SECTIONS).toBe(SECTION_IDS);
    expect(sectionIndex("prev-review")).toBe(0);
    expect(sectionIndex("review")).toBe(6);
  });

  it("nextSection", () => {
    expect(nextSection("prev-review")).toBe("dialogue");
    expect(nextSection("extra")).toBe("review");
    expect(nextSection("review")).toBeNull();
  });

  it("prevSection", () => {
    expect(prevSection("dialogue")).toBe("prev-review");
    expect(prevSection("prev-review")).toBeNull();
  });

  it("sectionFromHash", () => {
    expect(sectionFromHash("#vocab")).toBe("vocab");
    expect(sectionFromHash("#zzz")).toBe("prev-review");
    expect(sectionFromHash("")).toBe("prev-review");
  });
});
