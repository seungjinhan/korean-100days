// Build-time helpers for src/components/ThemeHead.astro: the theme tokens as CSS custom properties keyed by
// html[data-theme], and the tiny inline script that applies the saved theme before any stylesheet loads.

import { DEFAULT_THEME, PALETTES, THEME_KEY, THEMES, type Palette, type Theme } from "../config/themes";

type Mode = "light" | "dark";

const SHADOW: Record<Theme, Record<Mode, string>> = {
  paper: { light: "0 1px 2px rgb(30 36 51/.06),0 4px 14px rgb(30 36 51/.08)", dark: "0 1px 3px rgb(0 0 0/.5)" },
  sky: { light: "0 2px 10px rgb(31 76 208/.12)", dark: "0 2px 10px rgb(0 0 0/.5)" },
  hanji: { light: "0 1px 0 rgb(28 37 65/.12)", dark: "0 1px 0 rgb(0 0 0/.5)" },
};

/** One faint atmosphere per theme (body background-image). Noise is neutral: its alpha is <= 6%, so the plain bg token stays the contrast reference. */
const grain = (freq: string, alpha: number, light: boolean) =>
  `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 ${light ? 0 : 1} 0 0 0 0 ${light ? 0 : 1} 0 0 0 0 ${light ? 0 : 1} 0 0 0 ${alpha} 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
const wash = (pct: number) =>
  `radial-gradient(ellipse 100% 24rem at 50% 0%,color-mix(in srgb,var(--color-accent) ${pct}%,transparent),transparent)`;
const TEXTURE: Record<Theme, Record<Mode, string>> = {
  hanji: { light: grain(".02 .9", 0.06, true), dark: grain(".02 .9", 0.04, false) },
  paper: { light: grain(".8", 0.06, true), dark: grain(".8", 0.035, false) },
  sky: { light: wash(6), dark: wash(5) },
};

/** `heroBtnInk` -> `--hero-btn-ink`, `onAccent` -> `--color-on-accent`. */
const varName = (key: string) =>
  `--${key.startsWith("hero") ? "" : "color-"}${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

function rule(theme: Theme, mode: Mode): string {
  const p: Palette = PALETTES[theme][mode];
  const vars = Object.entries(p).map(([k, v]) => `${varName(k)}:${v};`).join("");
  return `html[data-theme="${theme}"]{color-scheme:${mode};${vars}--shadow-card:${SHADOW[theme][mode]};--bg-texture:${TEXTURE[theme][mode]};}`;
}

/** Picker swatch colours (bg, accent, ink of each light palette) as tokens plus classes, so the markup carries no inline styles. */
function swatchCss(): string {
  const names = ["bg", "accent", "ink"] as const;
  const tokens = THEMES.flatMap((t) => names.map((n) => `--swatch-${t}-${n}:${PALETTES[t].light[n]};`)).join("");
  const rules = THEMES.flatMap((t) =>
    names.map((n, i) => `.swatch--${t} span:nth-child(${i + 1}){background:var(--swatch-${t}-${n})}`),
  ).join("");
  return `:root{${tokens}}${rules}`;
}

export function themeCss(): string {
  const light = THEMES.map((t) => rule(t, "light").replace(/}$/, `--radius:${PALETTES[t].radius};--radius-pill:999px;}`));
  return `${light.join("")}@media (prefers-color-scheme: dark){${THEMES.map((t) => rule(t, "dark")).join("")}}${swatchCss()}`;
}

/** Self-contained IIFE: saved theme (or the default) onto <html data-theme>, matching theme-color metas. */
export function themeHeadScript(): string {
  const colors = Object.fromEntries(THEMES.map((t) => [t, [PALETTES[t].light.bg, PALETTES[t].dark.bg]]));
  return (
    `(function(){var c=${JSON.stringify(colors)},t=${JSON.stringify(DEFAULT_THEME)},s;` +
    `try{s=localStorage.getItem(${JSON.stringify(THEME_KEY)})}catch(e){}` +
    `if(c.hasOwnProperty(s))t=s;document.documentElement.setAttribute("data-theme",t);` +
    `var m=document.querySelectorAll('meta[name="theme-color"]');` +
    `for(var i=0;i<m.length;i++)m[i].setAttribute("content",c[t][/dark/.test(m[i].getAttribute("media"))?1:0])})()`
  );
}
