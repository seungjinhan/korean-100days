import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";
import { BASE } from "../../scripts/base.mjs";

// Load the real public/sw.js (a classic script) in a vm with a stub `self`; its function declarations become globals.
const ctx: Record<string, any> = {
  URL,
  self: {
    registration: { scope: `https://example.org${BASE}/` },
    location: { origin: "https://example.org" },
    addEventListener() {},
  },
};
runInNewContext(readFileSync(resolve(__dirname, "../../public/sw.js"), "utf8"), ctx);

const S = `${BASE}/`;
const O = "https://example.org";

describe("sw isImmutable (carry-over predicate)", () => {
  it("keeps audio, _astro and icons; drops HTML, manifest, other types", () => {
    expect(ctx.isImmutable(`${S}audio/ab12.mp3`, S)).toBe(true);
    expect(ctx.isImmutable(`${S}_astro/x.js`, S)).toBe(true);
    expect(ctx.isImmutable(`${S}icons/icon-192.png`, S)).toBe(true);
    expect(ctx.isImmutable(`${S}en/learn/day-1/`, S)).toBe(false);
    expect(ctx.isImmutable(`${S}offline/`, S)).toBe(false);
    expect(ctx.isImmutable(`${S}manifest.webmanifest`, S)).toBe(false);
    expect(ctx.isImmutable(`${S}audio/ab12.wav`, S)).toBe(false);
  });
});

describe("sw isCacheable (CACHE_URLS filter)", () => {
  it("accepts in-scope pages and static assets", () => {
    expect(ctx.isCacheable(`${O}${S}en/learn/day-1/`, O, S)).toBe(true);
    expect(ctx.isCacheable(`${O}${S}_astro/a.css`, O, S)).toBe(true);
    expect(ctx.isCacheable(`${O}${S}audio/ab12.mp3`, O, S)).toBe(true);
    expect(ctx.isCacheable(`${O}${S}manifest.webmanifest`, O, S)).toBe(true);
  });
  it("rejects other origins, out-of-scope paths, unknown files and junk", () => {
    expect(ctx.isCacheable(`https://firestore.googleapis.com${S}x/`, O, S)).toBe(false);
    expect(ctx.isCacheable(`${O}/other/`, O, S)).toBe(false);
    expect(ctx.isCacheable(`${O}${S}secret.json`, O, S)).toBe(false);
    expect(ctx.isCacheable("not a url", O, S)).toBe(false);
  });
});

describe("sw isBypassed (admin is never served or cached by the worker)", () => {
  it("bypasses /admin/ only", () => {
    expect(ctx.isBypassed(`${S}admin/`, S)).toBe(true);
    expect(ctx.isBypassed(`${S}admin/index.html`, S)).toBe(true);
    expect(ctx.isBypassed(`${S}admin`, S)).toBe(true);
    expect(ctx.isBypassed(`${S}en/info/`, S)).toBe(false);
    expect(ctx.isBypassed(`${S}administrator/`, S)).toBe(false);
  });
  it("CACHE_URLS never caches the admin page", () => {
    expect(ctx.isCacheable(`${O}${S}admin/`, O, S)).toBe(false);
  });
});
