import type { Lang } from "./langs";
import en from "./ui/en.json";
import vi from "./ui/vi.json";
import ja from "./ui/ja.json";
import zhHant from "./ui/zh-hant.json";
import zhHans from "./ui/zh-hans.json";
import th from "./ui/th.json";
import es from "./ui/es.json";
import id from "./ui/id.json";

export type UiKey = keyof typeof en;

// Typed against en.json, so a language file missing a key fails type-check.
const UI: Record<Lang, Record<UiKey, string>> = {
  en, vi, ja, "zh-hant": zhHant, "zh-hans": zhHans, th, es, id,
};

/** Look up a UI string and replace `{name}` placeholders; a missing var leaves its placeholder as is. */
export function t(lang: Lang, key: UiKey, vars?: Record<string, string | number>): string {
  const table = UI[lang];
  if (!table || !Object.hasOwn(table, key)) throw new Error(`Unknown UI key "${key}" for lang "${lang}"`);
  const s = table[key];
  if (!vars) return s;
  return s.replace(/\{(\w+)\}/g, (m, name: string) => (Object.hasOwn(vars, name) ? String(vars[name]) : m));
}
