import { describe, expect, it } from "vitest";
import { play, type AudioLike, type SynthLike, type UtteranceLike, type VoiceLike } from "../../src/lib/speech";

class FakeUtterance implements UtteranceLike {
  lang = "";
  rate = 1;
  voice: VoiceLike | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error?: string }) => void) | null = null;
  constructor(public text: string) {}
}

function fakeSynth(voices: VoiceLike[], later?: VoiceLike[]) {
  let current = voices;
  const listeners: (() => void)[] = [];
  const spoken: FakeUtterance[] = [];
  const synth: SynthLike = {
    getVoices: () => current,
    speak: (u) => {
      spoken.push(u as FakeUtterance);
      setTimeout(() => u.onend?.(), 0);
    },
    cancel: () => {},
    addEventListener: (_type, fn) => listeners.push(fn),
    removeEventListener: (_type, fn) => listeners.splice(listeners.indexOf(fn), 1),
  };
  const fireVoicesChanged = () => {
    if (later) current = later;
    listeners.slice().forEach((fn) => fn());
  };
  return { synth, spoken, fireVoicesChanged };
}

function fakeAudio(mode: "ok" | "reject" | "error" | "hang") {
  const urls: string[] = [];
  class FakeAudio implements AudioLike {
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    constructor(url: string) {
      urls.push(url);
    }
    play(): Promise<void> {
      if (mode === "reject") return Promise.reject(new Error("NotAllowedError"));
      if (mode !== "hang") setTimeout(() => (mode === "ok" ? this.onended?.() : this.onerror?.()), 0);
      return Promise.resolve();
    }
    pause() {}
  }
  return { Audio: FakeAudio, urls };
}

const URL = "/korean-100days/audio/e9a95de0add7606b.mp3";
const KO: VoiceLike = { lang: "ko-KR" };
const EN: VoiceLike = { lang: "en-US" };

describe("play", () => {
  it("uses tts when korean voice exists", async () => {
    const { synth, spoken } = fakeSynth([EN, KO]);
    const { Audio, urls } = fakeAudio("ok");
    const r = await play("안녕하세요", URL, { speechSynthesis: synth, Utterance: FakeUtterance, Audio, timeout: 50 });
    expect(r).toBe("tts");
    expect(spoken).toHaveLength(1);
    expect(spoken[0].text).toBe("안녕하세요");
    expect(spoken[0].lang).toBe("ko-KR");
    expect(spoken[0].rate).toBe(0.9);
    expect(spoken[0].voice).toBe(KO);
    expect(urls).toHaveLength(0);
  });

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
