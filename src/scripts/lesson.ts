// Lesson page client: one section at a time (hash-based), progress saving, audio, quizzes, completion.
import { completeDay, loadProgress, saveProgress, visit, type Progress, type SectionId } from "../lib/progress";
import { SECTIONS, isSection, nextSection, prevSection, sectionFromHash, sectionIndex } from "../lib/lesson-nav";
import { play, type PlayResult } from "../lib/speech";
import { initPracticeQuiz } from "./quiz";

const root = document.querySelector<HTMLElement>(".lesson");
if (root) init(root);

function init(root: HTMLElement): void {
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
  const prev = byId<HTMLAnchorElement>("lesson-prev");
  const actionBar = root.querySelector<HTMLElement>(".action-bar")!;
  const done = byId("lesson-complete");
  const status = byId("audio-status");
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

    const n = sectionIndex(id) + 1;
    const text = fill(d.step!, { n, total: SECTIONS.length, section: labels[id] });
    step.textContent = text;
    bar.setAttribute("aria-valuenow", String(n));
    bar.setAttribute("aria-valuetext", text);
    (bar.firstElementChild as HTMLElement).style.width = `${(n / SECTIONS.length) * 100}%`;

    const nx = nextSection(id);
    next.textContent = nx ? fill(d.next!, { section: labels[nx] }) : d.finish!;
    const pv = prevSection(id);
    prev.hidden = !pv;
    if (pv) prev.href = `#${pv}`;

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

  async function say(btn: HTMLElement): Promise<PlayResult> {
    btn.setAttribute("aria-current", "true");
    const r = await play(btn.dataset.say!, btn.dataset.audio!);
    btn.removeAttribute("aria-current");
    status.textContent = r === "unavailable" ? d.unavailable! : "";
    return r;
  }

  root.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLElement>("button[data-say]");
    if (!btn) return;
    stopAll = true;
    void say(btn);
  });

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
  const colors = ["#1558d6", "#e8a33d", "#2e9e5b", "#d6455d"];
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
