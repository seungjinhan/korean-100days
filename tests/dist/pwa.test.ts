import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "node-html-parser";
import { parseHTML } from "linkedom";
import { BASE } from "../../scripts/base.mjs";
import { LANGS, htmlLang } from "../../src/i18n/langs";

const DIST = resolve(__dirname, "../../dist");
const missing = !existsSync(resolve(DIST, "index.html"));
const read = (p: string) => readFileSync(resolve(DIST, p), "utf8");

describe.skipIf(missing)("pwa (needs `npm run build`)", () => {
  it("fills the sw.js cache-name placeholders", () => {
    const sw = read("sw.js");
    expect(sw).not.toContain("__CONTENT_HASH__");
    expect(sw).not.toContain("__BUILD_HASH__");
    expect(sw).toMatch(/const CONTENT = "[0-9a-f]{10}";/);
    expect(sw).toMatch(/const BUILD = "[0-9a-f]{10}";/);
  });

  it("has a manifest relative to the base, with icons that exist", () => {
    const m = JSON.parse(read("manifest.webmanifest"));
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("./");
    expect(m.scope).toBe("./");
    for (const i of m.icons) expect(existsSync(resolve(DIST, i.src))).toBe(true);
  });

  it("builds an offline page with every language and no redirect", () => {
    const html = read("offline/index.html");
    const root = parse(html);
    for (const l of LANGS) expect(root.querySelector(`p[lang="${htmlLang(l)}"]`)).not.toBeNull();
    expect(root.querySelector(`a[href='${BASE}/']`)).not.toBeNull();
    // The theme script in <head> (tests/dist/theme.test.ts) and the saved-links script in <body>.
    const scripts = root.querySelectorAll("script");
    expect(scripts).toHaveLength(2);
    expect(root.querySelectorAll("head script")).toHaveLength(1);
    for (const s of scripts) expect(s.text).not.toMatch(/location\.(replace|assign|href\s*=)/);
  });

  // Runs the offline page's inline script in linkedom with a given localStorage.
  function offline(storage: Storage | "blocked") {
    const html = read("offline/index.html");
    const { document, window } = parseHTML(html);
    const localStorage =
      storage === "blocked"
        ? new Proxy({}, { get: () => { throw new Error("SecurityError"); } })
        : storage;
    const code = parse(html).querySelector("body script")!.text;
    new Function("document", "window", "localStorage", code)(document, window, localStorage);
    return document;
  }
  const mem = (v: unknown) => ({ getItem: () => JSON.stringify(v) }) as unknown as Storage;

  it("offline page links the saved language home and last lesson", () => {
    const doc = offline(mem({ v: 1, lang: "es", last: { day: 4, section: "vocab" }, completed: [] }));
    const list = doc.getElementById("saved")!;
    expect(list.hidden).toBe(false);
    const links = [...list.querySelectorAll("a")].map((a) => [a.getAttribute("href"), a.textContent, a.getAttribute("lang")]);
    expect(links).toEqual([
      [`${BASE}/es/learn/day-4/`, "Continuar Día 4", "es"],
      [`${BASE}/es/`, expect.any(String), "es"],
    ]);
  });

  it("offline page shows no saved links without progress, with junk, or with storage blocked", () => {
    for (const s of [mem(null), mem({ lang: "<img>" }), "blocked" as const]) {
      const doc = offline(s);
      expect(doc.getElementById("saved")!.hidden).toBe(true);
      expect(doc.querySelectorAll("#saved a")).toHaveLength(0);
    }
  });

  it("links the manifest and mounts the status regions on every Base page", () => {
    const root = parse(read("en/index.html"));
    expect(root.querySelector("link[rel=manifest]")).not.toBeNull();
    expect(root.querySelector("[data-offline-banner][role=status]")).not.toBeNull();
    expect(root.querySelector("[data-snackbar] [aria-live=polite]")).not.toBeNull();
    expect(root.querySelector("[data-install-dismiss]")).not.toBeNull();
  });
});
