import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { PALETTES, THEME_KEY } from "../../src/config/themes";

const DIST = resolve(__dirname, "../../dist");
const missing = !existsSync(resolve(DIST, "index.html"));
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");

const html = (path: string) => readFileSync(resolve(DIST, path), "utf8");
const head = (src: string) => src.slice(0, src.indexOf("</head>"));

const PAGES = [
  "en/index.html",
  "en/learn/day-1/index.html",
  "index.html",
  "admin/index.html",
  "offline/index.html",
];

describe.skipIf(missing)("theme head (needs `npm run build`)", () => {
  for (const path of PAGES) {
    describe(path, () => {
      it('has <html data-theme="hanji">', () => {
        expect(html(path)).toMatch(/<html\b[^>]*\sdata-theme="hanji"/);
      });

      it("runs the theme script before every stylesheet in <head>", () => {
        const h = head(html(path));
        const script = h.indexOf(THEME_KEY);
        expect(script).toBeGreaterThan(-1);
        expect(h.lastIndexOf("<script", script)).toBeGreaterThan(-1);
        // The theme script is the first <script> in the head.
        expect(h.indexOf("<script")).toBe(h.lastIndexOf("<script", script));

        const link = h.search(/<link\b[^>]*rel="?stylesheet/);
        if (link > -1) expect(script).toBeLessThan(link);
        const styles = [...h.matchAll(/<style\b[^>]*>/g)].map((m) => m.index!);
        expect(styles.length).toBeGreaterThan(0);
        for (const at of styles) expect(script).toBeLessThan(at);
      });

      it("ships hanji theme-color metas for light and dark", () => {
        const h = head(html(path));
        expect(h).toContain(`<meta name="theme-color" content="${PALETTES.hanji.light.bg}" media="(prefers-color-scheme: light)">`);
        expect(h).toContain(`<meta name="theme-color" content="${PALETTES.hanji.dark.bg}" media="(prefers-color-scheme: dark)">`);
      });
    });
  }

  it("inlines the theme tokens on a lesson page", () => {
    const h = head(html("en/learn/day-1/index.html"));
    expect(h).toContain("--hero-bg:");
    expect(h).toContain(`html[data-theme="hanji"]{`);
  });

  it("gives the offline page its own per-theme colours", () => {
    const h = head(html("offline/index.html"));
    for (const t of ["paper", "sky", "hanji"] as const) {
      expect(h).toContain(`html[data-theme="${t}"]{color-scheme:light;--bg:${PALETTES[t].light.bg}`);
      expect(h).toContain(`html[data-theme="${t}"]{color-scheme:dark;--bg:${PALETTES[t].dark.bg}`);
    }
  });
});
