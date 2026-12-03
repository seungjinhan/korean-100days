import { beforeEach, describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { initThemePicker } from "../../src/scripts/theme-picker";
import { THEME_KEY } from "../../src/config/themes";

// The real markup, rendered by ThemePicker.astro (src/components/ThemePicker.astro).
const MARKUP = `
<button type="button" class="theme-btn" aria-haspopup="dialog"><svg aria-hidden="true"></svg><span class="sr-only">Theme</span></button>
<dialog id="theme-dialog" aria-labelledby="theme-title">
  <p id="theme-title" class="title">Theme</p>
  <p>Dark versions follow your phone's dark mode.</p>
  <fieldset><legend class="sr-only">Theme</legend>
    ${["paper", "sky", "hanji"].map((v) => `<label class="theme-opt"><input type="radio" name="theme" value="${v}"><span></span>${v}</label>`).join("")}
  </fieldset>
  <button type="button" class="theme-close">Close</button>
</dialog>`;

function setup(storage?: Storage | "throwing") {
  const { document, window } = parseHTML(`<!doctype html><html data-theme="hanji"><head></head><body>${MARKUP}</body></html>`);
  const dlg = document.getElementById("theme-dialog") as HTMLDialogElement;
  // linkedom has no <dialog> behaviour: stub the native methods.
  dlg.showModal = () => dlg.setAttribute("open", "");
  dlg.close = () => {
    if (!dlg.hasAttribute("open")) return;
    dlg.removeAttribute("open");
    dlg.dispatchEvent(new (window as any).Event("close"));
  };
  const store: Record<string, string> = {};
  const mem = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) } as Storage;
  const bad = {
    getItem: () => {
      throw new Error("denied");
    },
    setItem: () => {
      throw new Error("denied");
    },
  } as unknown as Storage;
  (window as any).localStorage = storage === "throwing" ? bad : (storage ?? mem);
  (globalThis as any).window = window;
  initThemePicker(document as unknown as Document);
  const btn = document.querySelector(".theme-btn") as HTMLElement;
  const ev = (n: string) => new (window as any).Event(n, { bubbles: true });
  return { document, window, dlg, btn, store, ev };
}
const radio = (d: Document, v: string) => d.querySelector(`input[value="${v}"]`) as HTMLInputElement;

describe("theme picker", () => {
  beforeEach(() => {
    delete (globalThis as any).window;
  });

  it("opens the dialog from the trigger and checks the saved theme", () => {
    const { document, dlg, btn, store, ev } = setup();
    store[THEME_KEY] = "sky";
    document.documentElement.dataset.theme = "sky"; // the head script applies the saved theme
    btn.dispatchEvent(ev("click"));
    expect(dlg.hasAttribute("open")).toBe(true);
    expect(radio(document as any, "sky").checked).toBe(true);
    expect(radio(document as any, "hanji").checked).toBe(false);
  });

  it("checks hanji when nothing is saved", () => {
    const { document, btn, ev } = setup();
    btn.dispatchEvent(ev("click"));
    expect(radio(document as any, "hanji").checked).toBe(true);
  });

  it("applies and saves a choice at once, without closing", () => {
    const { document, dlg, btn, store, ev } = setup();
    btn.dispatchEvent(ev("click"));
    const sky = radio(document as any, "sky");
    sky.checked = true;
    sky.dispatchEvent(ev("change"));
    expect(document.documentElement.dataset.theme).toBe("sky");
    expect(store[THEME_KEY]).toBe("sky");
    expect(dlg.hasAttribute("open")).toBe(true);
  });

  it("closes with the close button and returns focus to the trigger", () => {
    const { document, dlg, btn, ev } = setup();
    let focused = 0;
    btn.focus = () => void focused++;
    btn.dispatchEvent(ev("click"));
    (document.querySelector(".theme-close") as HTMLElement).dispatchEvent(ev("click"));
    expect(dlg.hasAttribute("open")).toBe(false);
    expect(focused).toBe(1);
  });

  it("focuses the checked radio when the dialog opens", () => {
    const { document, btn, store, ev } = setup();
    store[THEME_KEY] = "sky";
    document.documentElement.dataset.theme = "sky"; // the head script applies the saved theme
    // linkedom does not track document.activeElement, so record which radio gets focus() last.
    let focused: string | undefined;
    for (const r of document.querySelectorAll<HTMLInputElement>("input[name=theme]")) r.focus = () => void (focused = r.value);
    btn.dispatchEvent(ev("click"));
    expect(focused).toBe("sky");
  });

  it("returns focus on Esc: cancel event, then the native default close", () => {
    const { dlg, btn, ev } = setup();
    let focused = 0;
    btn.focus = () => void focused++;
    btn.dispatchEvent(ev("click"));
    const cancel = ev("cancel");
    dlg.dispatchEvent(cancel);
    if (!cancel.defaultPrevented) dlg.close(); // what the browser does after an unprevented cancel
    expect(dlg.hasAttribute("open")).toBe(false);
    expect(focused).toBe(1);
  });

  it("closes on a click outside the dialog box, not inside it", () => {
    const { dlg, btn, ev } = setup();
    dlg.getBoundingClientRect = () => ({ left: 10, right: 110, top: 10, bottom: 110 }) as DOMRect;
    btn.dispatchEvent(ev("click"));
    const inside = ev("click");
    Object.assign(inside, { clientX: 50, clientY: 50 });
    dlg.dispatchEvent(inside);
    expect(dlg.hasAttribute("open")).toBe(true);
    const outside = ev("click");
    Object.assign(outside, { clientX: 500, clientY: 500 });
    dlg.dispatchEvent(outside);
    expect(dlg.hasAttribute("open")).toBe(false);
  });

  it("still switches the page theme when storage throws", () => {
    const { document, btn, ev } = setup("throwing");
    btn.dispatchEvent(ev("click"));
    const paper = radio(document as any, "paper");
    paper.checked = true;
    expect(() => paper.dispatchEvent(ev("change"))).not.toThrow();
    expect(document.documentElement.dataset.theme).toBe("paper");
  });

  it("reopens on the applied theme when storage throws", () => {
    const { document, dlg, btn, ev } = setup("throwing");
    let focused: string | undefined;
    for (const r of document.querySelectorAll<HTMLInputElement>("input[name=theme]")) r.focus = () => void (focused = r.value);
    btn.dispatchEvent(ev("click"));
    const sky = radio(document as any, "sky");
    sky.checked = true;
    sky.dispatchEvent(ev("change"));
    dlg.close();
    focused = undefined;
    btn.dispatchEvent(ev("click"));
    expect(radio(document as any, "sky").checked).toBe(true);
    expect(radio(document as any, "hanji").checked).toBe(false);
    expect(focused).toBe("sky");
  });
});
