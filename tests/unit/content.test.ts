import { afterEach, describe, expect, it } from "vitest";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { listLessonDays, listTestUnits, loadCurriculum, loadLesson, loadTest } from "../../src/lib/content";
import { LessonKo } from "../../src/content/schema";
import fixture from "../fixtures/lessons/day-001/ko.json";

const root = resolve(__dirname, "../fixtures");
const tmps: string[] = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), "k100-"));
  tmps.push(d);
  return d;
};
afterEach(() => { while (tmps.length) rmSync(tmps.pop()!, { recursive: true, force: true }); });

const readJ = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const writeJ = (f: string, o: unknown) => writeFileSync(f, JSON.stringify(o));
function copyFixture(): string {
  const d = tmp();
  cpSync(root, d, { recursive: true });
  return d;
}

describe("loadLesson", () => {
  it("merges ko and translation", () => {
    const l = loadLesson(1, "en", root);
    expect(l.dialogue[0]).toMatchObject({ ko: "안녕하세요?", roma: "an-nyeong-ha-se-yo", t: "Hello?" });
    expect(l.prevReview).toEqual([]);
    expect(l.review[0].options).toEqual(["안녕하세요", "감사합니다", "아니요"]);
    expect(l.review[3].options[2]).toBe("hello");
    expect(listLessonDays(root)).toEqual([1]);
  });

  it("carries grammar forms, defaulting to []", () => {
    expect(loadLesson(1, "en", root).grammar[0].forms[0]).toEqual({
      base: "학생", form: "학생이에요", roma: "hak-saeng-i-e-yo",
    });
    const d = copyFixture();
    const f = join(d, "lessons/day-001/ko.json");
    const ko = readJ(f);
    delete ko.grammar[0].forms;
    writeJ(f, ko);
    expect(loadLesson(1, "en", d).grammar[0].forms).toEqual([]);
  });

  it("loads the requested language", () => {
    const en = loadLesson(1, "en", root);
    const ja = loadLesson(1, "ja", root);
    expect(ja.title).not.toBe(en.title);
    expect(ja.dialogue[0].t).not.toBe(en.dialogue[0].t);
    expect(ja.review[3].options[2]).toBe("こんにちは");
    expect(loadLesson(1, "vi", root).review[3].options[2]).toBe("xin chào");
    expect(ja.dialogue[0].ko).toBe(en.dialogue[0].ko);
  });

  it("throws naming day, lang and id for a missing dialogue translation", () => {
    const d = copyFixture();
    const f = join(d, "lessons/day-001/en.json");
    const t = readJ(f);
    delete t.dialogue.d2;
    writeJ(f, t);
    expect(() => loadLesson(1, "en", d)).toThrow(/day 1 lang en.*dialogue.*"d2"/);
  });

  it("throws for a missing vocab translation", () => {
    const d = copyFixture();
    const f = join(d, "lessons/day-001/ja.json");
    const t = readJ(f);
    delete t.vocab.v3;
    writeJ(f, t);
    expect(() => loadLesson(1, "ja", d)).toThrow(/day 1 lang ja.*vocab.*"v3"/);
  });

  it("throws for a missing null-option translation", () => {
    const d = copyFixture();
    const f = join(d, "lessons/day-001/en.json");
    const t = readJ(f);
    delete t.review.r4.options;
    writeJ(f, t);
    expect(() => loadLesson(1, "en", d)).toThrow(/day 1 lang en.*"r4".*option.*"2"/);
  });

  it("builds prevReview from the first 4 items of the previous day (zero-padded dir)", () => {
    const d = copyFixture();
    const dir2 = join(d, "lessons/day-002");
    mkdirSync(dir2);
    const ko2 = readJ(join(d, "lessons/day-001/ko.json"));
    ko2.day = 2;
    for (const q of ko2.review) q.day = 2;
    writeJ(join(dir2, "ko.json"), ko2);
    cpSync(join(d, "lessons/day-001/en.json"), join(dir2, "en.json"));
    const l = loadLesson(2, "en", d);
    expect(l.prevReview.map((q) => q.id)).toEqual(["r1", "r2", "r3", "r4"]);
    expect(l.prevReview.every((q) => q.day === 1)).toBe(true);
    expect(l.review).toHaveLength(5);
    expect(l.review.every((q) => q.day === 2)).toBe(true);
  });
});

describe("loadTest", () => {
  it("merges a unit test and resolves null options", () => {
    const d = tmp();
    const dir = join(d, "tests/unit-01");
    mkdirSync(dir, { recursive: true });
    writeJ(join(dir, "ko.json"), {
      unit: 1,
      items: [{ id: "u1", type: "choice", day: 3, options: ["네", null], answer: 1 }],
    });
    writeJ(join(dir, "en.json"), { items: { u1: { prompt: "Pick", options: { "1": "no" }, explanation: "Because." } } });
    expect(listTestUnits(d)).toEqual([1]);
    const t = loadTest(1, "en", d);
    expect(t.unit).toBe(1);
    expect(t.items[0]).toMatchObject({ id: "u1", day: 3, prompt: "Pick", options: ["네", "no"], answer: 1, explanation: "Because." });
    writeJ(join(dir, "en.json"), { items: {} });
    expect(() => loadTest(1, "en", d)).toThrow(/unit 1 lang en.*"u1"/);
  });
});

describe("loadCurriculum", () => {
  const lt = (s: string) => ({ en: s, vi: s, ja: s, "zh-hant": s, "zh-hans": s, th: s, es: s, id: s });
  const valid = { units: [{ unit: 1, title: lt("U") }], days: [{ day: 1, unit: 1, ko: "안녕", title: lt("D") }] };
  it("parses a valid curriculum", () => {
    const d = tmp();
    writeJ(join(d, "curriculum.json"), valid);
    expect(loadCurriculum(d).days[0].day).toBe(1);
  });
  it("rejects a title missing a language", () => {
    const d = tmp();
    const bad = structuredClone(valid) as any;
    delete bad.days[0].title.th;
    writeJ(join(d, "curriculum.json"), bad);
    expect(() => loadCurriculum(d)).toThrow();
  });
});

describe("LessonKo schema", () => {
  const clone = () => structuredClone(fixture) as any;
  it("accepts the fixture", () => {
    expect(LessonKo.safeParse(fixture).success).toBe(true);
  });
  it("rejects listen without audio", () => {
    const f = clone();
    delete f.review[1].audio;
    expect(LessonKo.safeParse(f).success).toBe(false);
  });
  it("rejects answer out of range", () => {
    const f = clone();
    f.review[2].answer = 5;
    expect(LessonKo.safeParse(f).success).toBe(false);
  });
  it("rejects a grammar form without roma", () => {
    const f = clone();
    delete f.grammar[0].forms[0].roma;
    expect(LessonKo.safeParse(f).success).toBe(false);
  });
  it("rejects 3 dialogue lines", () => {
    const f = clone();
    f.dialogue.pop();
    expect(LessonKo.safeParse(f).success).toBe(false);
  });
});
