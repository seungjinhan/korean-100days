// Shared audio wiring for lesson and unit test pages: tap-to-play buttons and the speed control.
import { play, type PlayResult } from "../lib/speech";
import { isSpeed, loadSpeed, saveSpeed } from "../lib/speed";

/**
 * Makes every `button[data-say]` under `root` play on tap: `aria-current` while it plays, and
 * `status` shows `unavailable` when no audio could be played. Returns `say` for callers that play lines themselves.
 * `onTap` runs first on a tap (the lesson uses it to end "Play all").
 */
export function wireAudioButtons(root: HTMLElement, status: HTMLElement, unavailable: string, onTap?: () => void) {
  async function say(btn: HTMLElement): Promise<PlayResult> {
    btn.setAttribute("aria-current", "true");
    const r = await play(btn.dataset.say!, btn.dataset.audio!);
    btn.removeAttribute("aria-current");
    status.textContent = r === "unavailable" ? unavailable : "";
    return r;
  }
  root.addEventListener("click", (e) => {
    const btn = (e.target as Element).closest<HTMLElement>("button[data-say]");
    if (!btn) return;
    onTap?.();
    void say(btn);
  });
  return { say };
}

/** Shows the saved speed in every `[data-speed]` control and saves a change at once. */
export function initSpeedControls(doc: Document = document): void {
  const inputs = Array.from(doc.querySelectorAll<HTMLInputElement>("[data-speed] input[type=radio]"));
  if (!inputs.length) return;
  const show = (speed: string) => inputs.forEach((i) => (i.checked = i.value === speed));
  show(loadSpeed());
  for (const input of inputs) {
    input.addEventListener("change", () => {
      if (!input.checked || !isSpeed(input.value)) return;
      saveSpeed(input.value);
      show(input.value);
    });
  }
}
