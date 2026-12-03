import { beforeEach, describe, expect, it } from "vitest";
import { parseHTML } from "linkedom";
import { initLanguagePicker } from "../../src/scripts/language-picker";
import { STORAGE_KEY } from "../../src/lib/progress";

const LANGS = ["en", "vi", "ja"];
// The real markup, rendered by LanguagePicker.astro + LanguageRadios.astro.
const MARKUP = `
<div class="lang-picker">
<button type="button" class="lang-btn" aria-haspopup="dialog">Language: English</button>
<dialog id="lang-dialog" aria-labelledby="lang-title">
  <p id="lang-title">Language</p>
  <form class="lang-form"><fieldset><legend class="sr-only">Language</legend>
    ${LANGS.map((l) => `<label lang="${l}"><input type="radio" name="lang" value="${l}" data-href="/base/${l}/page/"${l === "en" ? " checked" : ""}><span>${l}</span></label>`).join("")}
  </fieldset></form>
  <button type="button" class="lang-close">Close</button>
</dialog></div>`;

function setup(markup = MARKUP) {
  const { document, window } = parseHTML(`<!doctype html><html><body>${markup}</body></html>`);
  const dlg = document.getElementById("lang-dialog") as HTMLDialogElement | null;
  if (dlg) {
    dlg.showModal = () => dlg.setAttribute("open", "");
    dlg.close = () => {
      if (!dlg.hasAttribute("open")) return;
      dlg.removeAttribute("open");
      dlg.dispatchEvent(new (window as any).Event("close"));
    };
  }
  const store: Record<string, string> = {};
  (window as any).localStorage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => void (store[k] = v) };
  (globalThis as any).window = window;
  const nav: string[] = [];
  const form = document.querySelector("form.lang-form") as HTMLFormElement;
  form.requestSubmit = () => form.dispatchEvent(new (window as any).Event("submit", { bubbles: true, cancelable: true }));
  initLanguagePicker(document as unknown as Document, (u) => void nav.push(u));
  const ev = (n: string, init: object = {}) => Object.assign(new (window as any).Event(n, { bubbles: true, cancelable: true }), init);
  const radio = (v: string) => document.querySelector(`input[value="${v}"]`) as HTMLInputElement;
  return { document, dlg: dlg!, form, store, nav, ev, radio, btn: document.querySelector(".lang-btn") as HTMLElement };
}

describe("language picker", () => {
  beforeEach(() => {
    delete (globalThis as any).window;
  });

  it("opens with the current language checked and focused", () => {
    const { dlg, btn, ev, radio } = setup();
    radio("ja").checked = true; // moved earlier, then closed without confirming
    let focused: string | undefined;
    for (const l of LANGS) radio(l).focus = () => void (focused = l);
    btn.dispatchEvent(ev("click"));
    expect(dlg.hasAttribute("open")).toBe(true);
    expect(radio("en").checked).toBe(true);
    expect(focused).toBe("en");
  });

  // Browsers fire a synthetic click on the radio after an arrow key moves the selection; it must not navigate.
  const arrowTo = (t: ReturnType<typeof setup>, to: string) => {
    t.radio("en").dispatchEvent(t.ev("keydown", { key: "ArrowDown" }));
    t.radio("en").checked = false;
    t.radio(to).checked = true;
    t.radio(to).dispatchEvent(t.ev("change"));
    t.radio(to).dispatchEvent(t.ev("click"));
  };

  it("moving the selection with the keyboard does not navigate, even with the synthetic click", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    arrowTo(t, "vi");
    expect(t.nav).toEqual([]);
  });

  it("a keyboard-made change after an earlier pointer tap does not navigate", () => {
    const t = setup();
    t.form.dispatchEvent(t.ev("pointerdown"));
    arrowTo(t, "vi");
    expect(t.nav).toEqual([]);
  });

  it("pointerdown then click navigates", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    t.form.dispatchEvent(t.ev("pointerdown"));
    t.radio("ja").checked = true;
    t.radio("ja").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual(["/base/ja/page/"]);
  });

  it("choosing the current language closes the dialog instead of reloading", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    t.form.dispatchEvent(t.ev("pointerdown"));
    t.radio("en").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual([]);
    expect(t.dlg.hasAttribute("open")).toBe(false);
    t.btn.dispatchEvent(t.ev("click"));
    t.radio("en").dispatchEvent(t.ev("keydown", { key: "Enter" }));
    expect(t.nav).toEqual([]);
    expect(t.dlg.hasAttribute("open")).toBe(false);
  });

  it("a click with no preceding pointerdown or keydown (screen-reader activation) navigates", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    t.radio("vi").checked = true;
    t.radio("vi").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual(["/base/vi/page/"]);
  });

  it("an arrow keydown's synthetic click does not navigate, but a later plain click does", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    arrowTo(t, "vi");
    expect(t.nav).toEqual([]);
    t.radio("ja").checked = true;
    t.radio("ja").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual(["/base/ja/page/"]);
  });

  it("a stale arrow flag is cleared by keyup and by reopening the dialog", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    t.radio("en").dispatchEvent(t.ev("keydown", { key: "ArrowDown" }));
    t.radio("en").dispatchEvent(t.ev("keyup", { key: "ArrowDown" }));
    t.radio("vi").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual(["/base/vi/page/"]);
    const u = setup();
    u.btn.dispatchEvent(u.ev("click"));
    u.radio("en").dispatchEvent(u.ev("keydown", { key: "ArrowDown" }));
    u.dlg.close();
    u.btn.dispatchEvent(u.ev("click"));
    u.radio("ja").dispatchEvent(u.ev("click"));
    expect(u.nav).toEqual(["/base/ja/page/"]);
  });

  it("choosing the current language saves it before closing", () => {
    const t = setup();
    t.store[STORAGE_KEY] = JSON.stringify({ lang: "vi" });
    t.btn.dispatchEvent(t.ev("click"));
    t.radio("en").dispatchEvent(t.ev("click"));
    expect(t.nav).toEqual([]);
    expect(JSON.parse(t.store[STORAGE_KEY]).lang).toBe("en");
  });

  it("closes an open dialog when the page is restored from the back/forward cache", () => {
    const t = setup();
    t.btn.dispatchEvent(t.ev("click"));
    (globalThis as any).window.dispatchEvent(t.ev("pageshow", { persisted: false }));
    expect(t.dlg.hasAttribute("open")).toBe(true);
    (globalThis as any).window.dispatchEvent(t.ev("pageshow", { persisted: true }));
    expect(t.dlg.hasAttribute("open")).toBe(false);
  });

  it("Enter and Space confirm through a form submit and navigate to the chosen language", () => {
    for (const key of ["Enter", " "]) {
      const { nav, ev, radio, btn, store } = setup();
      btn.dispatchEvent(ev("click"));
      radio("en").dispatchEvent(ev("keydown", { key: "ArrowDown" }));
      radio("en").checked = false;
      radio("vi").checked = true;
      radio("vi").dispatchEvent(ev("change"));
      const k = ev("keydown", { key });
      radio("vi").dispatchEvent(k);
      expect(k.defaultPrevented).toBe(true);
      expect(nav).toEqual(["/base/vi/page/"]);
      expect(JSON.parse(store[STORAGE_KEY]).lang).toBe("vi");
    }
  });

  it("closes with the button, Esc and a backdrop click, returning focus to the trigger", () => {
    const { dlg, btn, ev, document } = setup();
    let focused = 0;
    btn.focus = () => void focused++;
    btn.dispatchEvent(ev("click"));
    (document.querySelector(".lang-close") as HTMLElement).dispatchEvent(ev("click"));
    expect(dlg.hasAttribute("open")).toBe(false);
    btn.dispatchEvent(ev("click"));
    const cancel = ev("cancel");
    dlg.dispatchEvent(cancel);
    if (!cancel.defaultPrevented) dlg.close();
    expect(dlg.hasAttribute("open")).toBe(false);
    dlg.getBoundingClientRect = () => ({ left: 10, right: 110, top: 10, bottom: 110 }) as DOMRect;
    btn.dispatchEvent(ev("click"));
    dlg.dispatchEvent(ev("click", { clientX: 500, clientY: 500 }));
    expect(dlg.hasAttribute("open")).toBe(false);
    expect(focused).toBe(3);
  });

  it("still navigates when storage throws", () => {
    const { nav, ev, radio, form, document } = setup();
    (globalThis as any).window.localStorage = {
      getItem: () => {
        throw new Error("denied");
      },
      setItem: () => {
        throw new Error("denied");
      },
    };
    form.dispatchEvent(ev("pointerdown"));
    radio("vi").checked = true;
    radio("vi").dispatchEvent(ev("click"));
    expect(nav).toEqual(["/base/vi/page/"]);
    expect(document).toBeTruthy();
  });

  it("works inline on the welcome page: no dialog, same radio behaviour", () => {
    const { form, nav, ev, radio } = setup(`<form class="lang-form"><fieldset>${LANGS.map((l) => `<label lang="${l}"><input type="radio" name="lang" value="${l}" data-href="/base/${l}/"></label>`).join("")}</fieldset></form>`);
    form.dispatchEvent(ev("pointerdown"));
    radio("vi").checked = true;
    radio("vi").dispatchEvent(ev("click"));
    expect(nav).toEqual(["/base/vi/"]);
  });
});
