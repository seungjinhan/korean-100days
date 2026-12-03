// Astro integration: after the build, fill the cache-name placeholders in dist/sw.js.
//  contentHash: published lesson days + test units, so minor content edits never trigger the update snackbar.
//  buildHash:   everything else in the output, so every deploy gets a fresh cache.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { listLessonDays, listTestUnits } from "../src/lib/content.ts";

const sha = (...parts) => {
  const h = createHash("sha1");
  for (const p of parts) h.update(p);
  return h.digest("hex").slice(0, 10);
};

function walk(dir, out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else out.push(p);
  }
  return out.sort();
}

export default function pwa() {
  return {
    name: "k100-pwa",
    hooks: {
      "astro:build:done": ({ dir }) => {
        const root = fileURLToPath(dir);
        const swPath = join(root, "sw.js");
        const contentHash = sha(JSON.stringify({ days: listLessonDays(), units: listTestUnits() }));
        const files = walk(root).filter((f) => f !== swPath);
        const h = createHash("sha1");
        for (const f of files) h.update(f.slice(root.length)).update(readFileSync(f));
        const buildHash = h.digest("hex").slice(0, 10);
        const sw = readFileSync(swPath, "utf8")
          .replaceAll("__CONTENT_HASH__", contentHash)
          .replaceAll("__BUILD_HASH__", buildHash);
        writeFileSync(swPath, sw);
      },
    },
  };
}
