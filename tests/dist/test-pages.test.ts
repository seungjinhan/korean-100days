import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "node-html-parser";
import { LANGS } from "../../src/i18n/langs";
import { listLessonDays, listTestUnits, loadCurriculum, loadTest } from "../../src/lib/content";
import { t } from "../../src/i18n/t";

// Test pages exist only for units with content. Until real tests land, run against fixtures:
//   CONTENT_ROOT=tests/fixtures npm run build && CONTENT_ROOT=tests/fixtures npm run test:dist
const DIST = resolve(__dirname, "../../dist");
const BASE = "/korean-100days/";
const missing = !existsSync(resolve(DIST, "index.html"));
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");
const units = listTestUnits();
const read = (p: string) => parse(readFileSync(resolve(DIST, p, "index.html"), "utf8"));

describe.skipIf(missing)("unit test pages (needs `npm run build`)", () => {
  it("builds a unit page for exactly the units with content, in every language", () => {
    for (const lang of LANGS) {
      const dir = resolve(DIST, lang, "test");
      const built = existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith("unit-")) : [];
      expect(built.sort(), lang).toEqual(units.map((u) => `unit-${u}`).sort());
    }
  });

  it("lists 10 units; only units with content are links", () => {
    const cur = loadCurriculum();
    for (const lang of LANGS) {
      const doc = read(`${lang}/test`);
      const rows = doc.querySelectorAll("main li.test-row");
      expect(rows.length, lang).toBe(10);
      expect(doc.querySelector("h1")?.text).toBe(t(lang, "test.list"));
      rows.forEach((row, i) => {
        const unit = i + 1;
        const title = cur.units.find((u) => u.unit === unit)!.title[lang];
        expect(row.text, `${lang} unit ${unit}`).toContain(title);
        const a = row.querySelector("a");
        if (units.includes(unit)) {
          expect(a?.getAttribute("href"), `${lang} unit ${unit}`).toBe(`${BASE}${lang}/test/unit-${unit}/`);
          expect(a?.text).toContain(t(lang, "test.start"));
          expect(row.querySelector(".test-row__best")).not.toBeNull();
        } else {
          expect(a, `${lang} unit ${unit}`).toBeNull();
          expect(row.text).toContain(t(lang, "common.coming-soon"));
        }
      });
    }
  });

  describe.each(units)("/en/test/unit-%i/", (unit) => {
    const test = loadTest(unit, "en");
    const doc = () => read(`en/test/unit-${unit}`);

    it("has one fieldset per item, inside a form, and a submit button", () => {
      const form = doc().querySelector("main form")!;
      expect(form).not.toBeNull();
      expect(form.querySelectorAll("fieldset").length).toBe(test.items.length);
      expect(form.querySelector("button[type=submit]")?.text).toBe(t("en", "test.submit"));
      expect(form.querySelectorAll("button.quiz-item__check").length).toBe(0);
    });

    it("has a speed control above the questions and a status line for audio", () => {
      const d = doc();
      const speed = d.querySelectorAll("fieldset[data-speed]");
      expect(speed).toHaveLength(1);
      expect(speed[0].querySelector("legend")?.text).toBe(t("en", "audio.speed"));
      expect(speed[0].querySelectorAll("input[type=radio]").map((i) => i.getAttribute("value"))).toEqual(["slow", "normal", "fast"]);
      const scope = Object.keys(speed[0].attributes).find((n) => n.startsWith("data-astro-cid-"))!;
      const svgs = speed[0].querySelectorAll("svg.seg__check");
      expect(svgs).toHaveLength(3);
      svgs.forEach((svg) => expect(svg.hasAttribute(scope)).toBe(true));
      expect(d.querySelector("#audio-status")?.getAttribute("role")).toBe("status");
      expect(d.querySelector(".unit-test")?.getAttribute("data-unavailable")).toBe(t("en", "audio.unavailable"));
      expect(d.querySelector("form")!.querySelector("fieldset[data-speed]")).toBeNull();
    });

    it("ships the play wiring, so listen items can play", () => {
      const d = doc();
      // The page script and every chunk it imports (the wiring lives in a shared chunk).
      const seen = new Set<string>();
      const load = (file: string): string => {
        if (seen.has(file)) return "";
        seen.add(file);
        const js = readFileSync(resolve(DIST, file), "utf8");
        const deps = [...js.matchAll(/from"\.\/([^"]+\.js)"/g)].map((m) => load(`_astro/${m[1]}`));
        return [js, ...deps].join("\n");
      };
      const code = d
        .querySelectorAll("script")
        .map((s) => {
          const src = s.getAttribute("src");
          return src ? load(src.replace(BASE, "")) : s.text;
        })
        .join("\n");
      expect(code).toContain("button[data-say]");
      expect(code).toContain("speechSynthesis");
      expect(d.querySelectorAll("button[data-say]").length).toBeGreaterThan(0);
    });

    it("gives every item a unique id, so wrong-list rows can link to it", () => {
      const ids = doc().querySelectorAll("li.quiz-item").map((li) => li.id);
      expect(ids.length).toBe(test.items.length);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.every((id) => id.startsWith(`u${unit}-`))).toBe(true);
    });

    it("renders the result view hidden, with a heading and a retake button", () => {
      const result = doc().querySelector("#test-result")!;
      expect(result.hasAttribute("hidden")).toBe(true);
      expect(result.querySelector("h2")?.getAttribute("tabindex")).toBe("-1");
      expect(result.querySelector("#test-retake")?.text).toBe(t("en", "test.retake"));
    });

    it("carries the days that have a lesson page for the review links", () => {
      const days = JSON.parse(doc().querySelector("[data-lesson-days]")!.getAttribute("data-lesson-days")!);
      expect(days).toEqual(listLessonDays());
    });
  });

  it.runIf(units.length === 0)("has no unit pages when no test content exists", () => {
    expect(existsSync(resolve(DIST, "en/test/unit-1"))).toBe(false);
  });
});
