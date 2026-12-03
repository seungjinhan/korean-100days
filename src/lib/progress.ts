import { isLang, type Lang } from "../i18n/langs";

export const SECTION_IDS = [
  "prev-review", "dialogue", "grammar", "vocab", "culture", "extra", "review",
] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export interface Progress {
  v: 1;
  lang: Lang | null;
  last: { day: number; section: SectionId } | null;
  completed: number[];
  tests: Record<string, { best: number; lastAt: string }>;
  installDismissed: boolean;
}

export const STORAGE_KEY = "k100.progress.v1";

const defaults = (): Progress => ({
  v: 1, lang: null, last: null, completed: [], tests: {}, installDismissed: false,
});

const isDay = (n: unknown): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 100;
const isSection = (s: unknown): s is SectionId => typeof s === "string" && (SECTION_IDS as readonly string[]).includes(s);
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage ?? null;
  } catch {
    return null;
  }
}

function sanitize(raw: unknown): Progress {
  const out = defaults();
  if (!isObj(raw) || raw.v !== 1) return out;
  if (typeof raw.lang === "string" && isLang(raw.lang)) out.lang = raw.lang;
  const last = raw.last;
  if (isObj(last) && isDay(last.day) && isSection(last.section)) {
    out.last = { day: last.day, section: last.section };
  }
  if (Array.isArray(raw.completed)) {
    out.completed = [...new Set(raw.completed.filter(isDay))].sort((a, b) => a - b);
  }
  if (isObj(raw.tests)) {
    for (const [k, t] of Object.entries(raw.tests)) {
      if (isObj(t) && typeof t.best === "number" && Number.isFinite(t.best) && typeof t.lastAt === "string") {
        out.tests[k] = { best: t.best, lastAt: t.lastAt };
      }
    }
  }
  if (typeof raw.installDismissed === "boolean") out.installDismissed = raw.installDismissed;
  return out;
}

export function loadProgress(storage: Storage | null = defaultStorage()): Progress {
  if (!storage) return defaults();
  try {
    const s = storage.getItem(STORAGE_KEY);
    return s === null ? defaults() : sanitize(JSON.parse(s));
  } catch {
    return defaults();
  }
}

export function saveProgress(p: Progress, storage: Storage | null = defaultStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage unavailable: progress is simply not persisted */
  }
}

export const setLang = (p: Progress, lang: Lang): Progress => ({ ...p, lang });

export const visit = (p: Progress, day: number, section: SectionId): Progress => ({
  ...p, last: { day, section },
});

export const completeDay = (p: Progress, day: number): Progress => ({
  ...p, completed: [...new Set([...p.completed, day])].sort((a, b) => a - b),
});

export const recordTest = (p: Progress, unit: number, score: number, at: string): Progress => {
  const key = String(unit);
  const best = Math.max(score, p.tests[key]?.best ?? score);
  return { ...p, tests: { ...p.tests, [key]: { best, lastAt: at } } };
};

export const dismissInstall = (p: Progress): Progress => ({ ...p, installDismissed: true });

/** The day the home "Continue" link opens: the next published day once the last one is finished. */
export function resumeDay(p: Progress, published: readonly number[]): number | null {
  if (!p.last) return null;
  const { day } = p.last;
  return p.completed.includes(day) && published.includes(day + 1) ? day + 1 : day;
}
