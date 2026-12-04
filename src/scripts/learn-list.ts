// Learn list client (Atlas: resume-prompt, accordion). Shows completed days and unit counts, upgrades the server-rendered
// "Start Day 1" card to "Continue Day N" (as the home page does), marks that day's row "Up next" and toggles units.
// Units keep their server-rendered state: published units open, coming-soon units closed. Nothing is collapsed or scrolled.
import { loadProgress, resumeDay } from "../lib/progress";

export function initLearnList(root: Document): void {
  const toc = root.querySelector<HTMLElement>(".toc");
  if (!toc) return;
  const p = loadProgress();
  const fill = (tpl: string, vars: Record<string, number>) =>
    tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  const set = (unit: number, open: boolean) => {
    const btn = root.getElementById(`unit-${unit}-btn`);
    const panel = root.getElementById(`unit-${unit}-panel`);
    if (!btn || !panel) return;
    btn.setAttribute("aria-expanded", String(open));
    panel.hidden = !open;
  };

  for (const day of p.completed) {
    const li = toc.querySelector(`li[data-day="${day}"]`);
    if (!li) continue;
    li.querySelectorAll<HTMLElement>(".day__check, .day__done").forEach((el) => (el.hidden = false));
  }
  toc.querySelectorAll<HTMLElement>(".unit").forEach((section) => {
    const count = section.querySelector(".unit__done"); // coming-soon units show their label instead
    if (count) count.textContent = String(section.querySelectorAll(".day__check:not([hidden])").length);
  });

  // Resume card: the server renders "Start Day 1"; with progress it becomes "Continue Day N".
  const card = root.querySelector<HTMLElement>(".resume");
  const d = card?.dataset;
  const day = d ? resumeDay(p, JSON.parse(d.published!) as number[]) : null;
  const shown = day ?? 1;
  const row = toc.querySelector<HTMLElement>(`li[data-day="${shown}"]`);
  if (d && day) {
    const link = root.getElementById("resume-link") as HTMLAnchorElement;
    link.href = `${d.learn}day-${day}/`;
    link.textContent = fill(d.resume!, { day });
    root.getElementById("resume-day")!.textContent = fill(d.dayLabel!, { day });
    root.getElementById("resume-ko")!.textContent = row?.querySelector(".day__ko")?.textContent ?? "";
    root.getElementById("resume-title")!.textContent = row?.querySelector(".day__title")?.textContent ?? "";
  }
  if (d) {
    const total = Number(d.total);
    root.getElementById("resume-progress")!.textContent = fill(d.progress!, { done: Math.min(p.completed.length, total), total });
  }

  // Up next: the row the card links to, unless that day is already done (the last published day, finished).
  const next = p.completed.includes(shown) ? null : row?.querySelector<HTMLElement>("a.day");
  if (next) {
    next.setAttribute("aria-current", "step");
    next.querySelector<HTMLElement>(".day__next")!.hidden = false;
  }

  toc.querySelectorAll<HTMLButtonElement>(".unit__button").forEach((btn) => {
    btn.addEventListener("click", () => set(Number(btn.closest<HTMLElement>(".unit")!.dataset.unit), btn.getAttribute("aria-expanded") !== "true"));
  });
}

if (typeof document !== "undefined") initLearnList(document);
