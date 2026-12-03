import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "../..");
const SKIP = ["src/config/themes.ts", "src/lib/theme-css.ts", "src/content/"];
// file: trimmed line. Each is marked with an inline comment in the source.
const ALLOWED = [
  "src/styles/board.css: fill: rgb(0 0 0 / 0.65); /* scrim behind the play badge: not themed */",
  "src/styles/board.css: fill: #fff; /* white glyph on the dark video scrim: not themed */",
  "src/components/ThemePicker.astro: background: rgb(0 0 0 / 0.5); /* dialog backdrop scrim */",
  "src/pages/admin/index.astro: background: rgb(0 0 0 / 0.5); /* dialog backdrop scrim */",
];

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

describe("no hard-coded colours outside the theme source", () => {
  it("uses theme tokens only, except listed scrims", () => {
    const bad: string[] = [];
    for (const f of walk(join(ROOT, "src")).filter((f) => /\.(astro|css|ts)$/.test(f))) {
      const rel = relative(ROOT, f);
      if (SKIP.some((s) => rel.startsWith(s))) continue;
      for (const [i, line] of readFileSync(f, "utf8").split("\n").entries()) {
        if (!/#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/.test(line)) continue;
        if (!ALLOWED.includes(`${rel}: ${line.trim()}`)) bad.push(`${rel}:${i + 1}: ${line.trim()}`);
      }
    }
    expect(bad).toEqual([]);
  });
  it("has no inline style= attribute with a colour literal in .astro files", () => {
    const bad: string[] = [];
    for (const f of walk(join(ROOT, "src")).filter((f) => f.endsWith(".astro"))) {
      for (const [i, line] of readFileSync(f, "utf8").split("\n").entries())
        if (/style=/.test(line) && /#[0-9a-fA-F]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(|PALETTES/.test(line)) bad.push(`${relative(ROOT, f)}:${i + 1}`);
    }
    expect(bad).toEqual([]);
  });
  it("every allowed entry still exists (no stale exceptions)", () => {
    for (const a of ALLOWED) {
      const [file, ...rest] = a.split(": ");
      expect(readFileSync(join(ROOT, file), "utf8").split("\n").map((l) => l.trim())).toContain(rest.join(": "));
    }
  });
});
