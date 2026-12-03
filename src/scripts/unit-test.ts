// Unit test page client: grade on submit, record the score, show the result, retake.
import { loadProgress, recordTest, saveProgress } from "../lib/progress";
import { grade } from "../lib/quiz";
import { initSpeedControls, wireAudioButtons } from "./audio-buttons";
import { chosenAnswer, revealItem } from "./quiz";

const root = document.querySelector<HTMLElement>(".unit-test");
if (root) init(root);

function init(root: HTMLElement): void {
  const d = root.dataset;
  const unit = Number(d.unit);
  const lessonDays = new Set(JSON.parse(d.lessonDays!) as number[]);
  const fill = (tpl: string, vars: Record<string, string | number>) =>
    tpl.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
  const byId = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

  const form = byId<HTMLFormElement>("test-form");
  const submit = byId<HTMLButtonElement>("test-submit");
  const note = byId("test-note");
  const result = byId("test-result");
  const scoreEl = byId("test-score");
  const wrongBox = byId("test-wrong");
  const wrongList = wrongBox.querySelector("ul")!;
  const items = Array.from(form.querySelectorAll<HTMLElement>(".quiz-item"));
  let warned = false;

  wireAudioButtons(root, byId("audio-status"), d.unavailable!);
  initSpeedControls();

  const unanswered = () => items.filter((it) => chosenAnswer(it) === undefined).length;
  const clearWarning = () => {
    warned = false;
    note.textContent = "";
    submit.textContent = d.submit!;
  };
  form.addEventListener("change", () => {
    if (warned) clearWarning();
  });

  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const missing = unanswered();
    if (missing > 0 && !warned) {
      warned = true;
      note.textContent = fill(d.unanswered!, { n: missing });
      submit.textContent = d.submitAnyway!;
      return;
    }
    clearWarning();

    const answers: Record<string, number | undefined> = {};
    items.forEach((it) => (answers[it.dataset.id!] = chosenAnswer(it)));
    const g = grade(
      items.map((it) => ({ id: it.dataset.id!, day: Number(it.dataset.day), answer: Number(it.dataset.answer) })),
      answers,
    );
    items.forEach(revealItem);
    saveProgress(recordTest(loadProgress(), unit, g.score, new Date().toISOString()));

    scoreEl.textContent = fill(d.score!, { score: g.score, total: 100 });
    wrongList.textContent = "";
    for (const w of g.wrong) {
      const item = items.find((it) => it.dataset.id === w.id)!;
      const li = document.createElement("li");
      const label = document.createElement("a");
      label.href = `#${item.id}`;
      const prompt = item.querySelector(".quiz-item__prompt")!.textContent;
      // The stem's blank holds a screen-reader word; show "___" to sighted users instead.
      const stemEl = item.querySelector(".quiz-item__stem")?.cloneNode(true) as HTMLElement | undefined;
      stemEl?.querySelectorAll(".blank").forEach((b) => b.replaceWith("___"));
      const stem = stemEl?.textContent?.replace(/\s+/g, " ").trim();
      label.textContent = `${items.indexOf(item) + 1}. ${prompt}${stem ? ` ${stem}` : ""}`;
      li.appendChild(label);
      if (lessonDays.has(w.day)) {
        const a = document.createElement("a");
        a.href = `${d.learn}day-${w.day}/`;
        a.textContent = fill(d.reviewDay!, { day: w.day });
        li.appendChild(a);
      } else {
        const s = document.createElement("span");
        s.className = "muted";
        s.textContent = fill(d.dayLabel!, { day: w.day });
        li.appendChild(s);
      }
      wrongList.appendChild(li);
    }
    wrongBox.hidden = g.wrong.length === 0;
    result.hidden = false;
    submit.hidden = true;
    scoreEl.scrollIntoView();
    scoreEl.focus({ preventScroll: true });
  });

  byId("test-retake").addEventListener("click", () => {
    items.forEach((it) => {
      it.querySelectorAll<HTMLInputElement>("input").forEach((i) => (i.disabled = false));
      it.querySelectorAll(".option").forEach((o) => o.classList.remove("option--correct", "option--wrong", "shake"));
      it.querySelectorAll(".mark, .quiz-item__answer").forEach((m) => m.remove());
      it.querySelector(".quiz-item__result")!.textContent = "";
      it.querySelector<HTMLElement>(".quiz-item__explanation")!.hidden = true;
      delete it.dataset.checked;
    });
    form.reset();
    result.hidden = true;
    submit.hidden = false;
    byId("test-title").scrollIntoView();
    byId("test-title").focus({ preventScroll: true });
  });
}
