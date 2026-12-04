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

  it("server-renders units with a published lesson expanded and the rest collapsed, muted, with Coming soon", () => {
    const have = new Set(listLessonDays());
    const units = doc().querySelectorAll("section.unit");
    expect(units).toHaveLength(10);
    units.forEach((u, i) => {
      const btn = u.querySelector("h2 button")!;
      const panel = u.querySelector("[role=region]")!;
      const count = btn.querySelector(".unit__count")!.text.trim();
      // A unit is open exactly when one of its days has content.
      const published = u.querySelectorAll("li[data-day]").some((r) => have.has(Number(r.getAttribute("data-day"))));
      if (published) {
        expect(btn.getAttribute("aria-expanded"), `unit ${i + 1}`).toBe("true");
        expect(panel.hasAttribute("hidden")).toBe(false);
        expect(count).toBe("0 / 10");
        expect(u.classList.contains("unit--soon")).toBe(false);
      } else {
        expect(btn.getAttribute("aria-expanded"), `unit ${i + 1}`).toBe("false");
        expect(panel.hasAttribute("hidden")).toBe(true);
        expect(count).toBe("Coming soon");
        expect(u.classList.contains("unit--soon")).toBe(true);
      }
    });
  });

  it("has a named resume section that server-renders Start Day 1 with the published days", () => {
    const card = doc().querySelector("section.resume")!;
    expect(card.getAttribute("aria-labelledby")).toBe("resume-link");
    const link = card.querySelector("#resume-link")!;
    expect(link.text.trim()).toBe("Start Day 1");
    expect(link.getAttribute("href")).toBe(`${BASE}en/learn/day-1/`);
    expect(card.querySelector("#resume-progress")?.text.trim()).toBe("0 / 100 days");
    expect(JSON.parse(card.getAttribute("data-published")!)).toEqual(listLessonDays());
    expect(card.querySelector("button")).toBeNull(); // no close button
  });

  it("each lesson row has a hidden Up next label for the client to show", () => {
    for (const r of rows()) {
      const label = r.querySelector(".day__next");
      if (r.querySelector("a")) {
        expect(label?.text.trim()).toBe("Up next");
        expect(label?.hasAttribute("hidden")).toBe(true);
      } else {
        expect(label).toBeNull();
      }
    }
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
