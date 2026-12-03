import { describe, it, expect } from "vitest";
import {
  STORAGE_KEY, loadProgress, saveProgress, setLang, visit, completeDay, recordTest, dismissInstall, resumeDay,
} from "../../src/lib/progress";

function fake(): Storage {
  const m = new Map<string, string>();
  return {
    get length() { return m.size; },
    clear: () => m.clear(),
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    key: (i: number) => [...m.keys()][i] ?? null,
    removeItem: (k: string) => void m.delete(k),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
  };
}
const DEFAULTS = { v: 1, lang: null, last: null, completed: [], tests: {}, installDismissed: false };

describe("progress", () => {
  it("defaults when empty", () => {
    expect(loadProgress(fake())).toEqual(DEFAULTS);
  });
  it("round trip", () => {
    const s = fake();
    let p = setLang(loadProgress(s), "vi");
    p = visit(p, 5, "grammar");
    p = completeDay(p, 5);
    p = recordTest(p, 1, 80, "2026-01-01T00:00:00Z");
    p = dismissInstall(p);
    saveProgress(p, s);
    expect(loadProgress(s)).toEqual(p);
    expect(p.lang).toBe("vi");
    expect(p.installDismissed).toBe(true);
  });
  it("recovers from corrupt json", () => {
    const s = fake();
    s.setItem(STORAGE_KEY, "{not json");
    expect(loadProgress(s)).toEqual(DEFAULTS);
    s.setItem(STORAGE_KEY, '{"v":99}');
    expect(loadProgress(s)).toEqual(DEFAULTS);
    s.setItem(STORAGE_KEY, '{"v":1,"lang":"xx"}');
    expect(loadProgress(s).lang).toBeNull();
  });
  it("validates fields individually", () => {
    const s = fake();
    s.setItem(STORAGE_KEY, JSON.stringify({
      v: 1, lang: "ja", last: { day: 0, section: "grammar" },
      completed: [3, 1, 1.5, 101, "2", 100], tests: { "1": { best: 5, lastAt: "x" }, "2": { best: "a" } },
      installDismissed: "yes",
    }));
    const p = loadProgress(s);
    expect(p.lang).toBe("ja");
    expect(p.last).toBeNull();
    expect(p.completed).toEqual([1, 3, 100]);
    expect(p.tests).toEqual({ "1": { best: 5, lastAt: "x" } });
    expect(p.installDismissed).toBe(false);
  });
  it("works when storage throws", () => {
    const bad = {
      getItem() { throw new Error("no"); },
      setItem() { throw new Error("no"); },
    } as unknown as Storage;
    expect(loadProgress(bad)).toEqual(DEFAULTS);
    expect(() => saveProgress(loadProgress(bad), bad)).not.toThrow();
    expect(loadProgress(null)).toEqual(DEFAULTS);
    expect(() => saveProgress(DEFAULTS as never, null)).not.toThrow();
  });
  it("completeDay is unique and sorted", () => {
    let p = loadProgress(fake());
    p = completeDay(completeDay(completeDay(p, 3), 1), 3);
    expect(p.completed).toEqual([1, 3]);
  });
  it("recordTest keeps best", () => {
    let p = loadProgress(fake());
    p = recordTest(p, 1, 70, "t1");
    p = recordTest(p, 1, 50, "t2");
    expect(p.tests["1"]).toEqual({ best: 70, lastAt: "t2" });
  });
  it("updaters do not mutate", () => {
    const p = loadProgress(fake());
    const q = completeDay(p, 2);
    expect(p.completed).toEqual([]);
    expect(q).not.toBe(p);
  });
});

describe("resumeDay (home Continue target)", () => {
  const base = { v: 1 as const, lang: null, tests: {}, installDismissed: false };
  const published = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

  it("is null with no last visit", () => {
    expect(resumeDay({ ...base, last: null, completed: [] }, published)).toBeNull();
  });
  it("is the last day while it is not finished", () => {
    expect(resumeDay({ ...base, last: { day: 3, section: "grammar" }, completed: [1, 2] }, published)).toBe(3);
  });
  it("moves on to the next day once the last day is finished", () => {
    expect(resumeDay({ ...base, last: { day: 3, section: "review" }, completed: [1, 2, 3] }, published)).toBe(4);
  });
  it("stays on day 10 when it is finished and day 11 is not published", () => {
    expect(resumeDay({ ...base, last: { day: 10, section: "review" }, completed: [10] }, published)).toBe(10);
  });
});
