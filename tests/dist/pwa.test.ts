import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "node-html-parser";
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

  it("builds an offline page with every language and no redirect script", () => {
    const html = read("offline/index.html");
    const root = parse(html);
    for (const l of LANGS) expect(root.querySelector(`p[lang="${htmlLang(l)}"]`)).not.toBeNull();
    expect(root.querySelector(`a[href='${BASE}/']`)).not.toBeNull();
    expect(root.querySelectorAll("script")).toHaveLength(0);
  });

  it("links the manifest and mounts the status regions on every Base page", () => {
    const root = parse(read("en/index.html"));
    expect(root.querySelector("link[rel=manifest]")).not.toBeNull();
    expect(root.querySelector("[data-offline-banner][role=status]")).not.toBeNull();
    expect(root.querySelector("[data-snackbar] [aria-live=polite]")).not.toBeNull();
    expect(root.querySelector("[data-install-dismiss]")).not.toBeNull();
  });
});
