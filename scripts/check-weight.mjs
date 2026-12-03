// Lesson page weight budget: HTML + same-origin CSS/JS (incl. static JS imports), gzipped, <= 100 KB.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { BASE as SITE_BASE } from "./base.mjs";

export const BUDGET = 100 * 1024;
const BASE = `${SITE_BASE}/`;

const gz = (file) => gzipSync(readFileSync(file)).length;

/** Map a same-origin URL (as written in HTML) to a file under distRoot, or null when external/missing. */
function localFile(url, distRoot) {
  if (/^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url) || /^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
  const path = url.split(/[?#]/)[0];
  if (!path.startsWith(BASE)) return null;
  const file = join(distRoot, path.slice(BASE.length));
  return existsSync(file) ? file : null;
}

export function pageWeight(htmlPath, distRoot) {
  const html = readFileSync(htmlPath, "utf8");
  const seen = new Set();
  let total = gz(htmlPath);

  const add = (file) => {
    if (seen.has(file)) return;
    seen.add(file);
    total += gz(file);
    if (file.endsWith(".js")) {
      const src = readFileSync(file, "utf8");
      for (const m of src.matchAll(/(?:from|import)\s*["'](\.{1,2}\/[^"']+\.js)["']/g)) {
        const dep = resolve(dirname(file), m[1]);
        if (existsSync(dep)) add(dep);
      }
    }
  };

  const urls = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    if (/rel=["']?(?:stylesheet|modulepreload)/i.test(m[0])) urls.push(/href=["']([^"']+)["']/i.exec(m[0])?.[1]);
  }
  for (const m of html.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) urls.push(m[1]);
  for (const u of urls) {
    const f = u && localFile(u, distRoot);
    if (f) add(f);
  }
  return total;
}

function lessonPages(distRoot) {
  if (!existsSync(distRoot)) return [];
  const out = [];
  for (const lang of readdirSync(distRoot, { withFileTypes: true })) {
    const learn = join(distRoot, lang.name, "learn");
    if (!lang.isDirectory() || !existsSync(learn)) continue;
    for (const d of readdirSync(learn)) {
      const f = join(learn, d, "index.html");
      if (/^day-/.test(d) && existsSync(f)) out.push(f);
    }
  }
  return out;
}

function main() {
  const distRoot = resolve(dirname(fileURLToPath(import.meta.url)), "../dist");
  const pages = lessonPages(distRoot);
  if (pages.length === 0) {
    console.log("check:weight: no lesson pages");
    return;
  }
  let worst = { file: "", bytes: 0 };
  for (const p of pages) {
    const bytes = pageWeight(p, distRoot);
    if (bytes > worst.bytes) worst = { file: p, bytes };
  }
  const rel = worst.file.slice(distRoot.length + 1);
  const kb = (worst.bytes / 1024).toFixed(1);
  console.log(`check:weight: ${pages.length} lesson pages, worst ${rel} = ${kb} KB gzip (budget ${BUDGET / 1024} KB)`);
  if (worst.bytes > BUDGET) {
    console.error("check:weight: over budget");
    process.exitCode = 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
