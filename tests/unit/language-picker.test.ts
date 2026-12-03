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

  it("moving the selection with the keyboard does not navigate", () => {
    const { nav, ev, radio, btn } = setup();
    btn.dispatchEvent(ev("click"));
    radio("en").dispatchEvent(ev("keydown", { key: "ArrowDown" }));
    radio("en").checked = false;
      radio("vi").checked = true;
    radio("vi").dispatchEvent(ev("change"));
    expect(nav).toEqual([]);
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

  it("a pointer tap on an option navigates at once, even on the current language", () => {
    const { nav, ev, radio, document } = setup();
    document.querySelector("form")!.dispatchEvent(ev("pointerdown"));
    radio("ja").checked = true;
    radio("ja").dispatchEvent(ev("click"));
    expect(nav).toEqual(["/base/ja/page/"]);
  });

  it("a keyboard-made change after a pointer tap does not navigate", () => {
    const { nav, ev, radio, form } = setup();
    form.dispatchEvent(ev("pointerdown"));
    radio("en").dispatchEvent(ev("keydown", { key: "ArrowDown" }));
    radio("vi").checked = true;
    radio("vi").dispatchEvent(ev("change"));
    expect(nav).toEqual([]);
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
