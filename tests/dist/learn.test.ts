import { describe, expect, it } from "vitest";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { parse } from "node-html-parser";
import { listLessonDays } from "../../src/lib/content";

const DIST = resolve(__dirname, "../../dist");
const BASE = "/korean-100days/";
const file = resolve(DIST, "en/learn/index.html");
const missing = !existsSync(file);
if (missing) console.warn("tests/dist skipped: dist/ not found. Run `npm run build` first.");

describe.skipIf(missing)("/en/learn/ (needs `npm run build`)", () => {
  const doc = () => parse(readFileSync(file, "utf8"));
  const rows = () => doc().querySelectorAll("li[data-day]");

  it("has 10 unit headings, each with a button[aria-expanded] controlling a region", () => {
    const heads = doc().querySelectorAll("h2");
    expect(heads).toHaveLength(10);
    for (const h of heads) {
      const btn = h.querySelector("button[aria-expanded]");
      expect(btn).not.toBeNull();
      const panel = doc().querySelector(`#${btn!.getAttribute("aria-controls")}`);
      expect(panel?.getAttribute("role")).toBe("region");
      expect(panel?.getAttribute("aria-labelledby")).toBe(btn!.getAttribute("id"));
    }
  });

  it("expands only unit 1 in the server render", () => {
    const states = doc().querySelectorAll("h2 button").map((b) => b.getAttribute("aria-expanded"));
    expect(states).toEqual(["true", ...Array(9).fill("false")]);
  });

  it("has 100 day rows with a Korean sentence", () => {
    expect(rows()).toHaveLength(100);
    for (const r of rows()) expect(r.querySelector(".ko[lang=ko]")).not.toBeNull();
  });

  it("days without content are not links", () => {
    const have = new Set(listLessonDays());
    for (const r of rows()) {
      const day = Number(r.getAttribute("data-day"));
      if (have.has(day)) {
        const links = r.querySelectorAll("a");
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute("href")).toBe(`${BASE}en/learn/day-${day}/`);
        expect(r.text).not.toContain("Coming soon");
      } else {
        expect(r.querySelectorAll("a")).toHaveLength(0);
        expect(r.text).toContain("Coming soon");
      }
    }
  });
});
