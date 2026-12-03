// Service worker. The two placeholders are replaced after the build (scripts/pwa-integration.mjs).
const CONTENT = "__CONTENT_HASH__";
const BUILD = "__BUILD_HASH__";
const PREFIX = "k100-";
const CACHE = `${PREFIX}${CONTENT}-${BUILD}`;
const SCOPE = self.registration.scope; // always ends with "/"
const SCOPE_PATH = new URL(SCOPE).pathname;
const OFFLINE = `${SCOPE}offline/`;

// Set by install when the lessons are unchanged: the page must not offer a refresh for this worker.
let silent = false;

// The offline page, and the root so its link works offline.
const precache = async () =>
  (await caches.open(CACHE)).addAll([OFFLINE, SCOPE].map((u) => new Request(u, { cache: "reload" })));

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      await precache();
      const old = (await caches.keys()).filter((k) => k !== CACHE && k.startsWith(`${PREFIX}${CONTENT}-`));
      if (old.length) {
        // Same lessons as before: carry over the pages the learner has opened (activate carries audio and
        // assets), then update silently.
        try {
          const cache = await caches.open(CACHE);
          const prev = await caches.open(old[old.length - 1]);
          for (const req of await prev.keys()) {
            if (!new URL(req.url).pathname.endsWith("/") || (await cache.match(req))) continue;
            await cache.put(req, await prev.match(req));
          }
        } catch {
          // Quota: drop the half-filled copy and start clean; pages are cached again as they are visited.
          await caches.delete(CACHE);
          await precache();
        }
        silent = true;
        await self.skipWaiting();
      }
      // Otherwise new lessons were added: wait, and the page offers a refresh.
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      const old = (await caches.keys()).filter((k) => k.startsWith(PREFIX) && k !== CACHE);
      if (old.length) {
        // Keep audio and assets the learner already has; HTML is network-first, so it is not carried.
        const prev = await caches.open(old[old.length - 1]);
        for (const req of await prev.keys()) {
          if (!isImmutable(new URL(req.url).pathname, SCOPE_PATH) || (await cache.match(req))) continue;
          try {
            await cache.put(req, await prev.match(req));
          } catch {
            /* quota */
          }
        }
      }
      for (const k of old) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  else if (event.data?.type === "CACHE_URLS") event.waitUntil(cacheUrls(event.data.urls));
  else if (event.data?.type === "VERSION") event.ports[0]?.postMessage({ version: CACHE, silent });
});

// Pure helpers (declarations, so tests/unit/sw-rules.test.ts can load them from this file in a vm).
function isImmutable(p, scopePath) {
  return (
    p.startsWith(`${scopePath}_astro/`) ||
    p.startsWith(`${scopePath}icons/`) ||
    (p.startsWith(`${scopePath}audio/`) && p.endsWith(".mp3"))
  );
}
function isStatic(p, scopePath) {
  return isImmutable(p, scopePath) || p === `${scopePath}manifest.webmanifest`;
}
/** The admin page (Firebase sign-in, live data) is left to the network: never cached, no offline fallback. */
function isBypassed(p, scopePath) {
  return p === `${scopePath}admin` || p.startsWith(`${scopePath}admin/`);
}
/** Same-origin, in-scope URLs that the routing rules would cache (page HTML or a static asset). */
function isCacheable(href, origin, scopePath) {
  let u;
  try {
    u = new URL(href);
  } catch {
    return false;
  }
  return (
    u.origin === origin &&
    u.pathname.startsWith(scopePath) &&
    !isBypassed(u.pathname, scopePath) &&
    (u.pathname.endsWith("/") || isStatic(u.pathname, scopePath))
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH) || isBypassed(url.pathname, SCOPE_PATH)) return;
  if (req.mode === "navigate") event.respondWith(networkFirst(event));
  else if (isStatic(url.pathname, SCOPE_PATH)) event.respondWith(cacheFirst(event));
});

async function putSafe(key, res) {
  try {
    await (await caches.open(CACHE)).put(key, res);
  } catch {
    /* quota exceeded or similar: the page still works, it just will not be available offline */
  }
}

async function networkFirst(event) {
  const req = event.request;
  try {
    const res = await fetch(req);
    if (res.ok) event.waitUntil(putSafe(req, res.clone()));
    return res;
  } catch {
    return (await caches.match(req)) || (await caches.match(OFFLINE)) || Response.error();
  }
}

async function cacheFirst(event) {
  const req = event.request;
  const range = req.headers.get("range");
  // Cache keys are the plain URL, so media range requests are answered from the one full copy.
  const key = new Request(req.url);
  let res = await caches.match(key);
  if (!res) {
    res = await fetch(range ? key : req);
    if (res.ok) event.waitUntil(putSafe(key, res.clone()));
  }
  return range && res.status === 200 ? slice(res, range) : res;
}

async function slice(res, range) {
  const buf = await res.arrayBuffer();
  const m = /bytes=(\d*)-(\d*)/.exec(range);
  const start = m && m[1] ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), buf.byteLength - 1) : buf.byteLength - 1;
  return new Response(buf.slice(start, end + 1), {
    status: 206,
    headers: {
      "Content-Type": res.headers.get("Content-Type") || "audio/mpeg",
      "Content-Range": `bytes ${start}-${end}/${buf.byteLength}`,
      "Content-Length": String(end - start + 1),
    },
  });
}

/** The page that registered us was loaded before we controlled it: cache it and what it loaded. */
async function cacheUrls(urls) {
  if (!Array.isArray(urls)) return;
  const cache = await caches.open(CACHE);
  for (const href of urls) {
    if (typeof href !== "string" || !isCacheable(href, self.location.origin, SCOPE_PATH)) continue;
    const key = new Request(href);
    try {
      if (await cache.match(key)) continue;
      const res = await fetch(key);
      if (res.ok) await cache.put(key, res);
    } catch {
      /* offline or quota: skip */
    }
  }
}
