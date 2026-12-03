// Theme picker (spec 2026-12-03-visual-themes §4.3): a native <dialog> with a radio group.
// A choice is applied and saved at once; the dialog stays open until closed.
import { applyTheme, isTheme, loadTheme, saveTheme } from "../lib/theme";

export function initThemePicker(root: Document): void {
  const btn = root.querySelector<HTMLElement>(".theme-btn");
  const dlg = root.querySelector<HTMLDialogElement>("#theme-dialog");
  if (!btn || !dlg) return;

  btn.addEventListener("click", () => {
    // The applied theme is the truth: storage may be blocked or changed by another tab.
    const applied = root.documentElement.dataset.theme;
    const current = isTheme(applied) ? applied : loadTheme();
    let selected: HTMLInputElement | undefined;
    for (const r of dlg.querySelectorAll<HTMLInputElement>('input[name="theme"]')) {
      r.checked = r.value === current;
      if (r.checked) selected = r;
    }
    dlg.showModal();
    // showModal focuses the first radio; start on the checked one so Space/arrows act from the current theme.
    selected?.focus();
  });

  dlg.addEventListener("change", (e) => {
    const v = (e.target as HTMLInputElement).value;
    if (!isTheme(v)) return;
    applyTheme(v, root);
    saveTheme(v);
  });

  dlg.querySelector(".theme-close")?.addEventListener("click", () => dlg.close());

  // Only a click outside the dialog box (on the backdrop) closes; clicks on its padding also target <dialog>.
  dlg.addEventListener("click", (e) => {
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });

  // Esc fires `cancel`, then the dialog closes by itself; both paths end in `close`.
  dlg.addEventListener("close", () => btn.focus());
}

if (typeof document !== "undefined") initThemePicker(document);
