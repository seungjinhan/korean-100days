import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEMES } from "../../src/config/themes";
import { themeCss } from "../../src/lib/theme-css";

const css = readFileSync("src/styles/global.css", "utf8");

describe("entrance motion", () => {
  it("only hides content under the script-added .enter-item class, animating transform and opacity", () => {
    const m = css.match(/\.enter-item\s*\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/animation:\s*enter\b/);
    const k = css.match(/@keyframes enter\s*\{([\s\S]*?)\n\}/);
    expect(k![1]).toMatch(/opacity/);
    expect(k![1]).toMatch(/translateY\(8px\)/);
    expect(k![1].replace(/opacity|transform|translateY\(8px\)|translateY\(0\)|from|to/g, "")).not.toMatch(/[a-z]{3,}:/);
    expect(css).not.toMatch(/^\.enter-item\s*,?\s*\{[^}]*opacity:\s*0/m);
  });
  it("has a reduced-motion rule that turns the entrance off", () => {
    expect(css).toMatch(/@media \(prefers-reduced-motion: reduce\)\s*\{[^@]*\.enter-item\s*\{[^}]*animation:\s*none/);
  });
});

describe("theme atmosphere", () => {
  it("defines --bg-texture in every theme block, light and dark, and body uses it", () => {
    const out = themeCss();
    for (const t of THEMES) {
      const blocks = out.match(new RegExp(`html\\[data-theme="${t}"\\]\\{[^}]*\\}`, "g")) ?? [];
      expect(blocks.length).toBe(2);
      for (const b of blocks) expect(b).toContain("--bg-texture:");
    }
    expect(css).toMatch(/body\s*\{[^}]*background-image:\s*var\(--bg-texture\)/);
    expect(css).not.toMatch(/background-attachment:\s*fixed/);
  });
  it("keeps every texture alpha and wash percentage at 6% or less, with no permanent fill", () => {
    const out = themeCss();
    const noise = [...out.matchAll(/0 0 0 ([\d.]+) 0'/g)].map((m) => Number(m[1]) * 100);
    const wash = [...out.matchAll(/--color-accent\) ([\d.]+)%,transparent\)/g)].map((m) => Number(m[1]));
    expect(noise.length).toBe(4);
    expect(wash.length).toBe(2);
    for (const v of [...noise, ...wash]) expect(v).toBeLessThanOrEqual(6);
    expect(css).toMatch(/\.enter-item\s*\{[^}]*ease-out backwards/);
  });
});
