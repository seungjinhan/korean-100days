import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { parse } from "node-html-parser";
import { LANGS } from "../../src/i18n/langs";
import { t, type UiKey } from "../../src/i18n/t";
import { CATEGORIES } from "../../src/lib/board";
import { BUDGET, pageWeight } from "../../scripts/check-weight.mjs";

const DIST = resolve(__dirname, "../../dist");
const BASE = "/korean-100days/";
const missing = !existsSync(resolve(DIST, "index.html"));
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");
const file = (p: string) => resolve(DIST, p, "index.html");
const read = (p: string) => parse(readFileSync(file(p), "utf8"));

/** All same-origin JS a page loads, following static imports (what check-weight counts). */
function pageJs(p: string): string {
  const html = readFileSync(file(p), "utf8");
  const seen = new Set<string>();
  const visit = (f: string) => {
    if (seen.has(f) || !existsSync(f)) return;
    seen.add(f);
    for (const m of readFileSync(f, "utf8").matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) visit(resolve(dirname(f), m[1]));
  };
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/g)) visit(resolve(DIST, m[1].slice(BASE.length)));
  return [...seen].map((f) => readFileSync(f, "utf8")).join("\n");
}

const BOARDS = ["video", "info", "info/post"] as const;

describe.skipIf(missing)("boards (needs `npm run build`)", () => {
  it("builds the video list, info list and post page in every language, at the nav tab paths", () => {
    for (const lang of LANGS) {
      for (const b of BOARDS) expect(existsSync(file(`${lang}/${b}`)), `${lang}/${b}`).toBe(true);
      const nav = read(`${lang}/video`).querySelector("nav.navbar")!;
      expect(nav.querySelector("[aria-current=page]")?.getAttribute("href")).toBe(`${BASE}${lang}/video/`);
      expect(read(`${lang}/info`).querySelector("nav.navbar [aria-current=page]")?.getAttribute("href")).toBe(`${BASE}${lang}/info/`);
    }
  });

  it("renders the localized title, state strings, retry and the filter/search/pager shell", () => {
    for (const lang of LANGS) {
      for (const [path, title] of [["video", "nav.video"], ["info", "nav.info"]] as const) {
        const doc = read(`${lang}/${path}`);
        expect(doc.querySelector("h1")?.text).toBe(t(lang, title));
        const root = doc.querySelector("[data-board]")!;
        expect(root.getAttribute("data-lang")).toBe(lang);
        expect(root.getAttribute("data-empty")).toBe(t(lang, "board.empty"));
        expect(root.getAttribute("data-no-results")).toBe(t(lang, "board.no-results"));
        expect(root.getAttribute("data-offline")).toBe(t(lang, "board.offline"));
        expect(JSON.parse(root.getAttribute("data-cats")!)).toEqual(
          Object.fromEntries(CATEGORIES.map((c) => [c, t(lang, `cat.${c}` as UiKey)])),
        );
        expect(root.querySelector("[role=status][data-msg]")).not.toBeNull();
        expect(root.querySelector("[data-skeleton]")?.getAttribute("aria-hidden")).toBe("true");
        expect(root.querySelector("[data-retry]")?.text.trim()).toBe(t(lang, "board.retry"));
        expect(root.querySelector("[data-clear-filters]")?.text.trim()).toBe(t(lang, "board.clear-filters"));
        expect(root.querySelector("[data-more]")).toBeNull();
        // search-field: role=search, a real label, a named clear button
        const search = root.querySelector("form[role=search]")!;
        const input = search.querySelector("input[type=search]")!;
        expect(search.querySelector(`label[for="${input.id}"]`)?.text).toBe(t(lang, "board.search-label"));
        expect(search.querySelector("[data-clear]")?.text.trim()).toBe(t(lang, "board.search-clear"));
        // segmented controls: native radios in named fieldsets; All + 5 categories, mine/all scope
        const cat = root.querySelector("fieldset[data-cat]")!;
        expect(cat.querySelector("legend")?.text).toBe(t(lang, "board.category"));
        expect(cat.querySelectorAll("input[type=radio]").map((r) => r.getAttribute("value"))).toEqual(["all", ...CATEGORIES]);
        expect(cat.querySelector("input[checked]")?.getAttribute("value")).toBe("all");
        const scope = root.querySelector("fieldset[data-scope]")!;
        expect(scope.querySelectorAll("input[type=radio]").map((r) => r.getAttribute("value"))).toEqual(["mine", "all"]);
        expect(scope.text).toContain(t(lang, "board.scope-mine"));
        // pagination landmark, filled in the browser
        expect(root.querySelector("nav[data-pager]")?.getAttribute("aria-label")).toBe(t(lang, "board.pagination"));
        expect(root.querySelector("[data-heading]")?.getAttribute("tabindex")).toBe("-1");
      }
      const info = read(`${lang}/info`).querySelector("[data-board]")!;
      expect(info.getAttribute("data-post-base")).toBe(`${BASE}${lang}/info/post/`);
      const post = read(`${lang}/info/post`);
      const back = post.querySelector("a[data-back]")!;
      expect(back.getAttribute("href")).toBe(`${BASE}${lang}/info/`);
      expect(back.text.trim()).toBe(t(lang, "board.back"));
      expect(post.querySelector("[data-post]")?.getAttribute("data-missing")).toBe(t(lang, "info.not-found"));
    }
  });

  it("board pages ship no Firebase SDK and stay within the page budget", () => {
    for (const b of BOARDS) {
      const js = pageJs(`en/${b}`);
      expect(js, b).toContain("firestore.googleapis.com");
      expect(js, b).not.toMatch(/@firebase|FirebaseError|identitytoolkit/);
      expect(pageWeight(file(`en/${b}`), DIST), b).toBeLessThanOrEqual(BUDGET);
    }
  });

  it("board scripts never assign innerHTML", () => {
    for (const b of BOARDS) expect(pageJs(`en/${b}`), b).not.toMatch(/\.innerHTML\s*=|insertAdjacentHTML|outerHTML\s*=/);
  });

  describe("admin", () => {
    const admin = () => read("admin");
    it("is Korean, noindex, outside the learner layout", () => {
      expect(admin().querySelector("html")?.getAttribute("lang")).toBe("ko");
      expect(admin().querySelector('meta[name="robots"]')?.getAttribute("content")).toContain("noindex");
      expect(admin().querySelector("nav")).toBeNull();
      const skip = admin().querySelector("body a")!;
      expect(skip.getAttribute("class")).toBe("skip-link");
      expect(skip.getAttribute("href")).toBe("#main");
      expect(admin().querySelector("main#main")?.getAttribute("tabindex")).toBe("-1");
      expect(admin().querySelector('link[rel="manifest"]')).toBeNull();
      expect(admin().querySelector("[data-signin]")?.text).toContain("Google로 로그인");
      const cat = admin().querySelector("select#f-category")!;
      expect(cat.hasAttribute("required")).toBe(true);
      expect(cat.querySelectorAll("option").map((o) => o.getAttribute("value"))).toEqual(["", ...CATEGORIES]);
    });
    it("does not register the service worker and is not in the sitemap", () => {
      expect(pageJs("admin")).not.toContain("sw.js");
      expect(readFileSync(resolve(DIST, "sitemap-0.xml"), "utf8")).not.toContain("/admin/");
    });
    it("has a native confirmation dialog and a polite toast region", () => {
      expect(admin().querySelector("dialog[data-dialog]")).not.toBeNull();
      expect(admin().querySelector("[data-toasts]")?.getAttribute("aria-live")).toBe("polite");
    });
  });
});
