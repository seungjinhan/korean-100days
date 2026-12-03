import { describe, expect, it, vi } from "vitest";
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

// The install handler, run against a fake Cache Storage. Requests are keyed by URL.
function installHarness(opts: { prev?: string[]; quotaAfter?: number }) {
  const store = new Map<string, Map<string, string>>();
  let puts = 0;
  const open = (name: string) => {
    if (!store.has(name)) store.set(name, new Map());
    const m = store.get(name)!;
    return {
      keys: async () => [...m.keys()].map((url) => ({ url })),
      match: async (r: { url: string }) => m.get(r.url),
      put: async (r: { url: string }, v: string) => {
        if (opts.quotaAfter !== undefined && ++puts > opts.quotaAfter) throw new Error("QuotaExceededError");
        m.set(r.url, v);
      },
      addAll: async (rs: { url: string }[]) => rs.forEach((r) => m.set(r.url, "fresh")),
    };
  };
  const listeners: Record<string, (e: any) => void> = {};
  const self = {
    registration: { scope: `${O}${S}` },
    location: { origin: O },
    addEventListener: (type: string, fn: (e: any) => void) => (listeners[type] = fn),
    skipWaiting: vi.fn(async () => {}),
  };
  const caches = {
    open: async (n: string) => open(n),
    keys: async () => [...store.keys()],
    delete: async (n: string) => store.delete(n),
  };
  class Request {
    constructor(public url: string) {}
  }
  if (opts.prev) {
    const m = new Map(opts.prev.map((u) => [u, "old"]));
    store.set("k100-__CONTENT_HASH__-oldbuild", m);
  }
  runInNewContext(readFileSync(resolve(__dirname, "../../public/sw.js"), "utf8"), { URL, self, caches, Request });
  const run = async () => {
    let done: Promise<unknown> = Promise.resolve();
    listeners.install({ waitUntil: (p: Promise<unknown>) => (done = p) });
    await done;
  };
  const cache = () => store.get("k100-__CONTENT_HASH__-__BUILD_HASH__");
  const version = () => {
    const postMessage = vi.fn();
    listeners.message({ data: { type: "VERSION" }, ports: [{ postMessage }] });
    return postMessage.mock.calls[0]?.[0];
  };
  return { run, cache, store, self, version };
}

describe("sw install", () => {
  it("precaches the offline page and the scope root", async () => {
    const h = installHarness({});
    await h.run();
    expect([...h.cache()!.keys()].sort()).toEqual([`${O}${S}`, `${O}${S}offline/`].sort());
    expect(h.self.skipWaiting).not.toHaveBeenCalled(); // no same-content cache: new lessons, wait
  });

  it("same lessons: carries over only HTML pages, then skips waiting", async () => {
    const h = installHarness({ prev: [`${O}${S}en/learn/day-1/`, `${O}${S}audio/ab12.mp3`, `${O}${S}_astro/x.js`] });
    await h.run();
    const keys = [...h.cache()!.keys()];
    expect(keys).toContain(`${O}${S}en/learn/day-1/`);
    expect(keys).not.toContain(`${O}${S}audio/ab12.mp3`); // activate carries immutable files
    expect(keys).not.toContain(`${O}${S}_astro/x.js`);
    expect(h.self.skipWaiting).toHaveBeenCalled();
  });

  it("same lessons, quota exceeded while copying: drops the half-filled cache, re-precaches, still installs", async () => {
    const h = installHarness({ prev: [`${O}${S}en/`, `${O}${S}en/learn/day-1/`, `${O}${S}en/learn/day-2/`], quotaAfter: 1 });
    await expect(h.run()).resolves.toBeUndefined();
    expect([...h.cache()!.keys()].sort()).toEqual([`${O}${S}`, `${O}${S}offline/`].sort());
    expect(h.self.skipWaiting).toHaveBeenCalled();
  });

  it("VERSION replies { version, silent }: silent after a same-content install, not after a new-content one", async () => {
    const fresh = installHarness({});
    await fresh.run();
    expect(fresh.version()).toEqual({ version: "k100-__CONTENT_HASH__-__BUILD_HASH__", silent: false });
    const same = installHarness({ prev: [`${O}${S}en/`] });
    await same.run();
    expect(same.version()).toEqual({ version: "k100-__CONTENT_HASH__-__BUILD_HASH__", silent: true });
  });
});
