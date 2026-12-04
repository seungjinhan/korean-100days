import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse, type HTMLElement } from "node-html-parser";
import { LANGS } from "../../src/i18n/langs";
import { listLessonDays, loadLesson } from "../../src/lib/content";
import { audioFileName } from "../../src/lib/audio-name";
import { SECTION_IDS } from "../../src/lib/progress";
import { t } from "../../src/i18n/t";

// Lesson pages exist only for days with content. Until real lessons land, run against fixtures:
//   CONTENT_ROOT=tests/fixtures npm run build && CONTENT_ROOT=tests/fixtures npm run test:dist
const DIST = resolve(__dirname, "../../dist");
const BASE = "/korean-100days/";
const missing = !existsSync(resolve(DIST, "index.html"));
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");
const days = listLessonDays();

const builtDays = (lang: string): string[] => {
  const dir = resolve(DIST, lang, "learn");
  return existsSync(dir) ? readdirSync(dir).filter((n) => n.startsWith("day-")) : [];
};

describe.skipIf(missing)("lesson pages (needs `npm run build`)", () => {
  it("builds a page for exactly the days with content, in every language", () => {
    for (const lang of LANGS) {
      expect(builtDays(lang).sort(), lang).toEqual(days.map((d) => `day-${d}`).sort());
    }
  });

  describe.each(days)("/en/learn/day-%i/", (day) => {
    const lesson = loadLesson(day, "en");
    let cached: HTMLElement | undefined;
    const doc = () => (cached ??= parse(readFileSync(resolve(DIST, `en/learn/day-${day}/index.html`), "utf8")));
    const main = () => doc().querySelector("main")!;

    it("has 7 section elements with ids in spec order", () => {
      expect(main().querySelectorAll("section").map((s) => s.id)).toEqual([...SECTION_IDS]);
    });

    it("h1 contains the day title", () => {
      expect(doc().querySelector("h1")?.text).toContain(lesson.title);
    });

    it("every PlayButton points at the hashed mp3 for its Korean text", () => {
      const buttons = main().querySelectorAll("button[data-audio]");
      expect(buttons.length).toBeGreaterThan(0);
      for (const b of buttons) {
        const audio = b.getAttribute("data-audio")!;
        expect(audio).toMatch(/\/audio\/[0-9a-f]{16}\.mp3$/);
        expect(audio).toBe(`${BASE}audio/${audioFileName(b.getAttribute("data-say")!)}`);
      }
      // Dialogue lines, grammar examples, vocab and extra phrases all have a play button.
      const expected = [
        ...lesson.dialogue, ...lesson.grammar.flatMap((g) => g.examples), ...lesson.vocab, ...lesson.extra,
      ].map((x) => x.ko);
      const says = new Set(buttons.map((b) => b.getAttribute("data-say")));
      for (const ko of expected) expect(says.has(ko), ko).toBe(true);
    });

    it("quiz options are radios inside a fieldset with a legend", () => {
      const radios = main().querySelectorAll(".quiz input[type=radio]");
      const items = lesson.review.length + lesson.prevReview.length;
      expect(main().querySelectorAll(".quiz fieldset")).toHaveLength(items);
      expect(radios.length).toBe(
        [...lesson.review, ...lesson.prevReview].reduce((n, q) => n + q.options.length, 0),
      );
      for (const r of radios) {
        const fs = r.closest("fieldset");
        expect(fs).not.toBeNull();
        expect(fs!.querySelector("legend")?.text.trim()).toBeTruthy();
        expect(r.closest("label")).not.toBeNull();
      }
    });

    it("renders a conjugation table for each grammar point with forms", () => {
      const points = main().querySelectorAll("#grammar article");
      expect(points).toHaveLength(lesson.grammar.length);
      lesson.grammar.forEach((g, i) => {
        const table = points[i].querySelector("table");
        if (g.forms.length === 0) {
          expect(table).toBeNull();
          return;
        }
        expect(table!.querySelectorAll("thead th").map((th) => th.text.trim())).toEqual([
          t("en", "grammar.base"), t("en", "grammar.form"),
        ]);
        const rows = table!.querySelectorAll("tbody tr");
        expect(rows).toHaveLength(g.forms.length);
        rows.forEach((tr, j) => {
          expect(tr.querySelectorAll("[lang=ko]").map((el) => el.text.trim())).toEqual([g.forms[j].base, g.forms[j].form]);
          expect(tr.text).toContain(g.forms[j].roma);
        });
      });
    });

    it("shows each word's part of speech", () => {
      const rows = main().querySelectorAll("#vocab li");
      expect(rows).toHaveLength(lesson.vocab.length);
      rows.forEach((li, i) => expect(li.querySelector(".pos")?.text.trim()).toBe(t("en", `pos.${lesson.vocab[i].pos}`)));
    });

    it("blank items name the blank in words; Play all toggles to Stop", () => {
      for (const b of main().querySelectorAll(".blank")) expect(b.text.trim()).toBe(t("en", "quiz.blank"));
      expect(main().querySelector("#play-all")?.getAttribute("data-stop")).toBe(t("en", "audio.stop"));
    });

    it("puts the speed control next to Play all", () => {
      const tools = main().querySelector("#dialogue .tools")!;
      expect(tools.querySelector("#play-all")).not.toBeNull();
      const speed = tools.querySelector("fieldset[data-speed]")!;
      expect(speed.querySelector("legend")?.text).toBe(t("en", "audio.speed"));
      expect(speed.querySelectorAll("label").map((l) => l.text.trim())).toEqual(
        (["audio.speed-slow", "audio.speed-normal", "audio.speed-fast"] as const).map((k) => t("en", k)),
      );
      expect(speed.querySelector("input:checked")?.getAttribute("value")).toBe("normal");
      expect(main().querySelectorAll("fieldset[data-speed]")).toHaveLength(1);
      // Scoped CSS only matches markup that carries the component's scope attribute (set:html would not).
      const svg = speed.querySelector("svg.seg__check")!;
      const scope = Object.keys(speed.attributes).find((n) => n.startsWith("data-astro-cid-"))!;
      expect(scope).toBeTruthy();
      expect(svg.hasAttribute(scope)).toBe(true);
    });

    it("has a progressbar, and Previous (hidden on the first section) left of Next in the action bar", () => {
      const bar = main().querySelector("[role=progressbar]");
      expect(bar?.getAttribute("aria-valuemax")).toBe("7");
      expect(main().querySelector("#lesson-step")?.text.trim()).toBe("1 / 7 · Recap");
      const buttons = main().querySelectorAll(".action-bar button");
      expect(buttons.map((b) => b.id)).toEqual(["lesson-prev", "lesson-next"]);
      expect(buttons[0].text.trim()).toBe("Previous");
      expect(buttons[0].querySelector(".action-bar__prev-label")?.text.trim()).toBe("Previous"); // the name when chevron-only
      expect(buttons[0].hasAttribute("hidden")).toBe(true);
      expect(buttons[0].querySelector("svg[aria-hidden=true]")).not.toBeNull();
      expect(buttons[1].text.trim()).toBe("Next: Dialogue");
      expect(main().querySelector("a#lesson-prev")).toBeNull(); // the old bottom text link is gone
      expect(main().querySelector(".lesson__prev")).toBeNull();
    });

    it("the step text opens a section menu dialog listing the 7 sections", () => {
      const trigger = main().querySelector("button#section-menu-btn")!;
      expect(trigger.getAttribute("aria-haspopup")).toBe("dialog");
      expect(trigger.hasAttribute("disabled")).toBe(true); // inert without JS; src/scripts/section-menu.ts enables it
      expect(trigger.querySelector("#lesson-step")).not.toBeNull();
      const dlg = main().querySelector("dialog#section-menu")!;
      expect(dlg.getAttribute("aria-labelledby")).toBe("section-menu-title");
      expect(dlg.querySelector("#section-menu-title")?.text.trim()).toBe(t("en", "home.this-lesson"));
      const links = dlg.querySelectorAll("ol > li > a");
      expect(links.map((a) => a.getAttribute("href"))).toEqual(SECTION_IDS.map((id) => `#${id}`));
      expect(links.map((a) => a.text.trim().replace(/^\d+\s*/, ""))).toEqual(SECTION_IDS.map((id) => t("en", `section.${id}`)));
      expect(links.map((a) => a.getAttribute("aria-current") ?? null)).toEqual(["step", ...Array(6).fill(null)]);
      expect(dlg.querySelector("button.menu-close")?.text.trim()).toBe(t("en", "theme.close"));
    });

    it("renders the completion screen hidden, with the right next step", () => {
      const done = main().querySelector("#lesson-complete");
      expect(done?.getAttribute("hidden")).not.toBeUndefined();
      expect(done?.querySelector("h2")?.text.trim()).toBe(`Day ${day} complete!`);
      expect(done?.querySelector("h2")?.getAttribute("tabindex")).toBe("-1");
      const action = done!.querySelector("a.btn")!;
      if (days.includes(day + 1)) {
        expect(action.text.trim()).toBe(`Start Day ${day + 1}`);
        expect(action.getAttribute("href")).toBe(`${BASE}en/learn/day-${day + 1}/`);
      } else {
        expect(action.getAttribute("href")).toBe(`${BASE}en/learn/`);
      }
      expect(done!.hasAttribute("data-confetti")).toBe(day % 10 === 0);
    });

    it("recap shows the welcome text when there is no previous day", () => {
      const recap = main().querySelector("section#prev-review")!;
      if (lesson.prevReview.length === 0) {
        expect(recap.text).toContain("Welcome!");
        expect(recap.querySelectorAll("fieldset")).toHaveLength(0);
      } else {
        expect(recap.querySelectorAll("fieldset")).toHaveLength(lesson.prevReview.length);
      }
    });
  });
});
