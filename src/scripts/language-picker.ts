// Language picker (Atlas: language-picker + radio-group). One radio group of the 8 native names, in the header
// dialog and inline on the welcome page. Arrow keys only move the selection. Any other click on a radio (mouse, touch,
// or a screen-reader activation, which sends a click with no pointer or key event) navigates at once; browsers also fire
// a click after an arrow key changes the selection, so a keydown flag skips exactly that one. Enter or Space confirms
// through a form submit.
import { isLang } from "../i18n/langs";
import { loadProgress, saveProgress, setLang } from "../lib/progress";

export function initLanguagePicker(root: Document, navigate: (url: string) => void = (u) => location.assign(u)): void {
  const form = root.querySelector<HTMLFormElement>("form.lang-form");
  if (!form) return;
  const radios = () => Array.from(form.querySelectorAll<HTMLInputElement>('input[name="lang"]'));
  const isRadio = (el: EventTarget | null): el is HTMLInputElement => !!(el as HTMLElement | null)?.matches?.('input[name="lang"]');

  const btn = root.querySelector<HTMLElement>(".lang-btn");
  const dlg = root.querySelector<HTMLDialogElement>("#lang-dialog");
  let arrowNav = false; // an arrow key moved the selection; the click the browser fires next is not a choice

  const go = (radio: HTMLInputElement) => {
    const lang = radio.value;
    // Remember the choice before leaving; the 8 URLs and the stored value are unchanged.
    if (isLang(lang)) saveProgress(setLang(loadProgress(), lang));
    // The current language: nothing to load, so just close the dialog.
    if (dlg?.hasAttribute("open") && radio.hasAttribute("checked")) {
      dlg.close();
      return;
    }
    navigate(radio.dataset.href!);
  };

  form.addEventListener("keydown", (e) => {
    const k = (e as KeyboardEvent).key;
    if (isRadio(e.target) && (k === "ArrowUp" || k === "ArrowDown" || k === "ArrowLeft" || k === "ArrowRight")) arrowNav = true;
    if ((k === "Enter" || k === " ") && isRadio(e.target)) {
      e.preventDefault(); // Space would only re-check; confirm instead
      e.target.checked = true;
      form.requestSubmit();
    }
  });
  form.addEventListener("keyup", (e) => {
    arrowNav = false;
    if ((e as KeyboardEvent).key === " ") e.preventDefault();
  });
  form.addEventListener("click", (e) => {
    if (!isRadio(e.target)) return;
    if (arrowNav) {
      arrowNav = false;
      return;
    }
    go(e.target);
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const checked = radios().find((r) => r.checked);
    if (checked) go(checked);
  });

  if (!btn || !dlg) return;
  const initial = radios().find((r) => r.hasAttribute("checked"));

  btn.addEventListener("click", () => {
    // Open on the current language (the one rendered checked), even if an earlier arrow press moved the selection.
    arrowNav = false; // a stale flag must never swallow a later activation
    for (const r of radios()) r.checked = r === initial;
    dlg.showModal();
    initial?.focus(); // showModal focuses the first radio
  });
  dlg.querySelector(".lang-close")?.addEventListener("click", () => dlg.close());
  // Only a click outside the dialog box (on the backdrop) closes; clicks on its padding also target <dialog>.
  dlg.addEventListener("click", (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener("close", () => {
    arrowNav = false;
    btn.focus();
  });
  // Back/forward cache restores the page as it was left: do not show a stale open dialog.
  window.addEventListener("pageshow", (e) => {
    if ((e as PageTransitionEvent).persisted && dlg.hasAttribute("open")) dlg.close();
  });
}

if (typeof document !== "undefined") initLanguagePicker(document);
