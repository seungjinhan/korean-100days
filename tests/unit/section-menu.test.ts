import { afterEach, describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { initSectionMenu } from "../../src/scripts/section-menu";
import { SECTION_IDS } from "../../src/lib/progress";

// The markup rendered by ProgressBar.astro (trigger) and src/pages/[lang]/learn/day-[n].astro (dialog).
const MARKUP = `
<button type="button" class="lesson-bar__btn" id="section-menu-btn" aria-haspopup="dialog" disabled><span id="lesson-step">1 / 7 · Recap</span></button>
<dialog id="section-menu" aria-labelledby="section-menu-title">
  <p id="section-menu-title">This lesson</p>
  <ol>${SECTION_IDS.map((id, i) => `<li><a href="#${id}" data-section="${id}"${i === 0 ? ' aria-current="step"' : ""}>${id}</a></li>`).join("")}</ol>
  <button type="button" class="menu-close">Close</button>
</dialog>`;

function setup() {
  const { document, window } = parseHTML(`<!doctype html><html><body>${MARKUP}</body></html>`);
  (globalThis as any).window = window;
  const dlg = document.getElementById("section-menu") as HTMLDialogElement;
  dlg.showModal = () => dlg.setAttribute("open", "");
  dlg.close = () => {
    if (!dlg.hasAttribute("open")) return;
    dlg.removeAttribute("open");
    dlg.dispatchEvent(new (window as any).Event("close"));
  };
  dlg.getBoundingClientRect = () => ({ left: 0, right: 100, top: 500, bottom: 800 }) as DOMRect;
  let focused: Element | null = null;
  for (const el of document.querySelectorAll("button, a")) (el as HTMLElement).focus = () => void (focused = el);
  const picked: string[] = [];
  const setCurrent = initSectionMenu(document as unknown as Document, (id) => void picked.push(id))!;
  const ev = (n: string, init: object = {}) => Object.assign(new (window as any).Event(n, { bubbles: true, cancelable: true }), init);
  const btn = document.getElementById("section-menu-btn") as HTMLElement;
  const link = (id: string) => document.querySelector(`a[data-section="${id}"]`) as HTMLElement;
  const open = () => btn.dispatchEvent(ev("click"));
  return { document, dlg, btn, link, open, ev, setCurrent, picked, focused: () => focused };
}

describe("lesson section menu", () => {
  afterEach(() => {
    delete (globalThis as any).window;
  });

  it("lists the 7 sections in order as #hash links", () => {
    const { document } = setup();
    const links = Array.from(document.querySelectorAll("ol > li > a"));
    expect(links.map((a) => a.getAttribute("href"))).toEqual(SECTION_IDS.map((id) => `#${id}`));
  });

  it("moves aria-current=step to the current section only", () => {
    const { document, setCurrent } = setup();
    setCurrent("vocab");
    const current = Array.from(document.querySelectorAll("a[aria-current]"));
    expect(current.map((a) => a.getAttribute("data-section"))).toEqual(["vocab"]);
    expect(current[0].getAttribute("aria-current")).toBe("step");
  });

  it("opens from the trigger and focuses the current section", () => {
    const t = setup();
    t.setCurrent("grammar");
    t.open();
    expect(t.dlg.hasAttribute("open")).toBe(true);
    expect(t.focused()).toBe(t.link("grammar"));
  });

  it("a tap on a section closes the menu, leaves the jump to the link's hash and reports the choice", () => {
    const t = setup();
    t.open();
    const click = t.ev("click");
    t.link("culture").dispatchEvent(click);
    expect(t.dlg.hasAttribute("open")).toBe(false);
    expect(click.defaultPrevented).toBe(false);
    expect(t.picked).toEqual(["culture"]);
  });

  it("after a tap on a section, closing does not pull focus back to the trigger", () => {
    const t = setup();
    t.open();
    t.link("culture").dispatchEvent(t.ev("click"));
    expect(t.focused()).not.toBe(t.btn);
    t.open(); // the flag is per tap: a later plain close refocuses the trigger again
    t.dlg.close();
    expect(t.focused()).toBe(t.btn);
  });

  it("enables the trigger, which the server renders disabled so it is inert without JS", () => {
    const t = setup();
    expect(t.btn.hasAttribute("disabled")).toBe(false);
  });

  it("the Close button closes it and focus returns to the trigger", () => {
    const t = setup();
    t.open();
    (t.document.querySelector(".menu-close") as HTMLElement).dispatchEvent(t.ev("click"));
    expect(t.dlg.hasAttribute("open")).toBe(false);
    expect(t.focused()).toBe(t.btn);
  });

  it("a native close (as on Esc) returns focus to the trigger", () => {
    const t = setup();
    t.open();
    t.dlg.close(); // what the browser does on Esc
    expect(t.focused()).toBe(t.btn);
  });

  it("a backdrop click closes it; a click inside the box does not", () => {
    const t = setup();
    t.open();
    t.dlg.dispatchEvent(t.ev("click", { clientX: 50, clientY: 600 }));
    expect(t.dlg.hasAttribute("open")).toBe(true);
    t.dlg.dispatchEvent(t.ev("click", { clientX: 50, clientY: 100 }));
    expect(t.dlg.hasAttribute("open")).toBe(false);
  });
});
