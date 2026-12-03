import { afterEach, describe, expect, it, vi } from "vitest";
import { play, type AudioLike, type SynthLike, type UtteranceLike, type VoiceLike } from "../../src/lib/speech";

class FakeUtterance implements UtteranceLike {
  lang = "";
  rate = 1;
  voice: VoiceLike | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  constructor(public text: string) {}
}

function fakeSynth(voices: VoiceLike[], later?: VoiceLike[], silent = false) {
  let current = voices;
  const listeners: (() => void)[] = [];
  const spoken: FakeUtterance[] = [];
  const synth: SynthLike = {
    getVoices: () => current,
    speak: (u) => {
      spoken.push(u as FakeUtterance);
      if (!silent) setTimeout(() => u.onend?.(), 0);
    },
    cancel: () => {},
    addEventListener: (_type, fn) => listeners.push(fn),
    removeEventListener: (_type, fn) => listeners.splice(listeners.indexOf(fn), 1),
  };
  const fireVoicesChanged = () => {
    if (later) current = later;
    listeners.slice().forEach((fn) => fn());
  };
  const setVoices = (v: VoiceLike[]) => (current = v);
  return { synth, spoken, fireVoicesChanged, setVoices };
}

function fakeAudio(mode: "ok" | "reject" | "error" | "hang") {
  const urls: string[] = [];
  const made: FakeAudio[] = [];
  class FakeAudio implements AudioLike {
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    playbackRate = 1;
    preservesPitch = false;
    constructor(url: string) {
      urls.push(url);
      made.push(this);
    }
    play(): Promise<void> {
      if (mode === "reject") return Promise.reject(new Error("NotAllowedError"));
      if (mode !== "hang") setTimeout(() => (mode === "ok" ? this.onended?.() : this.onerror?.()), 0);
      return Promise.resolve();
    }
    pause() {}
  }
  return { Audio: FakeAudio, urls, made };
}

const URL = "/korean-100days/audio/e9a95de0add7606b.mp3";
const KO: VoiceLike = { lang: "ko-KR" };
const EN: VoiceLike = { lang: "en-US" };

describe("play", () => {
  afterEach(() => vi.useRealTimers());

  it("uses tts when korean voice exists", async () => {
    const { synth, spoken } = fakeSynth([EN, KO]);
    const { Audio, urls } = fakeAudio("ok");
    const r = await play("안녕하세요", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 50 });
    expect(r).toBe("tts");
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe("안녕하세요");
    expect(spoken[0].lang).toBe("ko-KR");
    expect(spoken[0].rate).toBe(0.8);
    expect(spoken[0].voice).toBe(KO);
    expect(urls).toHaveLength(0);
  });

  it.each([["slow", 0.6], ["normal", 0.8], ["fast", 1.0]] as const)("speaks at the %s rate", async (speed, rate) => {
    const { synth, spoken } = fakeSynth([KO]);
    await play("네", URL, { speechSynthesis: synth, Utterance: FakeUtterance, speed });
    expect(spoken[0].rate).toBe(rate);
  });

  it.each([["slow", 0.6 / 0.9], ["normal", 0.8 / 0.9], ["fast", 1.0 / 0.9]] as const)(
    "plays the file at the %s rate, keeping the pitch",
    async (speed, playbackRate) => {
      const { synth } = fakeSynth([EN]);
      const { Audio, made } = fakeAudio("ok");
      await play("네", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, speed, timeout: 50 });
      expect(made[0].playbackRate).toBeCloseTo(playbackRate, 10);
      expect(made[0].preservesPitch).toBe(true);
    },
  );

  it("waits for voiceschanged before deciding", async () => {
    const { synth, spoken, fireVoicesChanged } = fakeSynth([], [{ lang: "ko_KR" }]);
    const { Audio, urls } = fakeAudio("ok");
    const p = play("네", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 1000 });
    setTimeout(fireVoicesChanged, 10);
    expect(await p).toBe("tts");
    expect(spoken).toHaveLength(1);
    expect(urls).toHaveLength(0);
  });

  it("uses file when no korean voice", async () => {
    const { synth, spoken } = fakeSynth([EN]);
    const { Audio, urls } = fakeAudio("ok");
    const r = await play("안녕하세요", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 50 });
    expect(r).toBe("file");
    expect(urls).toEqual([URL]);
    expect(spoken).toHaveLength(0);
  });

  it("falls back to the file at once when voices are loaded but none is korean", async () => {
    const { synth } = fakeSynth([EN]);
    const { Audio, urls } = fakeAudio("ok");
    const start = Date.now();
    const r = await play("안녕하세요", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 1000 });
    expect(r).toBe("file");
    expect(urls).toEqual([URL]);
    expect(Date.now() - start).toBeLessThan(200);
  });

  it("uses a korean voice that loads after an earlier timeout", async () => {
    const { synth, spoken, setVoices } = fakeSynth([]);
    const { Audio } = fakeAudio("ok");
    const env = { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 30 };
    expect(await play("네", URL, env)).toBe("file");
    setVoices([KO]); // no voiceschanged event
    expect(await play("네", URL, env)).toBe("tts");
    expect(spoken).toHaveLength(1);
  });

  it("does not wait again after voices timed out once", async () => {
    const { synth } = fakeSynth([]);
    const { Audio } = fakeAudio("ok");
    const env = { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 300 };
    await play("네", URL, env);
    const start = Date.now();
    expect(await play("네", URL, env)).toBe("file");
    expect(Date.now() - start).toBeLessThan(200);
  });

  it.each([["slow", 0.6], ["normal", 0.8], ["fast", 1.0]] as const)(
    "settles tts by a length- and rate-based watchdog when onend never fires (%s)",
    async (speed, rate) => {
      vi.useFakeTimers();
      const { synth, spoken } = fakeSynth([KO], undefined, true);
      const { Audio, urls } = fakeAudio("ok");
      let result: string | undefined;
      void play("네네", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, speed }).then((r) => (result = r));
      // Tuned at rate 0.9; a slower rate gets proportionally longer.
      const ms = (1500 + 250 * 2) * (0.9 / rate);
      await vi.advanceTimersByTimeAsync(ms - 10);
      expect(spoken).toHaveLength(1);
      expect(result).toBeUndefined();
      await vi.advanceTimersByTimeAsync(20);
      expect(result).toBe("tts");
      expect(urls).toHaveLength(0);
    },
  );

  it("does not cut off a long line at the slow rate before the old 15 s cap", async () => {
    vi.useFakeTimers();
    const { synth } = fakeSynth([KO], undefined, true);
    let result: string | undefined;
    // 40 chars: 11.5 s at the 0.9 baseline, 17.25 s at slow (0.6).
    void play("가".repeat(40), URL, { speechSynthesis: synth, Utterance: FakeUtterance, speed: "slow" }).then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(17_240);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(20);
    expect(result).toBe("tts");
  });

  it("caps the watchdog at 25 s", async () => {
    vi.useFakeTimers();
    const { synth } = fakeSynth([KO], undefined, true);
    let result: string | undefined;
    void play("가".repeat(200), URL, { speechSynthesis: synth, Utterance: FakeUtterance, speed: "slow" }).then((r) => (result = r));
    await vi.advanceTimersByTimeAsync(24_990);
    expect(result).toBeUndefined();
    await vi.advanceTimersByTimeAsync(20);
    expect(result).toBe("tts");
  });

  it("fallback failure reports unavailable", async () => {
    const timeout = 50;
    const { synth } = fakeSynth([]); // voiceschanged never fires
    const { Audio, urls } = fakeAudio("reject");
    const start = Date.now();
    const r = await play("안녕하세요", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout });
    expect(r).toBe("unavailable");
    expect(urls).toEqual([URL]);
    expect(Date.now() - start).toBeLessThan(timeout + 200);
  });

  it("reports unavailable when the file errors", async () => {
    const { Audio } = fakeAudio("error");
    expect(await play("안녕하세요", URL, { speechSynthesis: null, Audio, timeout: 50 })).toBe("unavailable");
  });

  it("a new play settles the file that was still playing", async () => {
    const { Audio } = fakeAudio("hang");
    const first = play("하나", URL, { speechSynthesis: null, Audio });
    void play("둘", URL, { speechSynthesis: null, Audio });
    expect(await first).toBe("file");
  });

  it("no speechSynthesis at all", async () => {
    const { Audio, urls } = fakeAudio("ok");
    const start = Date.now();
    const r = await play("안녕하세요", URL, { speechSynthesis: null, Audio, timeout: 1000 });
    expect(r).toBe("file");
    expect(urls).toEqual([URL]);
    expect(Date.now() - start).toBeLessThan(500); // did not wait for voices
  });
});
