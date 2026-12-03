import { beforeEach, describe, expect, it, vi } from "vitest";
import { parseHTML } from "linkedom";

const play = vi.hoisted(() => vi.fn());
vi.mock("../../src/lib/speech", () => ({ play }));

import { initSpeedControls, wireAudioButtons } from "../../src/scripts/audio-buttons";
import { SPEED_KEY } from "../../src/lib/speed";

// The real markup, rendered by SpeedControl.astro (src/components/SpeedControl.astro).
const radios = (name = "speed") =>
  ["slow", "normal", "fast"]
    .map(
      (v) =>
        `<label class="seg__opt"><input type="radio" name="${name}" value="${v}"${v === "normal" ? " checked" : ""}><span><svg class="seg__check"></svg>${v}</span></label>`,
    )
    .join("");

function page(html: string) {
  const { document, window } = parseHTML(`<!doctype html><html><body>${html}</body></html>`);
  return { document, window };
}
const click = (window: Window, el: Element) => el.dispatchEvent(new (window as any).Event("click", { bubbles: true }));
const change = (window: Window, el: Element) => el.dispatchEvent(new (window as any).Event("change", { bubbles: true }));

describe("wireAudioButtons", () => {
  beforeEach(() => play.mockReset());

  it("plays the tapped button's text and file, then clears the status", async () => {
    play.mockResolvedValue("tts");
    const { document, window } = page(
      '<div id="root"><button data-say="안녕" data-audio="/a.mp3"><span>x</span></button></div><p id="s">old</p>',
    );
    wireAudioButtons(document.getElementById("root")!, document.getElementById("s")!, "nope");
    click(window, document.querySelector("span")!);
    expect(play).toHaveBeenCalledWith("안녕", "/a.mp3");
    expect(document.querySelector("button")!.getAttribute("aria-current")).toBe("true");
    await Promise.resolve();
    await Promise.resolve();
    expect(document.querySelector("button")!.hasAttribute("aria-current")).toBe(false);
    expect(document.getElementById("s")!.textContent).toBe("");
  });

  it("shows the unavailable message and calls onTap", async () => {
    play.mockResolvedValue("unavailable");
    const onTap = vi.fn();
    const { document, window } = page('<div id="root"><button data-say="네" data-audio="/b.mp3"></button></div><p id="s"></p>');
    wireAudioButtons(document.getElementById("root")!, document.getElementById("s")!, "nope", onTap);
    click(window, document.querySelector("button")!);
    await Promise.resolve();
    await Promise.resolve();
    expect(onTap).toHaveBeenCalledOnce();
    expect(document.getElementById("s")!.textContent).toBe("nope");
  });

  it("ignores clicks elsewhere", () => {
    const { document, window } = page('<div id="root"><p>hi</p></div><p id="s"></p>');
    wireAudioButtons(document.getElementById("root")!, document.getElementById("s")!, "nope");
    click(window, document.querySelector("p")!);
    expect(play).not.toHaveBeenCalled();
  });
});

describe("initSpeedControls", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    vi.stubGlobal("window", {
      localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) },
    });
  });

  const checked = (doc: Document) =>
    Array.from(doc.querySelectorAll<HTMLInputElement>("input")).filter((i) => i.checked).map((i) => i.value);

  it("starts from the saved value", () => {
    store.set(SPEED_KEY, "fast");
    const { document } = page(`<fieldset data-speed>${radios()}</fieldset>`);
    initSpeedControls(document);
    expect(checked(document)).toEqual(["fast"]);
  });

  it("stays on normal for garbage", () => {
    store.set(SPEED_KEY, "warp");
    const { document } = page(`<fieldset data-speed>${radios()}</fieldset>`);
    initSpeedControls(document);
    expect(checked(document)).toEqual(["normal"]);
  });

  it("saves a choice at once and updates a second instance", () => {
    const { document, window } = page(`<fieldset data-speed>${radios("speed-dialogue")}</fieldset><fieldset data-speed>${radios("speed-test")}</fieldset>`);
    initSpeedControls(document);
    const slowA = document.querySelector<HTMLInputElement>('input[name=speed-dialogue][value=slow]')!;
    slowA.checked = true;
    change(window, slowA);
    expect(store.get(SPEED_KEY)).toBe("slow");
    expect(document.querySelector<HTMLInputElement>('input[name=speed-test][value=slow]')!.checked).toBe(true);
    expect(document.querySelector<HTMLInputElement>('input[name=speed-test][value=normal]')!.checked).toBe(false);
  });
});
