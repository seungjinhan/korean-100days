// Visual theme choice (spec 2026-12-03-visual-themes §4.1): saved in the browser, separate from the progress record.
// The inline head script (src/lib/theme-css.ts) applies the saved theme before CSS; this module is for the picker.

import { DEFAULT_THEME, PALETTES, THEME_KEY, THEMES, type Theme } from "../config/themes";

export const isTheme = (v: unknown): v is Theme => typeof v === "string" && (THEMES as readonly string[]).includes(v);

function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadTheme(storage: Storage | null = defaultStorage()): Theme {
  try {
    const v = storage?.getItem(THEME_KEY);
    return isTheme(v) ? v : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: Theme, storage: Storage | null = defaultStorage()): void {
  try {
    storage?.setItem(THEME_KEY, theme);
  } catch {
    /* storage unavailable: the theme still applies to this page, it just isn't remembered */
  }
}

function prefersDark(): boolean {
  try {
    return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

/** Sets `<html data-theme>` and the address-bar colour. A meta with a `media` query keeps its own mode. */
export function applyTheme(theme: Theme, doc: Document = document): void {
  doc.documentElement.dataset.theme = theme;
  for (const meta of doc.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    const media = meta.getAttribute("media");
    const dark = media ? media.includes("dark") : prefersDark();
    meta.setAttribute("content", PALETTES[theme][dark ? "dark" : "light"].bg);
  }
}
