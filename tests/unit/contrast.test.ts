import { describe, expect, it } from "vitest";
import { contrastRatio } from "../../src/lib/contrast";
import { PALETTES, THEMES, type Palette } from "../../src/config/themes";

describe("contrastRatio (WCAG 2.x)", () => {
  it("gives 21 for black on white and 1 for identical colours", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
  });
  it("passes #767676 on white at 4.5:1 (the classic threshold)", () => {
    expect(contrastRatio("#767676", "#ffffff")).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#777777", "#ffffff")).toBeLessThan(4.5);
  });
  it("accepts upper-case hex", () => {
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21, 1);
  });
});

type Key = keyof Palette;
const AA: [Key, Key][] = [
  ["ink", "bg"], ["ink", "card"], ["muted", "bg"], ["muted", "card"], ["accent", "bg"], ["accent", "card"],
  ["onAccent", "accent"], ["onAccent", "danger"], ["success", "card"], ["danger", "card"],
  ["heroInk", "heroBg"], ["heroInk", "heroBgEnd"], ["heroMuted", "heroBg"], ["heroMuted", "heroBgEnd"],
  ["heroBtnInk", "heroBtnBg"],
  ["danger", "bg"],
  // disabled .pg and .btn (muted on surface); pressed navbar, hovered language option (ink on surface)
  ["muted", "surface"], ["ink", "surface"],
];
const NON_TEXT: [Key, Key][] = [
  ["border", "bg"], ["border", "card"], ["heroAccent", "heroTrack"], ["heroBtnBg", "heroBg"], ["heroBtnBg", "heroBgEnd"],
  // hero focus ring (.today :focus-visible), icon/border uses of success and accent on cards
  ["heroInk", "heroBg"], ["heroInk", "heroBgEnd"], ["success", "card"], ["accent", "card"],
  // video play icon on its scrim (scrim is semi-transparent over a thumbnail; checked against the opaque colour)
  ["onScrim", "scrimStrong"],
];

describe("palette contrast", () => {
  for (const theme of THEMES) {
    for (const mode of ["light", "dark"] as const) {
      const p = PALETTES[theme][mode];
      for (const [fg, bg] of AA) {
        it(`${theme}/${mode}: ${fg} on ${bg} >= 4.5`, () => {
          expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(4.5);
        });
      }
      for (const [fg, bg] of NON_TEXT) {
        it(`${theme}/${mode}: ${fg} on ${bg} >= 3`, () => {
          expect(contrastRatio(p[fg], p[bg])).toBeGreaterThanOrEqual(3);
        });
      }
      it(`${theme}/${mode}: every value is #rrggbb`, () => {
        for (const v of Object.values(p)) expect(v).toMatch(/^#[0-9a-f]{6}$/i);
      });
    }
  }
});

describe("manifest", () => {
  it("theme_color and background_color equal hanji's light bg", async () => {
    const { readFileSync } = await import("node:fs");
    const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8"));
    expect(m.theme_color).toBe(PALETTES.hanji.light.bg);
    expect(m.background_color).toBe(PALETTES.hanji.light.bg);
  });
});
