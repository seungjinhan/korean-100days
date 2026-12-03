// Service worker. The two placeholders are replaced after the build (scripts/pwa-integration.mjs).
const CONTENT = "__CONTENT_HASH__";
const BUILD = "__BUILD_HASH__";
const PREFIX = "k100-";
const CACHE = `${PREFIX}${CONTENT}-${BUILD}`;
const SCOPE = self.registration.scope; // always ends with "/"
const SCOPE_PATH = new URL(SCOPE).pathname;
const OFFLINE = `${SCOPE}offline/`;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.add(new Request(OFFLINE, { cache: "reload" }));
      const old = (await caches.keys()).filter((k) => k !== CACHE && k.startsWith(`${PREFIX}${CONTENT}-`));
      if (old.length) {
        // Same lessons as before: carry over what the learner has opened, then update silently.
        const prev = await caches.open(old[old.length - 1]);
        for (const req of await prev.keys()) {
          if (!(await cache.match(req))) await cache.put(req, await prev.match(req));
        }
        await self.skipWaiting();
      }
      // Otherwise new lessons were added: wait, and the page offers a refresh.
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      for (const k of await caches.keys()) if (k.startsWith(PREFIX) && k !== CACHE) await caches.delete(k);
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  else if (event.data?.type === "VERSION") event.ports[0]?.postMessage(CACHE);
});

const isStatic = (p) =>
  p.startsWith(`${SCOPE_PATH}_astro/`) ||
  p.startsWith(`${SCOPE_PATH}icons/`) ||
  p === `${SCOPE_PATH}manifest.webmanifest` ||
  (p.startsWith(`${SCOPE_PATH}audio/`) && p.endsWith(".mp3"));

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE_PATH)) return;
  if (req.mode === "navigate") event.respondWith(networkFirst(req));
  else if (isStatic(url.pathname)) event.respondWith(cacheFirst(req));
});

async function networkFirst(req) {
  try {
    const res = await fetch(req);
    if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
    return res;
  } catch {
    return (await caches.match(req)) || (await caches.match(OFFLINE)) || Response.error();
  }
}

async function cacheFirst(req) {
  const range = req.headers.get("range");
  // Cache keys are the plain URL, so media range requests are answered from the one full copy.
  const key = new Request(req.url);
  let res = await caches.match(key);
  if (!res) {
    res = await fetch(range ? key : req);
    if (res.ok) (await caches.open(CACHE)).put(key, res.clone());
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
