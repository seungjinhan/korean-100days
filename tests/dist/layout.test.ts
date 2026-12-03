import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse, type HTMLElement } from "node-html-parser";
import { LANGS, htmlLang, nativeName } from "../../src/i18n/langs";

const DIST = resolve(__dirname, "../../dist");
const BASE = "/korean-100days/";
const missing = !existsSync(resolve(DIST, "index.html"));
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");

// Parsed lazily (and cached) so collecting the suite never reads a missing dist/.
const cache = new Map<string, HTMLElement>();
function page(path: string): HTMLElement {
  if (!cache.has(path)) cache.set(path, parse(readFileSync(resolve(DIST, path, "index.html"), "utf8")));
  return cache.get(path)!;
}

const FOCUSABLE = "a[href], button, summary, input, select, textarea, [tabindex]";
const firstFocusable = (root: HTMLElement): HTMLElement | undefined =>
  root.querySelectorAll(FOCUSABLE).find((el) => el.getAttribute("tabindex") !== "-1");

const REGIONAL_INDICATOR = /[\u{1F1E6}-\u{1F1FF}]/u;
const TABS = ["learn", "video", "test", "info"];

describe.skipIf(missing)("layout (needs `npm run build`)", () => {
  describe("/en/", () => {
    const en = () => page("en");

    it("home has the hero card and 7 section links in SECTION_IDS order", () => {
      const links = en().querySelectorAll("#sections a").map((a) => a.getAttribute("href"));
      expect(links).toEqual(
        ["prev-review", "dialogue", "grammar", "vocab", "culture", "extra", "review"].map(
          (id) => `${BASE}en/learn/day-1/#${id}`,
        ),
      );
      const hero = en().querySelector(".today")!;
      expect(hero.querySelector("#resume-link")).not.toBeNull();
      expect(hero.querySelector("[role=progressbar]")).not.toBeNull();
    });

    it("home vi page has the vi 'this lesson' heading", () => {
      expect(page("vi").querySelector("h2.sections__title")?.text).toContain("Bài học này");
    });

    it("each section row has number mark, then name, then a hidden resume badge with an aria-hidden icon", () => {
      for (const li of en().querySelectorAll("#sections li")) {
        const kids = li.querySelector("a")!.childNodes.filter((n) => n.nodeType === 1).map((n) => (n as HTMLElement).getAttribute("class"));
        expect(kids).toEqual(["sections__mark", "sections__name", "sections__badge"]);
        const badge = li.querySelector(".sections__badge")!;
        expect(badge.hasAttribute("hidden")).toBe(true);
        expect(badge.querySelector("[aria-hidden=true]")).not.toBeNull();
        expect(badge.text).toContain("Continue here");
      }
    });

    it("has html[lang=en]", () => {
      expect(en().querySelector("html")?.getAttribute("lang")).toBe("en");
    });

    it("has the skip link as the first focusable element, pointing at main#main[tabindex=-1]", () => {
      const first = firstFocusable(en().querySelector("body")!);
      expect(first?.tagName).toBe("A");
      expect(first?.getAttribute("href")).toBe("#main");
      expect(en().querySelector("main#main")?.getAttribute("tabindex")).toBe("-1");
    });

    it("has named navs with the 4 tab links and no current tab on home", () => {
      const navs = en().querySelectorAll("nav[aria-label]");
      expect(navs.length).toBeGreaterThan(0);
      for (const nav of navs) {
        expect(nav.querySelectorAll("a").map((a) => a.getAttribute("href"))).toEqual(
          TABS.map((tab) => `${BASE}en/${tab}/`),
        );
        expect(nav.querySelectorAll("[aria-current]")).toHaveLength(0);
      }
    });

    it("has 8 hreflang alternates with absolute URLs", () => {
      const alts = en().querySelectorAll("link[rel=alternate][hreflang]");
      expect(alts).toHaveLength(8);
      expect(alts.map((l) => l.getAttribute("hreflang"))).toEqual(LANGS.map(htmlLang));
      expect(alts[1].getAttribute("href")).toBe(`https://seungjinhan.github.io${BASE}vi/`);
    });

    it("has #secret-entry, viewport-fit=cover and the manifest link", () => {
      expect(en().querySelector("#secret-entry")).not.toBeNull();
      expect(en().querySelector("meta[name=viewport]")?.getAttribute("content")).toContain("viewport-fit=cover");
      expect(en().querySelector("link[rel=manifest]")?.getAttribute("href")).toBe(`${BASE}manifest.webmanifest`);
    });

    it("does not show the machine-translation notice", () => {
      expect(en().querySelector(".mt-notice")).toBeNull();
    });

    it("renders the resume prompt with a start link and a progressbar", () => {
      const start = en().querySelector("#resume-link");
      expect(start?.getAttribute("href")).toBe(`${BASE}en/learn/day-1/`);
      expect(start?.text.trim()).toBe("Start Day 1");
      const bar = en().querySelector("[role=progressbar]");
      expect(bar?.getAttribute("aria-valuenow")).toBe("0");
      expect(bar?.getAttribute("aria-valuemax")).toBe("100");
      expect(en().querySelector("#progress-text")?.text.trim()).toBe("0 / 100 days");
    });

    it("lists the published days for the Continue link (never an unpublished day)", () => {
      const days = JSON.parse(en().querySelector(".resume")!.getAttribute("data-published")!);
      expect(days).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    });
  });

  it("/en/learn/ marks only the learn tab aria-current=page", () => {
    for (const nav of page("en/learn").querySelectorAll("nav[aria-label]")) {
      const current = nav.querySelectorAll("[aria-current]");
      expect(current).toHaveLength(1);
      expect(current[0].getAttribute("aria-current")).toBe("page");
      expect(current[0].getAttribute("href")).toBe(`${BASE}en/learn/`);
    }
  });

  it("/zh-hant/ has html[lang=zh-Hant]", () => {
    expect(page("zh-hant").querySelector("html")?.getAttribute("lang")).toBe("zh-Hant");
  });

  it("every non-en home shows the machine-translation notice", () => {
    for (const lang of LANGS.filter((l) => l !== "en")) {
      expect(page(lang).querySelector(".mt-notice"), lang).not.toBeNull();
    }
  });

  describe("language picker on /vi/", () => {
    const picker = () => page("vi").querySelector(".lang-picker")!;

    const radios = () => picker().querySelectorAll('input[type="radio"][name="lang"]');
    const label = (r: any) => r.closest("label");

    it("is a radio group of the 8 native names, each with its own lang attribute, and no link list", () => {
      const r = radios();
      expect(r.map((x: any) => x.getAttribute("value"))).toEqual([...LANGS]);
      expect(r.map((x: any) => label(x).getAttribute("lang"))).toEqual(LANGS.map(htmlLang));
      expect(r.map((x: any) => label(x).text.trim())).toEqual(LANGS.map(nativeName));
      expect(r.map((x: any) => x.getAttribute("data-href"))).toEqual(LANGS.map((l) => `${BASE}${l}/`));
      expect(picker().querySelectorAll("a")).toHaveLength(0);
      expect(picker().querySelector("fieldset > legend")).not.toBeNull();
    });

    it("sits in a dialog opened by a button, with the current language checked", () => {
      expect(picker().querySelector("button.lang-btn[aria-haspopup=dialog]")).not.toBeNull();
      expect(picker().querySelector("dialog#lang-dialog[aria-labelledby]")).not.toBeNull();
      const checked = radios().filter((x: any) => x.hasAttribute("checked"));
      expect(checked).toHaveLength(1);
      expect(label(checked[0]).text.trim()).toBe("Tiếng Việt");
    });

    it("has no flag emoji", () => {
      expect(REGIONAL_INDICATOR.test(picker().text)).toBe(false);
      expect(REGIONAL_INDICATOR.test(page("vi").text)).toBe(false);
    });
  });

  it("root index.html is an inline radio group of the 8 native names with lang attributes, no dialog", () => {
    const form = page(".").querySelector("form.lang-form")!;
    const r = form.querySelectorAll('input[type="radio"][name="lang"]');
    expect(r.map((x: any) => x.getAttribute("data-href"))).toEqual(LANGS.map((l) => `${BASE}${l}/`));
    expect(r.map((x: any) => x.closest("label").getAttribute("lang"))).toEqual(LANGS.map(htmlLang));
    expect(r.map((x: any) => x.closest("label").querySelector(".lang-name")?.text.trim())).toEqual(LANGS.map(nativeName));
    expect(form.querySelectorAll("a")).toHaveLength(0);
    expect(page(".").querySelector("dialog")).toBeNull();
    expect(REGIONAL_INDICATOR.test(page(".").text)).toBe(false);
  });
});

describe.skipIf(missing)("sitemap (needs `npm run build`)", () => {
  it("lists real pages only: no admin, offline or post-detail pages", () => {
    const xml = readFileSync(resolve(DIST, "sitemap-0.xml"), "utf8");
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
    expect(locs.length).toBeGreaterThan(0);
    expect(locs.some((u) => u.endsWith(`${BASE}en/learn/day-1/`))).toBe(true);
    for (const u of locs) expect(u).not.toMatch(/\/(admin|offline|info\/post)\//);
  });
});
