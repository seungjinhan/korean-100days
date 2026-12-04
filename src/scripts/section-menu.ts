// Lesson section menu (Atlas: stepper list in a bottom-sheet <dialog>, centred on wide screens; the same shape as the
// language picker). The step text in the progress header opens it. Each name is a #section link, so a tap jumps through
// the lesson's hash navigation (src/scripts/lesson.ts). Esc, the Close button or a backdrop click close it, and focus
// returns to the trigger; after a jump, lesson.ts then moves focus to the new section's heading.
// Returns the function that moves aria-current="step" to the shown section.
export function initSectionMenu(root: Document): ((id: string) => void) | null {
  const btn = root.getElementById("section-menu-btn");
  const dlg = root.getElementById("section-menu") as HTMLDialogElement | null;
  if (!btn || !dlg) return null;
  const links = Array.from(dlg.querySelectorAll<HTMLAnchorElement>("a[data-section]"));

  btn.addEventListener("click", () => {
    dlg.showModal();
    links.find((a) => a.hasAttribute("aria-current"))?.focus(); // showModal focuses the first link
  });
  dlg.querySelector(".menu-close")?.addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (e) => {
    // A section link: close, and let its own hash change do the jump.
    if ((e.target as Element).closest?.("a[data-section]")) {
      dlg.close();
      return;
    }
    // Only a click outside the dialog box (on the backdrop) closes; clicks on its padding also target <dialog>.
    if (e.target !== dlg) return;
    const r = dlg.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dlg.close();
  });
  dlg.addEventListener("close", () => btn.focus());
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
