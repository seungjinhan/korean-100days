// Language picker (Atlas: language-picker + radio-group). One radio group of the 8 native names, in the header
// dialog and inline on the welcome page. Arrow keys only move the selection. A pointer tap navigates at once;
// on the keyboard Enter or Space confirms through a form submit.
import { isLang } from "../i18n/langs";
import { loadProgress, saveProgress, setLang } from "../lib/progress";

export function initLanguagePicker(root: Document, navigate: (url: string) => void = (u) => location.assign(u)): void {
  const form = root.querySelector<HTMLFormElement>("form.lang-form");
  if (!form) return;
  const radios = () => Array.from(form.querySelectorAll<HTMLInputElement>('input[name="lang"]'));
  const isRadio = (el: EventTarget | null): el is HTMLInputElement => !!(el as HTMLElement | null)?.matches?.('input[name="lang"]');

  const btn = root.querySelector<HTMLElement>(".lang-btn");
  const dlg = root.querySelector<HTMLDialogElement>("#lang-dialog");
  let pointer = false;

  const go = (radio: HTMLInputElement) => {
    // The current language: nothing to load, so just close the dialog.
    if (dlg?.hasAttribute("open") && radio.hasAttribute("checked")) {
      dlg.close();
      return;
    }
    const lang = radio.value;
    // Remember the choice before leaving; the 8 URLs and the stored value are unchanged.
    if (isLang(lang)) saveProgress(setLang(loadProgress(), lang));
    navigate(radio.dataset.href!);
  };

  form.addEventListener("pointerdown", () => (pointer = true), true);
  form.addEventListener("keydown", (e) => {
    pointer = false;
    const k = (e as KeyboardEvent).key;
    if ((k === "Enter" || k === " ") && isRadio(e.target)) {
      e.preventDefault(); // Space would only re-check; confirm instead
      e.target.checked = true;
      form.requestSubmit();
    }
  });
  form.addEventListener("keyup", (e) => {
    if ((e as KeyboardEvent).key === " ") e.preventDefault();
  });
  form.addEventListener("click", (e) => {
    if (pointer && isRadio(e.target)) go(e.target);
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
    pointer = false; // a screen-reader activation must not take a stale pointer path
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
    pointer = false;
    btn.focus();
  });
  // Back/forward cache restores the page as it was left: do not show a stale open dialog.
  window.addEventListener("pageshow", (e) => {
    if ((e as PageTransitionEvent).persisted && dlg.hasAttribute("open")) dlg.close();
  });
}

if (typeof document !== "undefined") initLanguagePicker(document);
