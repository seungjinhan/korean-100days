import { afterEach, describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { initLearnList } from "../../src/scripts/learn-list";
import { STORAGE_KEY } from "../../src/lib/progress";

const LEARN = "/korean-100days/en/learn/";
const row = (day: number, soon = false) => {
  const body = `<span class="day__label muted">Day ${day}</span><span class="day__ko ko" lang="ko">ko${day}</span>`
    + `<span class="day__title">${soon ? `Title ${day} · Coming soon` : `Title ${day}`}</span>`
    + `<span class="day__check" aria-hidden="true" hidden>✓</span><span class="day__done sr-only" hidden>(completed)</span>`;
  return soon
    ? `<li data-day="${day}"><div class="day day--soon">${body}</div></li>`
    : `<li data-day="${day}"><a class="day" href="${LEARN}day-${day}/">${body}<span class="day__next" hidden>Up next</span></a></li>`;
};
const unit = (n: number, days: number[], soon: boolean) => `
<section class="unit${soon ? " unit--soon" : ""}" data-unit="${n}">
  <h2 class="unit__heading"><button type="button" class="unit__button" id="unit-${n}-btn" aria-expanded="${!soon}" aria-controls="unit-${n}-panel">
    <span class="unit__name">Unit ${n}</span>
    ${soon ? `<span class="unit__count">Coming soon</span>` : `<span class="unit__count"><span class="unit__done">0</span> / ${days.length}</span>`}
  </button></h2>
  <div role="region" id="unit-${n}-panel" aria-labelledby="unit-${n}-btn"${soon ? " hidden" : ""}>
    <ul class="days">${days.map((d) => row(d, soon)).join("")}</ul>
  </div>
</section>`;
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// The markup rendered by src/pages/[lang]/learn/index.astro + UnitAccordion.astro (Units 1-2 published, Unit 3 not).
const MARKUP = `
<section class="resume" aria-labelledby="resume-link" data-learn="${LEARN}" data-total="100"
  data-resume="Continue Day {day}" data-progress="{done} / {total} days" data-day-label="Day {day}" data-published="${JSON.stringify(range(1, 20))}">
  <p class="resume__day"><span id="resume-day">Day 1</span> <span class="ko" lang="ko" id="resume-ko">ko1</span></p>
  <p id="resume-title">Title 1</p>
  <p id="resume-progress">0 / 100 days</p>
  <a class="btn" id="resume-link" href="${LEARN}day-1/">Start Day 1</a>
</section>
<div class="toc">${unit(1, range(1, 10), false)}${unit(2, range(11, 20), false)}${unit(3, range(21, 30), true)}</div>`;

function setup(progress?: object) {
  const { document, window } = parseHTML(`<!doctype html><html><body>${MARKUP}</body></html>`);
  const store: Record<string, string> = progress ? { [STORAGE_KEY]: JSON.stringify({ v: 1, ...progress }) } : {};
  (window as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
  (globalThis as any).window = window;
  initLearnList(document as unknown as Document);
  const $ = (s: string) => document.querySelector(s) as HTMLElement;
  const marked = () => Array.from(document.querySelectorAll("a.day[aria-current]")).map((a) => (a as HTMLElement).closest("li")!.dataset.day);
  return { document, window, $, marked };
}

describe("learn list client", () => {
  afterEach(() => {
    delete (globalThis as any).window;
  });

  it("without progress keeps the server-rendered Start Day 1 card and marks Day 1 up next", () => {
    const { $, marked } = setup();
    expect($("#resume-link").textContent).toBe("Start Day 1");
    expect($("#resume-link").getAttribute("href")).toBe(`${LEARN}day-1/`);
    expect($("#resume-progress").textContent).toBe("0 / 100 days");
    expect(marked()).toEqual(["1"]);
    expect(($('li[data-day="1"] .day__next') as HTMLElement).hidden).toBe(false);
  });

  it("upgrades the card to Continue Day N with that day's title and the completed count", () => {
    const { $, marked } = setup({ last: { day: 12, section: "vocab" }, completed: range(1, 11) });
    expect($("#resume-link").textContent).toBe("Continue Day 12");
    expect($("#resume-link").getAttribute("href")).toBe(`${LEARN}day-12/`);
    expect($("#resume-day").textContent).toBe("Day 12");
    expect($("#resume-ko").textContent).toBe("ko12");
    expect($("#resume-title").textContent).toBe("Title 12");
    expect($("#resume-progress").textContent).toBe("11 / 100 days");
    expect(marked()).toEqual(["12"]);
    expect(($('li[data-day="12"] .day__next') as HTMLElement).hidden).toBe(false);
    expect(($('li[data-day="1"] .day__next') as HTMLElement).hidden).toBe(true);
  });

  it("resumes at the next published day once the last one is finished", () => {
    const { $, marked } = setup({ last: { day: 10, section: "review" }, completed: range(1, 10) });
    expect($("#resume-link").getAttribute("href")).toBe(`${LEARN}day-11/`);
    expect(marked()).toEqual(["11"]);
  });

  it("does not mark a completed resume day as up next (last published day done), but the card still continues it", () => {
    const { $, marked } = setup({ last: { day: 20, section: "review" }, completed: range(1, 20) });
    expect($("#resume-link").textContent).toBe("Continue Day 20");
    expect(marked()).toEqual([]);
    expect(Array.from($(".toc").querySelectorAll(".day__next:not([hidden])"))).toHaveLength(0);
  });

  it("never collapses Unit 1 when the learner is in another unit", () => {
    const { $ } = setup({ last: { day: 15, section: "dialogue" }, completed: range(1, 14) });
    expect($("#unit-1-btn").getAttribute("aria-expanded")).toBe("true");
    expect($("#unit-1-panel").hidden).toBe(false);
    expect($("#unit-2-panel").hidden).toBe(false);
  });

  it("shows completed checks and per-unit counts; coming-soon units keep their label", () => {
    const { $ } = setup({ last: { day: 12, section: "vocab" }, completed: range(1, 11) });
    expect(($('li[data-day="11"] .day__check') as HTMLElement).hidden).toBe(false);
    expect(($('li[data-day="12"] .day__check') as HTMLElement).hidden).toBe(true);
    expect($('[data-unit="1"] .unit__done').textContent).toBe("10");
    expect($('[data-unit="2"] .unit__done').textContent).toBe("1");
    expect($('[data-unit="3"] .unit__count').textContent).toBe("Coming soon");
  });

  it("a unit header toggles its panel, including a coming-soon unit", () => {
    const { $, window } = setup();
    const click = (s: string) => $(s).dispatchEvent(new (window as any).Event("click", { bubbles: true }));
    click("#unit-3-btn");
    expect($("#unit-3-btn").getAttribute("aria-expanded")).toBe("true");
    expect($("#unit-3-panel").hidden).toBe(false);
    click("#unit-1-btn");
    expect($("#unit-1-btn").getAttribute("aria-expanded")).toBe("false");
    expect($("#unit-1-panel").hidden).toBe(true);
  });
});
