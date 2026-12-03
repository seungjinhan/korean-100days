export type Lang = "en" | "vi" | "ja" | "zh-hant" | "zh-hans" | "th" | "es" | "id";

export const LANGS: readonly Lang[] = ["en", "vi", "ja", "zh-hant", "zh-hans", "th", "es", "id"];
export const DEFAULT_LANG: Lang = "en";

const HTML_LANG: Record<Lang, string> = {
  en: "en", vi: "vi", ja: "ja", "zh-hant": "zh-Hant", "zh-hans": "zh-Hans", th: "th", es: "es", id: "id",
};
const NATIVE_NAME: Record<Lang, string> = {
  en: "English", vi: "Tiếng Việt", ja: "日本語", "zh-hant": "繁體中文",
  "zh-hans": "简体中文", th: "ไทย", es: "Español", id: "Bahasa Indonesia",
};

export function isLang(x: string): x is Lang {
  return (LANGS as readonly string[]).includes(x);
}
export const htmlLang = (l: Lang): string => HTML_LANG[l];
export const nativeName = (l: Lang): string => NATIVE_NAME[l];

const base = (): string => import.meta.env.BASE_URL.replace(/\/+$/, "");

/** Swap the language segment right after the base; a path without one goes to `<base>/<to>/`. */
export function altLangPath(pathname: string, to: Lang): string {
  const b = base();
  const rest = pathname.startsWith(b) ? pathname.slice(b.length) : pathname;
  const segs = rest.split("/").filter(Boolean);
  if (segs.length && isLang(segs[0])) segs.shift();
  return `${b}/${[to, ...segs].join("/")}/`;
}

export function pickLang(navigatorLanguages: readonly string[]): Lang {
  for (const raw of navigatorLanguages) {
    const tag = raw.toLowerCase();
    const prefix = tag.split("-")[0];
    if (prefix === "zh") {
      return /-(tw|hk|mo|hant)\b/.test(tag) ? "zh-hant" : "zh-hans";
    }
    if (isLang(prefix)) return prefix;
  }
  return DEFAULT_LANG;
}
