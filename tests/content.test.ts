import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import { LANGS, type Lang } from "../src/i18n/langs";
import { LessonKo, LessonT, UnitTestKo, UnitTestT, type QuizItemKo } from "../src/content/schema";
import { audioFileName, koreanTexts } from "../src/lib/audio-name";
import { listLessonDays, listTestUnits, loadCurriculum } from "../src/lib/content";

const cwd = process.cwd();
const env = process.env.CONTENT_ROOT;
const root = env ? (isAbsolute(env) ? env : resolve(cwd, env)) : resolve(cwd, "src/content");
const only = process.env.ONLY_LANGS?.split(",").map((s) => s.trim()).filter(Boolean);
const langs: Lang[] = only ? LANGS.filter((l) => only.includes(l)) : [...LANGS];
const skipAudio = process.env.SKIP_AUDIO_CHECK === "1";
const json = (f: string) => JSON.parse(readFileSync(f, "utf8"));

function checkQuiz(items: QuizItemKo[], t: Record<string, any>, where: string) {
  for (const q of items) {
    const r = t[q.id];
    expect(r, `${where}: review "${q.id}"`).toBeDefined();
    q.options.forEach((o, i) => {
      if (o === null) expect(r.options?.[String(i)], `${where}: "${q.id}" option ${i}`).toBeTruthy();
    });
  }
}
const keys = (o: object) => Object.keys(o).sort();

describe("lessons", () => {
  it("lists lesson days", () => expect(Array.isArray(listLessonDays(root))).toBe(true));
  for (const day of listLessonDays(root)) {
    const dir = join(root, "lessons", `day-${String(day).padStart(3, "0")}`);
    describe(`day ${day}`, () => {
      const ko = LessonKo.parse(json(join(dir, "ko.json")));
      it("day matches folder", () => expect(ko.day).toBe(day));
      if (!skipAudio) {
        it("has audio for every Korean text", () => {
          for (const text of koreanTexts(ko)) {
            const f = resolve(cwd, "public/audio", audioFileName(text));
            expect(existsSync(f), `missing audio for "${text}" (${audioFileName(text)})`).toBe(true);
          }
        });
      }
      for (const lang of langs) {
        it(`${lang} translation is complete`, () => {
          const file = join(dir, `${lang}.json`);
          expect(existsSync(file), `missing ${file}`).toBe(true);
          const t = LessonT.parse(json(file));
          expect(keys(t.dialogue)).toEqual(keys(Object.fromEntries(ko.dialogue.map((x) => [x.id, 1]))));
          expect(keys(t.vocab)).toEqual(keys(Object.fromEntries(ko.vocab.map((x) => [x.id, 1]))));
          expect(keys(t.extra)).toEqual(keys(Object.fromEntries(ko.extra.map((x) => [x.id, 1]))));
          for (const g of ko.grammar) {
            const gt = t.grammar[g.id];
            expect(gt, `grammar ${g.id}`).toBeDefined();
            for (const e of g.examples) expect(gt.examples[e.id], `example ${e.id}`).toBeTruthy();
          }
          checkQuiz(ko.review, t.review, `day ${day} ${lang}`);
        });
      }
    });
  }
});

describe("unit tests", () => {
  it("lists test units", () => expect(Array.isArray(listTestUnits(root))).toBe(true));
  for (const unit of listTestUnits(root)) {
    const dir = join(root, "tests", `unit-${String(unit).padStart(2, "0")}`);
    describe(`unit ${unit}`, () => {
      const ko = UnitTestKo.parse(json(join(dir, "ko.json")));
      it("unit matches folder", () => expect(ko.unit).toBe(unit));
      if (!skipAudio) {
        it("has audio for every quiz audio", () => {
          for (const q of ko.items) {
            if (!q.audio) continue;
            expect(existsSync(resolve(cwd, "public/audio", audioFileName(q.audio))), `missing audio for "${q.audio}"`).toBe(true);
          }
        });
      }
      for (const lang of langs) {
        it(`${lang} translation is complete`, () => {
          const file = join(dir, `${lang}.json`);
          expect(existsSync(file), `missing ${file}`).toBe(true);
          checkQuiz(ko.items, UnitTestT.parse(json(file)).items, `unit ${unit} ${lang}`);
        });
      }
    });
  }
});

// curriculum.json always lives in src/content (loadCurriculum ignores CONTENT_ROOT).
describe("curriculum", () => {
  const c = loadCurriculum();
  const allLangs = (title: Record<string, string>, where: string) => {
    for (const lang of LANGS) expect(title[lang]?.trim(), `${where} ${lang}`).toBeTruthy();
  };
  it("has units 1..10 with titles in all languages", () => {
    expect(c.units.map((u) => u.unit)).toEqual(Array.from({ length: 10 }, (_, i) => i + 1));
    for (const u of c.units) allLangs(u.title, `unit ${u.unit}`);
  });
  it("has days 1..100 in the right unit with titles in all languages", () => {
    expect(c.days.map((d) => d.day)).toEqual(Array.from({ length: 100 }, (_, i) => i + 1));
    for (const d of c.days) {
      expect(d.unit, `day ${d.day} unit`).toBe(Math.ceil(d.day / 10));
      expect(d.ko.trim(), `day ${d.day} ko`).toBeTruthy();
      allLangs(d.title, `day ${d.day}`);
    }
  });
});
