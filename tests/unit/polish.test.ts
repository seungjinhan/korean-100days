import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PALETTES, THEMES } from "../../src/config/themes";
import { themeCss } from "../../src/lib/theme-css";

const css = readFileSync("src/styles/global.css", "utf8");

describe("hallmark polish: global.css", () => {
  it("has the Hallmark stamp on line 1 and the waiver line on line 2", () => {
    const [l1, l2] = css.split("\n");
    expect(l1).toBe("/* Hallmark · built: the project · redesign: polish · themes: paper, sky, hanji (kept) */");
    expect(l2).toMatch(/waive/i);
  });
  it("clips horizontal overflow on html and body (never hidden)", () => {
    expect(css).toMatch(/html\s*\{[^}]*overflow-x:\s*clip/);
    expect(css).toMatch(/body\s*\{[^}]*overflow-x:\s*clip/);
    expect(css).not.toMatch(/overflow-x:\s*hidden/);
  });
  it("balances headings and has selection, caret and scrollbar tokens", () => {
    expect(css).toContain("text-wrap: balance");
    expect(css).toContain("text-wrap: pretty");
    expect(css).toContain("::selection");
    expect(css).toContain("caret-color");
    expect(css).toContain("scrollbar-color");
  });
  it("has pressed and disabled states, never transition: all", () => {
    expect(css).toContain(":active");
    expect(css).toMatch(/\n\.btn:disabled\s*\{[^}]*cursor:\s*not-allowed/);
    expect(css).toMatch(/\n\.pg:active:not\(:disabled\):not\(\[aria-current\]\)\s*\{/);
    expect(css).not.toMatch(/transition:\s*all/);
  });
  it("pressed quiet buttons keep ink on surface, declared after .btn:active", () => {
    const base = css.indexOf('.btn:active:not(:disabled):not([aria-disabled="true"])');
    const quiet = css.search(/\n\.btn--quiet:active:not\(:disabled\):not\(\[aria-disabled="true"\]\)\s*\{[^}]*surface[^}]*ink/);
    expect(base).toBeGreaterThan(-1);
    expect(quiet).toBeGreaterThan(base);
    expect(css).toMatch(/\.lang-btn:active,\s*\.lang-close:active/);
  });
  it("pressed admin danger buttons keep the danger fill, declared after .btn:active", () => {
    const admin = readFileSync("src/pages/admin/index.astro", "utf8");
    expect(admin).toMatch(/\.btn--danger:active:not\(:disabled\):not\(\[aria-disabled="true"\]\)\s*\{[^}]*var\(--color-danger\)/);
  });
});

describe("hallmark polish: theme swatches", () => {
  it("generates swatch rules from the light palettes", () => {
    const out = themeCss();
    for (const t of THEMES) {
      const p = PALETTES[t].light;
      for (const [i, n] of (["bg", "accent", "ink"] as const).entries()) {
        expect(out).toContain(`--swatch-${t}-${n}:${p[n]};`);
        expect(out).toContain(`.swatch--${t} span:nth-child(${i + 1}){background:var(--swatch-${t}-${n})}`);
      }
    }
  });
  it("ThemePicker has no inline style attribute", () => {
    expect(readFileSync("src/components/ThemePicker.astro", "utf8")).not.toMatch(/style=/);
  });
});

describe("hallmark polish: en.json typography", () => {
  it("has no straight quotes in UI strings", () => {
    const json = JSON.parse(readFileSync("src/i18n/ui/en.json", "utf8")) as Record<string, string>;
    const bad = Object.entries(json).filter(([, v]) => /['"]/.test(v)).map(([k]) => k);
    expect(bad).toEqual([]);
  });
});
