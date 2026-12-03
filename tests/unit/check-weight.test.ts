import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { BASE } from "../../scripts/base.mjs";
import { pageWeight } from "../../scripts/check-weight.mjs";

const gz = (s: string): number => gzipSync(s).length;
let dist: string;

const html = `<!doctype html><html><head>
<link rel="stylesheet" href="${BASE}/_astro/a.css">
<link rel="stylesheet" href="https://fonts.example.com/x.css">
<script type="module" src="${BASE}/_astro/a.js"></script>
</head><body>${"hello ".repeat(200)}</body></html>`;
const css = "body{color:red}".repeat(100);
const js = 'import"./chunk.js";console.log("hi");'.repeat(20);
const chunk = "export const x = 1;".repeat(50);

beforeAll(() => {
  dist = mkdtempSync(join(tmpdir(), "k100-weight-"));
  mkdirSync(join(dist, "en/learn/day-001"), { recursive: true });
  mkdirSync(join(dist, "_astro"));
  writeFileSync(join(dist, "en/learn/day-001/index.html"), html);
  writeFileSync(join(dist, "_astro/a.css"), css);
  writeFileSync(join(dist, "_astro/a.js"), js);
  writeFileSync(join(dist, "_astro/chunk.js"), chunk);
});
afterAll(() => rmSync(dist, { recursive: true, force: true }));

describe("pageWeight", () => {
  it("sums gzip sizes of the HTML and same-origin CSS/JS (and static JS imports), skipping external URLs", () => {
    const w = pageWeight(join(dist, "en/learn/day-001/index.html"), dist);
    expect(w).toBe(gz(html) + gz(css) + gz(js) + gz(chunk));
  });
});
