// Client side of src/components/Quiz.astro. Shared by the lesson (practice) and unit tests (exam).
import { grade } from "../lib/quiz";

const ICON_OK = '<path d="M5 12.5l4.5 4.5L19 7"/>';
const ICON_NO = '<path d="M6 6l12 12M18 6L6 18"/>';
const svg = (paths: string) =>
  `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;

function mark(el: HTMLElement, ok: boolean): void {
  const span = document.createElement("span");
  span.className = "mark";
  span.innerHTML = svg(ok ? ICON_OK : ICON_NO);
  el.appendChild(span);
}

export const chosenAnswer = (item: HTMLElement): number | undefined => {
  const input = item.querySelector<HTMLInputElement>("input[type=radio]:checked");
  return input ? Number(input.value) : undefined;
};

/** Lock an item and show icon + sentence + explanation. Returns whether the chosen answer was right. */
export function revealItem(item: HTMLElement): boolean {
  const quiz = item.closest<HTMLElement>("[data-quiz]")!;
  const id = item.dataset.id!;
  const answer = Number(item.dataset.answer);
  const chosen = chosenAnswer(item);
  const ok = grade([{ id, day: Number(item.dataset.day), answer }], { [id]: chosen }).correct === 1;

  const labels = Array.from(item.querySelectorAll<HTMLLabelElement>(".option"));
  labels.forEach((label, i) => {
    label.querySelector("input")!.disabled = true;
    if (i === answer) {
      label.classList.add("option--correct");
      mark(label, true);
    } else if (i === chosen) {
      label.classList.add("option--wrong");
      mark(label, false);
      label.classList.add("shake");
      label.addEventListener("animationend", () => label.classList.remove("shake"), { once: true });
    }
  });

  const result = item.querySelector<HTMLElement>(".quiz-item__result")!;
  result.textContent = "";
  mark(result, ok);
  result.appendChild(document.createTextNode(ok ? quiz.dataset.correct! : quiz.dataset.incorrect!));
  if (!ok) {
    const right = labels[answer].querySelector(".option__text")!.cloneNode(true) as HTMLElement;
    right.classList.replace("option__text", "quiz-item__answer");
    result.appendChild(right);
  }
  item.querySelector<HTMLElement>(".quiz-item__explanation")!.hidden = false;
  item.dataset.checked = ok ? "correct" : "wrong";
  return ok;
}

/** Wire the Check buttons of a practice quiz. `onCheck` runs after each item is revealed. */
export function initPracticeQuiz(quiz: HTMLElement, onCheck?: (item: HTMLElement) => void): void {
  quiz.querySelectorAll<HTMLElement>(".quiz-item").forEach((item) => {
    const btn = item.querySelector<HTMLButtonElement>(".quiz-item__check");
    btn?.addEventListener("click", () => {
      if (item.dataset.checked) return;
      if (chosenAnswer(item) === undefined) {
        item.querySelector<HTMLInputElement>("input[type=radio]")?.focus();
        return;
      }
      revealItem(item);
      // Keep focus on the button (disabling it would drop focus); the result is announced via role=status.
      btn.setAttribute("aria-disabled", "true");
      onCheck?.(item);
    });
  });
}
