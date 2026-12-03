import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { loadLesson, listLessonDays } from "../../src/lib/content";
import { LessonKo } from "../../src/content/schema";
import fixture from "../fixtures/lessons/day-001/ko.json";

const root = resolve(__dirname, "../fixtures");

describe("loadLesson", () => {
  it("merges ko and translation", () => {
    const l = loadLesson(1, "en", root);
    expect(l.dialogue[0]).toMatchObject({ ko: "안녕하세요?", roma: "an-nyeong-ha-se-yo", t: "Hello?" });
    expect(l.prevReview).toEqual([]);
    expect(l.review[0].options).toEqual(["안녕하세요", "감사합니다", "아니요"]);
    expect(l.review[3].options[2]).toBe("hello");
    expect(listLessonDays(root)).toEqual([1]);
  });
  it("throws a clear error for a missing translation", () => {
    expect(() => loadLesson(1, "en", resolve(__dirname, "../fixtures-missing"))).toThrow();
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
  it("rejects 3 dialogue lines", () => {
    const f = clone();
    f.dialogue.pop();
    expect(LessonKo.safeParse(f).success).toBe(false);
  });
});
