// Lesson page client: one section at a time (hash-based), progress saving, audio, quizzes, completion.
// Moving between sections: Next/Previous in the action bar, the section menu (src/scripts/section-menu.ts) and the
// ArrowLeft/ArrowRight keys. No swipe: Atlas swipe-navigation rules it out between sections of different kinds.
import { completeDay, loadProgress, saveProgress, visit, type Progress, type SectionId } from "../lib/progress";
import { SECTIONS, isSection, nextSection, prevSection, sectionFromHash, sectionIndex } from "../lib/lesson-nav";
import { initSpeedControls, wireAudioButtons } from "./audio-buttons";
import { initPracticeQuiz } from "./quiz";
import { enter } from "./entrance";
import { initSectionMenu } from "./section-menu";

if (typeof document !== "undefined") {
  const root = document.querySelector<HTMLElement>(".lesson");
  if (root) init(root);
}

export function init(root: HTMLElement): void {
  const d = root.dataset;
  const day = Number(d.day);
  const labels = JSON.parse(d.labels!) as Record<SectionId, string>;
  const fill = (tpl: string, vars: Record<string, string | number>) =>
    tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

  const main = byId("main");
  const step = byId("lesson-step");
  const bar = byId("lesson-progress");
  const next = byId<HTMLButtonElement>("lesson-next");
  const prev = byId<HTMLButtonElement>("lesson-prev");
  const actionBar = root.querySelector<HTMLElement>(".action-bar")!;
  const done = byId("lesson-complete");
  const status = byId("audio-status");
  // Choosing the section already in the hash fires no hashchange (e.g. Review from the completion screen): show it here.
  const setMenuCurrent = initSectionMenu(document, (id) => {
    if (location.hash === `#${id}` && isSection(id)) show(id, true);
  });
  let current: SectionId = SECTIONS[0];

  const focusHeading = (id: string) => {
    main.scrollIntoView();
    byId(id).focus({ preventScroll: true });
  };

  // The fixed bar's real height (it grows when the audio message shows) sets the page's bottom room.
  const measureBar = () =>
    document.documentElement.style.setProperty("--actionbar-h", `${actionBar.offsetHeight}px`);
  measureBar();
  if (typeof ResizeObserver !== "undefined") new ResizeObserver(measureBar).observe(actionBar);

  function show(id: SectionId, moveFocus: boolean): void {
    current = id;
    status.textContent = "";
    done.hidden = true;
    actionBar.hidden = false;
    SECTIONS.forEach((s) => (byId(s).hidden = s !== id));
    enter([byId(id)], "fade"); // already reading: opacity-only, no rise

    const n = sectionIndex(id) + 1;
    const text = fill(d.step!, { n, total: SECTIONS.length, section: labels[id] });
    step.textContent = text;
    bar.setAttribute("aria-valuenow", String(n));
    bar.setAttribute("aria-valuetext", text);
    (bar.firstElementChild as HTMLElement).style.transform = `scaleX(${n / SECTIONS.length})`;
    setMenuCurrent?.(id);

    const nx = nextSection(id);
    next.textContent = nx ? fill(d.next!, { section: labels[nx] }) : d.finish!;
    prev.hidden = !prevSection(id); // the first section has no Previous; Next fills the bar

    saveProgress(visit(loadProgress(), day, id));
    if (moveFocus) focusHeading(`${id}-title`);
  }

  // --- Completion: completeDay runs once, when every review item is checked or on Finish.
  let progress: Progress | null = null;
  const markComplete = (): Progress => {
    if (!progress) {
      progress = completeDay(loadProgress(), day);
      saveProgress(progress);
    }
    return progress;
  };
  let celebrated = false;

  function finish(): void {
    const p = markComplete();
    SECTIONS.forEach((s) => (byId(s).hidden = true));
    prev.hidden = true;
    actionBar.hidden = true;
    const total = Number(done.dataset.total);
    byId("complete-progress").textContent = fill(done.dataset.progress!, {
      done: Math.min(p.completed.length, total),
      total,
    });
    done.hidden = false;
    focusHeading("complete-title");
    document.dispatchEvent(new Event("k100:lesson-complete")); // src/scripts/pwa.ts may offer install now
    if (done.hasAttribute("data-confetti") && !celebrated) {
      celebrated = true;
      confetti();
    }
  }

  next.addEventListener("click", () => {
    const nx = nextSection(current);
    if (nx) location.hash = nx; // hashchange shows it, and Back returns here
    else finish();
  });

  prev.addEventListener("click", () => {
    const pv = prevSection(current);
    if (pv) location.hash = pv;
  });

  // ArrowLeft/ArrowRight step through the sections. Not while typing or choosing an answer, with a modifier, in a dialog
  // or on the completion screen; ArrowRight on the last section does nothing (only the Finish button finishes).
  document.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const target = e.target as Element | null;
    if (target?.closest?.('input, textarea, select, [role="radio"], [contenteditable]:not([contenteditable="false"])')) return;
    if (document.querySelector("dialog[open]") || !done.hidden) return;
    const to = e.key === "ArrowLeft" ? prevSection(current) : nextSection(current);
    if (!to) return;
    e.preventDefault();
    location.hash = to;
  });

  window.addEventListener("hashchange", () => {
    // Ignore in-page anchors that are not sections (e.g. the skip link's #main).
    if (location.hash && !isSection(location.hash.slice(1))) return;
    show(sectionFromHash(location.hash), true);
  });

  // --- Quizzes
  root.querySelectorAll<HTMLElement>("[data-quiz=practice]").forEach((quiz) => {
    const isReview = quiz.closest("section")?.id === "review";
    initPracticeQuiz(quiz, () => {
      if (isReview && !quiz.querySelector(".quiz-item:not([data-checked])")) markComplete();
    });
  });

  // --- Audio. A tap on any line/button plays it and ends "Play all".
  let playingAll = false;
  let stopAll = false;

  const { say } = wireAudioButtons(root, status, d.unavailable!, () => (stopAll = true));
  initSpeedControls();

  const playAll = document.getElementById("play-all");
  if (playAll) {
    const label = playAll.querySelector(".play-all__label")!;
    const lines = Array.from(document.querySelectorAll<HTMLElement>("#dialogue button[data-say]"));
    playAll.addEventListener("click", async () => {
      if (playingAll) {
        stopAll = true; // stops after the current line
        return;
      }
      playingAll = true;
      stopAll = false;
      label.textContent = playAll.dataset.stop!;
      for (const line of lines) {
        if (stopAll || (await say(line)) === "unavailable") break;
      }
      playingAll = false;
      label.textContent = playAll.dataset.play!;
    });
  }

  // --- Start: the hash wins; otherwise resume this day's saved section, else the first one.
  let start: SectionId;
  if (isSection(location.hash.slice(1))) {
    start = sectionFromHash(location.hash);
  } else {
    const last = loadProgress().last;
    start = last && last.day === day ? last.section : SECTIONS[0];
    history.replaceState(null, "", `#${start}`);
  }
  show(start, false);
}

/** A short, decorative burst for unit milestones. Skipped under reduced motion; gone within 1.2 s. */
function confetti(): void {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const css = getComputedStyle(document.documentElement);
  const colors = ["--color-accent", "--color-success", "--hero-accent", "--color-ink"].map((v) => css.getPropertyValue(v).trim());
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < 30; i++) {
    const s = document.createElement("span");
    s.style.left = `${Math.random() * 100}%`;
    s.style.background = colors[i % colors.length];
    s.style.animationDelay = `${Math.random() * 0.1}s`;
    s.style.setProperty("--dx", `${Math.round((Math.random() - 0.5) * 160)}px`);
    box.appendChild(s);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 1200);
}
