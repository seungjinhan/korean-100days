import { afterEach, describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { init } from "../../src/scripts/lesson";
import { SECTION_IDS } from "../../src/lib/progress";

// A trimmed copy of the markup rendered by src/pages/[lang]/learn/day-[n].astro (+ ProgressBar, LessonComplete).
const labels = Object.fromEntries(SECTION_IDS.map((id) => [id, id.toUpperCase()]));
const MARKUP = `
<main id="main" tabindex="-1">
<div class="lesson" data-day="4" data-labels='${JSON.stringify(labels)}' data-step="{n} / {total} · {section}"
  data-next="Next: {section}" data-finish="Finish" data-unavailable="No audio">
  <h1 id="lesson-title">Day 4</h1>
  <div class="lesson-bar">
    <button type="button" id="section-menu-btn" aria-haspopup="dialog"><span id="lesson-step">1 / 7 · Recap</span></button>
    <div id="lesson-progress" role="progressbar" aria-valuemax="7" aria-valuenow="1"><span></span></div>
  </div>
  ${SECTION_IDS.map((id, i) => `<section class="lesson-section" id="${id}"${i ? " hidden" : ""}><h2 id="${id}-title" tabindex="-1">${id}</h2>
    ${id === "vocab" ? `<input type="text" id="field"><textarea id="area"></textarea><select id="sel"></select><input type="radio" id="radio"><div contenteditable="true" id="ce"></div><div role="radio" id="aria-radio" tabindex="0"></div><button id="plain">x</button>` : ""}
  </section>`).join("")}
  <section id="lesson-complete" hidden data-total="100" data-progress="{done} / {total} days"><h2 id="complete-title" tabindex="-1">Done</h2><p id="complete-progress"></p></section>
  <div class="action-bar"><p id="audio-status" role="status"></p>
    <button type="button" class="btn btn--quiet" id="lesson-prev" hidden>Previous</button>
    <button type="button" class="btn" id="lesson-next">Next: Dialogue</button>
  </div>
  <dialog id="section-menu"><ol>${SECTION_IDS.map((id) => `<li><a href="#${id}" data-section="${id}">${id}</a></li>`).join("")}</ol>
    <button type="button" class="menu-close">Close</button></dialog>
</div></main>`;

function setup(hash = "") {
  const { document, window } = parseHTML(`<!doctype html><html><body>${MARKUP}</body></html>`);
  const store: Record<string, string> = {};
  (window as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
  let current = hash;
  const location = {
    get hash() {
      return current;
    },
    set hash(v: string) {
      const h = v.startsWith("#") ? v : `#${v}`;
      if (h === current) return;
      current = h;
      window.dispatchEvent(new (window as any).Event("hashchange"));
    },
  };
  Object.assign(globalThis, {
    window,
    document,
    Event: (window as any).Event, // lesson.ts dispatches "k100:lesson-complete" with the global Event
    location,
    history: { replaceState: (_s: unknown, _t: string, url: string) => void (current = url) },
  });
  let focused: Element | null = null;
  const proto = (window as any).HTMLElement.prototype;
  proto.scrollIntoView = () => {};
  proto.focus = function (this: Element) {
    focused = this;
  };
  const dlg = document.getElementById("section-menu") as HTMLDialogElement;
  dlg.showModal = () => dlg.setAttribute("open", "");
  dlg.close = () => {
    if (!dlg.hasAttribute("open")) return;
    dlg.removeAttribute("open");
    dlg.dispatchEvent(new (window as any).Event("close"));
  };
  init(document.querySelector(".lesson") as HTMLElement);

  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const shown = () => SECTION_IDS.filter((id) => !$(id).hidden);
  const ev = (n: string, init: object = {}) => Object.assign(new (window as any).Event(n, { bubbles: true, cancelable: true }), init);
  const key = (k: string, target: EventTarget = document.body, mods: object = {}) => {
    const e = ev("keydown", { key: k, ...mods });
    target.dispatchEvent(e);
    return e;
  };
  const go = (id: string) => (location.hash = id);
  return { document, $, shown, key, go, ev, dlg, focused: () => focused, hash: () => current };
}

const GLOBALS = ["window", "document", "location", "history"];
const NodeEvent = globalThis.Event;

describe("lesson page navigation", () => {
  afterEach(() => {
    for (const g of GLOBALS) delete (globalThis as any)[g];
    globalThis.Event = NodeEvent;
  });

  describe("keyboard arrows", () => {
    it("ArrowRight and ArrowLeft move to the next and previous section", () => {
      const t = setup("#grammar");
      expect(t.shown()).toEqual(["grammar"]);
      const e = t.key("ArrowRight");
      expect(e.defaultPrevented).toBe(true);
      expect(t.shown()).toEqual(["vocab"]);
      expect(t.hash()).toBe("#vocab");
      t.key("ArrowLeft");
      t.key("ArrowLeft");
      expect(t.shown()).toEqual(["dialogue"]);
    });

    it("works while focus is on a plain button", () => {
      const t = setup("#vocab");
      t.key("ArrowRight", t.$("plain"));
      expect(t.shown()).toEqual(["culture"]);
    });

    it("is ignored in inputs, textareas, selects, radios and contenteditable", () => {
      const t = setup("#vocab");
      for (const id of ["field", "area", "sel", "radio", "ce", "aria-radio"]) {
        const e = t.key("ArrowRight", t.$(id));
        expect(e.defaultPrevented, id).toBe(false);
        t.key("ArrowLeft", t.$(id));
      }
      expect(t.shown()).toEqual(["vocab"]);
    });

    it("is ignored with modifier keys", () => {
      const t = setup("#vocab");
      for (const m of ["altKey", "ctrlKey", "metaKey", "shiftKey"]) t.key("ArrowRight", undefined, { [m]: true });
      expect(t.shown()).toEqual(["vocab"]);
    });

    it("is ignored while a dialog is open", () => {
      const t = setup("#vocab");
      t.$("section-menu-btn").dispatchEvent(t.ev("click"));
      expect(t.dlg.hasAttribute("open")).toBe(true);
      t.key("ArrowRight");
      expect(t.shown()).toEqual(["vocab"]);
    });

    it("ArrowLeft on the first section does nothing", () => {
      const t = setup("#prev-review");
      expect(t.key("ArrowLeft").defaultPrevented).toBe(false);
      expect(t.shown()).toEqual(["prev-review"]);
    });

    it("ArrowRight on the last section does not finish the lesson", () => {
      const t = setup("#review");
      expect(t.key("ArrowRight").defaultPrevented).toBe(false);
      expect(t.shown()).toEqual(["review"]);
      expect(t.$("lesson-complete").hidden).toBe(true);
    });

    it("is ignored on the completion screen", () => {
      const t = setup("#review");
      t.$("lesson-next").dispatchEvent(t.ev("click")); // Finish
      expect(t.$("lesson-complete").hidden).toBe(false);
      t.key("ArrowLeft");
      expect(t.$("lesson-complete").hidden).toBe(false);
      expect(t.shown()).toEqual([]);
    });
  });

  describe("Previous button", () => {
    it("is hidden on the first section", () => {
      const t = setup();
      expect(t.shown()).toEqual(["prev-review"]);
      expect(t.$("lesson-prev").hidden).toBe(true);
    });

    it("shows from the second section on and goes back one section", () => {
      const t = setup("#culture");
      expect(t.$("lesson-prev").hidden).toBe(false);
      t.$("lesson-prev").dispatchEvent(t.ev("click"));
      expect(t.shown()).toEqual(["vocab"]);
      expect(t.hash()).toBe("#vocab");
      t.go("dialogue");
      t.$("lesson-prev").dispatchEvent(t.ev("click"));
      expect(t.shown()).toEqual(["prev-review"]);
      expect(t.$("lesson-prev").hidden).toBe(true);
    });

    it("is hidden on the completion screen", () => {
      const t = setup("#review");
      t.$("lesson-next").dispatchEvent(t.ev("click"));
      expect(t.$("lesson-prev").hidden).toBe(true);
    });
  });

  describe("section menu", () => {
    const currentInMenu = (t: ReturnType<typeof setup>) =>
      Array.from(t.document.querySelectorAll("#section-menu a[aria-current]")).map((a) => a.getAttribute("data-section"));

    it("lists the 7 sections and marks the shown one aria-current=step as the learner moves", () => {
      const t = setup("#dialogue");
      expect(t.document.querySelectorAll("#section-menu ol > li > a")).toHaveLength(7);
      expect(currentInMenu(t)).toEqual(["dialogue"]);
      t.key("ArrowRight");
      expect(currentInMenu(t)).toEqual(["grammar"]);
      expect(t.document.querySelector('#section-menu a[aria-current]')?.getAttribute("aria-current")).toBe("step");
    });

    it("a tap on a name closes the menu and jumps there through the hash, focusing the section heading", () => {
      const t = setup("#dialogue");
      t.$("section-menu-btn").dispatchEvent(t.ev("click"));
      expect(t.focused()).toBe(t.document.querySelector('#section-menu a[data-section="dialogue"]'));
      t.document.querySelector('#section-menu a[data-section="extra"]')!.dispatchEvent(t.ev("click"));
      expect(t.dlg.hasAttribute("open")).toBe(false);
      expect(t.focused()).not.toBe(t.$("section-menu-btn")); // a tap does not pull focus back to the trigger
      t.go("extra"); // the link's default action (no navigation in this DOM)
      expect(t.shown()).toEqual(["extra"]);
      expect(t.focused()).toBe(t.$("extra-title"));
      expect(t.$("lesson-step").textContent).toBe("6 / 7 · EXTRA");
    });

    it("on the completion screen, choosing the current section (no hashchange) shows it again", () => {
      const t = setup("#review");
      t.$("lesson-next").dispatchEvent(t.ev("click")); // Finish
      expect(t.$("lesson-complete").hidden).toBe(false);
      t.$("section-menu-btn").dispatchEvent(t.ev("click"));
      t.document.querySelector('#section-menu a[data-section="review"]')!.dispatchEvent(t.ev("click"));
      expect(t.hash()).toBe("#review");
      expect(t.$("lesson-complete").hidden).toBe(true);
      expect(t.shown()).toEqual(["review"]);
      expect(t.focused()).toBe(t.$("review-title"));
    });

    it("closing without a jump returns focus to the trigger", () => {
      const t = setup("#dialogue");
      t.$("section-menu-btn").dispatchEvent(t.ev("click"));
      (t.document.querySelector(".menu-close") as HTMLElement).dispatchEvent(t.ev("click"));
      expect(t.focused()).toBe(t.$("section-menu-btn"));
      expect(t.shown()).toEqual(["dialogue"]);
    });
  });
});
