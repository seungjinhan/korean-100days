import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEMES } from "../../src/config/themes";
import { themeCss } from "../../src/lib/theme-css";

const css = readFileSync("src/styles/global.css", "utf8");

const board = readFileSync("src/styles/board.css", "utf8");
const lessonTs = readFileSync("src/scripts/lesson.ts", "utf8");
const navbar = readFileSync("src/components/NavBar.astro", "utf8");
const rule = (src: string, sel: string) => src.match(new RegExp(`${sel.replace(/[.[\]()*:]/g, "\\$&")}\\s*\\{([^}]*)\\}`))?.[1] ?? "";

describe("entrance motion", () => {
  it("only hides content under the script-added .enter-item class, animating transform and opacity", () => {
    const m = css.match(/\.enter-item\s*\{([^}]*)\}/);
    expect(m).not.toBeNull();
    expect(m![1]).toMatch(/animation:\s*enter\b/);
    const k = css.match(/@keyframes enter\s*\{([\s\S]*?)\n\}/);
    expect(k![1]).toMatch(/opacity/);
    expect(k![1]).toMatch(/translateY\(var\(--rise\)\)/);
    expect(k![1].replace(/opacity|transform|translateY\(var\(--rise\)\)|translateY\(0\)|from|to/g, "")).not.toMatch(/[a-z]{3,}:/);
    expect(css).not.toMatch(/^\.enter-item\s*,?\s*\{[^}]*opacity:\s*0/m);
  });
  it("first open is fade-up: --rise is 12px and the stagger is 120ms (fade-up guide)", () => {
    expect(css).toMatch(/--rise:\s*12px/);
    expect(rule(css, ".enter-item")).toMatch(/calc\(var\(--i, 0\) \* 120ms\)/);
  });
  it("a lesson section change is an opacity-only 160ms fade, no translate, no stagger (fade guide)", () => {
    const k = css.match(/@keyframes fade\s*\{([\s\S]*?)\n\}/);
    expect(k).not.toBeNull();
    expect(k![1]).toMatch(/opacity/);
    expect(k![1]).not.toMatch(/transform|translate/);
    const r = rule(css, ".enter-item--fade");
    expect(r).toMatch(/animation:\s*fade 160ms/);
    expect(r).toMatch(/animation-delay:\s*0ms/);
    expect(lessonTs).toMatch(/enter\(\[byId\(id\)\], "fade"\)/);
  });
  it("under reduced motion every entrance is a 160ms opacity-only fade, not removed (reduced-motion guide)", () => {
    const block = css.match(/@media \(prefers-reduced-motion: reduce\)\s*\{([\s\S]*?)\n\}\n/)![1];
    expect(block).not.toMatch(/animation:\s*none/);
    const r = block.match(/\.enter-item\s*\{([^}]*)\}/)![1];
    expect(r).toMatch(/animation-name:\s*fade/);
    expect(r).toMatch(/animation-duration:\s*160ms/);
    expect(r).toMatch(/animation-delay:\s*0ms/);
  });
  it("entrance.ts never returns early for reduced motion", () => {
    expect(readFileSync("src/scripts/entrance.ts", "utf8")).not.toMatch(/matchMedia|return;/);
  });
});

describe("disabled and pressed contrast", () => {
  it(".pg:disabled keeps its text contrast: no opacity (disabled-button, color-contrast guides)", () => {
    const r = rule(board, ".pg:disabled");
    expect(r).toMatch(/color:\s*var\(--color-muted\)/);
    expect(r).toMatch(/background:\s*var\(--color-surface\)/);
    expect(r).toMatch(/cursor:\s*not-allowed/);
    expect(r).not.toMatch(/opacity/);
  });
  it("a busy or aria-disabled .btn keeps text contrast: muted on surface, no opacity", () => {
    for (const [src, sel] of [[board, '.btn[aria-disabled="true"]'], [readFileSync("src/pages/admin/index.astro", "utf8"), '.btn[aria-disabled="true"]']] as const) {
      const r = src.match(/\.btn\[aria-busy="true"\],\s*\.btn\[aria-disabled="true"\]\s*\{([^}]*)\}|\.btn\[aria-disabled="true"\]\s*\{([^}]*)\}/);
      const body = (r?.[1] ?? r?.[2]) ?? "";
      expect(body, sel).toMatch(/color:\s*var\(--color-muted\)/);
      expect(body).toMatch(/background:\s*var\(--color-surface\)/);
      expect(body).not.toMatch(/opacity/);
    }
  });
  it("navbar pressed state changes the surface, not the opacity", () => {
    expect(rule(navbar, "a:active")).toMatch(/background:\s*var\(--color-surface\)/);
    expect(navbar).not.toMatch(/opacity/);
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
