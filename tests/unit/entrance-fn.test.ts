import { describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { enter } from "../../src/scripts/entrance";

function items(n: number) {
  const { document, window } = parseHTML("<body></body>");
  (globalThis as any).window = Object.assign(window, { matchMedia: () => ({ matches: true }) }); // reduced motion on
  return Array.from({ length: n }, () => document.body.appendChild(document.createElement("div")) as HTMLElement);
}

describe("enter()", () => {
  it("still marks items under reduced motion (CSS turns the rise into a fade)", () => {
    const els = items(3);
    enter(els);
    expect(els.every((e) => e.classList.contains("enter-item"))).toBe(true);
    expect(els.map((e) => e.style.getPropertyValue("--i"))).toEqual(["0", "1", "2"]);
  });
  it("fade mode adds the opacity-only class with no stagger index", () => {
    const els = items(3);
    enter(els, "fade");
    expect(els.every((e) => e.classList.contains("enter-item") && e.classList.contains("enter-item--fade"))).toBe(true);
    expect(els.some((e) => e.style.getPropertyValue("--i"))).toBe(false);
  });
});
