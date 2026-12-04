// Lesson section menu (Atlas: stepper list in a bottom-sheet <dialog>, centred on wide screens; the same shape as the
// language picker). The step text in the progress header opens it. Each name is a #section link, so a tap jumps through
// the lesson's hash navigation (src/scripts/lesson.ts). Esc, the Close button or a backdrop click close it, and focus
// returns to the trigger; after a tap on a section, lesson.ts moves focus to that section's heading instead.
// The trigger is rendered disabled so it is inert without JS. `onPick` runs on every tap on a section (lesson.ts uses it
// when the hash is already that section, so no hashchange follows). Returns the function that moves
// aria-current="step" to the shown section.
export function initSectionMenu(root: Document, onPick?: (id: string) => void): ((id: string) => void) | null {
  const btn = root.getElementById("section-menu-btn") as HTMLButtonElement | null;
  const dlg = root.getElementById("section-menu") as HTMLDialogElement | null;
  if (!btn || !dlg) return null;
  const links = Array.from(dlg.querySelectorAll<HTMLAnchorElement>("a[data-section]"));
  let picked = false; // a section was tapped: the lesson focuses its heading, so close must not refocus the trigger
  btn.disabled = false;

  btn.addEventListener("click", () => {
    dlg.showModal();
    links.find((a) => a.hasAttribute("aria-current"))?.focus(); // showModal focuses the first link
  });
  dlg.querySelector(".menu-close")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    // A section link: close, and let its own hash change do the jump.
    const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[data-section]");
    if (link) {
      picked = true;
      dlg.close();
      onPick?.(link.dataset.section!);
      return;
    }
    // Only a click outside the dialog box (on the backdrop) closes; clicks on its padding also target <dialog>.
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener("close", () => {
    if (!picked) btn.focus();
    picked = false;
  });
  // Back/forward cache restores the page as it was left: do not show a stale open dialog.
  window.addEventListener("pageshow", (e) => {
    if ((e as PageTransitionEvent).persisted && dlg.hasAttribute("open")) dlg.close();
  });

  return (id) => {
    for (const a of links) {
      if (a.dataset.section === id) a.setAttribute("aria-current", "step");
      else a.removeAttribute("aria-current");
    }
  };
}
