import { existsSync, readdirSync, readFileSync } from "node:fs";
import { isAbsolute, join, resolve } from "node:path";
import type { Lang } from "../i18n/langs";
import {
  Curriculum,
  LessonKo,
  LessonT,
  UnitTestKo,
  UnitTestT,
  type QuizItemKo,
} from "../content/schema";

export interface QuizItem {
  id: string;
  type: "choice" | "listen" | "blank";
  day: number;
  audio?: string;
  stem?: string;
  prompt: string;
  options: string[];
  answer: number;
  explanation: string;
}
export interface KoT { id: string; ko: string; roma: string; t: string }
export interface Lesson {
  day: number;
  unit: number;
  title: string;
  dialogue: { id: string; speaker: string; ko: string; roma: string; t: string }[];
  grammar: {
    id: string;
    pattern: string;
    meaning: string;
    explanation: string;
    notes: { kind: "note" | "caution"; text: string }[];
    forms: { base: string; form: string; roma: string }[];
    examples: KoT[];
  }[];
  vocab: { id: string; ko: string; roma: string; pos: LessonKo["vocab"][number]["pos"]; t: string }[];
  culture: { title: string; body: string };
  extra: { id: string; ko: string; roma: string; t: string; source?: { title: string; kind: "drama" | "film" } }[];
  review: QuizItem[];
  prevReview: QuizItem[];
}
export interface UnitTest { unit: number; items: QuizItem[] }

const repoRoot = (): string => process.cwd();
const contentDir = (): string => resolve(repoRoot(), "src/content");

function defaultRoot(): string {
  const env = process.env.CONTENT_ROOT;
  if (!env) return contentDir();
  return isAbsolute(env) ? env : resolve(repoRoot(), env);
}

const pad = (n: number, w: number): string => String(n).padStart(w, "0");
const readJson = (file: string): unknown => JSON.parse(readFileSync(file, "utf8"));

function listNumbered(dir: string, prefix: string): number[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .map((n) => new RegExp(`^${prefix}-(\\d+)$`).exec(n))
    .filter((m): m is RegExpExecArray => m !== null)
    .map((m) => Number(m[1]))
    .sort((a, b) => a - b);
}

export const listLessonDays = (root: string = defaultRoot()): number[] =>
  listNumbered(join(root, "lessons"), "day");
export const listTestUnits = (root: string = defaultRoot()): number[] =>
  listNumbered(join(root, "tests"), "unit");

function need<T>(map: Record<string, T> | undefined, key: string | number, where: string): T {
  const v = map?.[String(key)];
  if (v === undefined) throw new Error(`Missing translation: ${where} id "${key}"`);
  return v;
}

function resolveQuiz(
  items: QuizItemKo[],
  review: Record<string, { prompt: string; options?: Record<string, string>; explanation: string }>,
  where: string,
): QuizItem[] {
  return items.map((q) => {
    const t = need(review, q.id, `${where} review`);
    const options = q.options.map((o, i) => o ?? need(t.options, i, `${where} review "${q.id}" option`));
    const { options: _o, ...rest } = q;
    return { ...rest, prompt: t.prompt, options, explanation: t.explanation };
  });
}

function loadLessonParts(day: number, lang: Lang, root: string): { ko: LessonKo; t: LessonT } {
  const dir = join(root, "lessons", `day-${pad(day, 3)}`);
  const ko = LessonKo.parse(readJson(join(dir, "ko.json")));
  const t = LessonT.parse(readJson(join(dir, `${lang}.json`)));
  return { ko, t };
}

export function loadLesson(day: number, lang: Lang, root: string = defaultRoot()): Lesson {
  const { ko, t } = loadLessonParts(day, lang, root);
  const where = `day ${day} lang ${lang}`;
  const withT = <X extends { id: string }>(xs: X[], map: Record<string, string>, section: string) =>
    xs.map((x) => ({ ...x, t: need(map, x.id, `${where} ${section}`) }));

  let prevReview: QuizItem[] = [];
  if (existsSync(join(root, "lessons", `day-${pad(day - 1, 3)}`, "ko.json"))) {
    const prev = loadLessonParts(day - 1, lang, root);
    prevReview = resolveQuiz(prev.ko.review.slice(0, 4), prev.t.review, `day ${day - 1} lang ${lang}`);
  }

  return {
    day: ko.day,
    unit: ko.unit,
    title: t.title,
    dialogue: withT(ko.dialogue, t.dialogue, "dialogue"),
    grammar: ko.grammar.map((g) => {
      const gt = need(t.grammar, g.id, `${where} grammar`);
      return {
        id: g.id,
        pattern: g.pattern,
        meaning: gt.meaning,
        explanation: gt.explanation,
        notes: gt.notes ?? [],
        forms: g.forms ?? [],
        examples: withT(g.examples, gt.examples, `grammar "${g.id}" example`),
      };
    }),
    vocab: withT(ko.vocab, t.vocab, "vocab"),
    culture: t.culture,
    extra: withT(ko.extra, t.extra, "extra"),
    review: resolveQuiz(ko.review, t.review, where),
    prevReview,
  };
}

export function loadTest(unit: number, lang: Lang, root: string = defaultRoot()): UnitTest {
  const dir = join(root, "tests", `unit-${pad(unit, 2)}`);
  const ko = UnitTestKo.parse(readJson(join(dir, "ko.json")));
  const t = UnitTestT.parse(readJson(join(dir, `${lang}.json`)));
  return { unit: ko.unit, items: resolveQuiz(ko.items, t.items, `unit ${unit} lang ${lang}`) };
}

export function loadCurriculum(dir: string = contentDir()): Curriculum {
  return Curriculum.parse(readJson(join(dir, "curriculum.json")));
}
