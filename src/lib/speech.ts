// The only audio entry point (spec §4.4): the browser's Korean voice first, the pre-made mp3 otherwise.

export interface VoiceLike {
  lang: string;
}
export interface UtteranceLike {
  text: string;
  lang: string;
  rate: number;
  voice: VoiceLike | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
}
export interface SynthLike {
  getVoices(): VoiceLike[];
  speak(u: UtteranceLike): void;
  cancel(): void;
  addEventListener?(type: "voiceschanged", fn: () => void): void;
  removeEventListener?(type: "voiceschanged", fn: () => void): void;
}
export interface AudioLike {
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
}
export interface SpeechEnv {
  speechSynthesis?: SynthLike | null;
  Utterance?: new (text: string) => UtteranceLike;
  Audio?: new (url: string) => AudioLike;
  /** How long to wait for voices to load, in ms. */
  timeout?: number;
}
export type PlayResult = "tts" | "file" | "unavailable";

const VOICE_WAIT_MS = 1000;
const isKo = (v: VoiceLike) => v.lang.toLowerCase().startsWith("ko");

// Voices are looked up once per speechSynthesis object.
const voiceCache = new WeakMap<SynthLike, Promise<VoiceLike | null>>();

function koreanVoice(synth: SynthLike, timeout: number): Promise<VoiceLike | null> {
  let found = voiceCache.get(synth);
  if (!found) {
    found = new Promise((resolve) => {
      const now = synth.getVoices().find(isKo);
      if (now || !synth.addEventListener) return resolve(now ?? null);
      const done = (v: VoiceLike | null) => {
        clearTimeout(timer);
        synth.removeEventListener?.("voiceschanged", onChange);
        resolve(v);
      };
      const onChange = () => {
        const v = synth.getVoices().find(isKo);
        if (v) done(v);
      };
      const timer = setTimeout(() => done(null), timeout);
      synth.addEventListener("voiceschanged", onChange);
    });
    voiceCache.set(synth, found);
  }
  return found;
}

// Stops the file that is playing now (if any) and settles its promise.
let stopFile: (() => void) | null = null;

function playFile(url: string, Audio: SpeechEnv["Audio"]): Promise<PlayResult> {
  stopFile?.();
  if (!Audio) return Promise.resolve("unavailable");
  return new Promise((resolve) => {
    const a = new Audio(url);
    const finish = (r: PlayResult) => {
      if (stopFile === stop) stopFile = null;
      resolve(r);
    };
    const stop = () => {
      a.pause();
      finish("file");
    };
    stopFile = stop;
    a.onended = () => finish("file");
    a.onerror = () => finish("unavailable");
    try {
      a.play().catch(() => finish("unavailable"));
    } catch {
      finish("unavailable");
    }
  });
}

function speak(synth: SynthLike, Utterance: NonNullable<SpeechEnv["Utterance"]>, voice: VoiceLike, text: string) {
  return new Promise<boolean>((resolve) => {
    const u = new Utterance(text);
    u.lang = "ko-KR";
    u.rate = 0.9;
    u.voice = voice;
    u.onend = () => resolve(true);
    // Being cut off by the next line is not a failure; anything else falls back to the file.
    u.onerror = (e) => resolve(e?.error === "interrupted" || e?.error === "canceled");
    synth.cancel();
    synth.speak(u);
  });
}

/** Play `text`; resolves when playback ends (or fails). */
export async function play(text: string, fallbackUrl: string, env: SpeechEnv = {}): Promise<PlayResult> {
  const g = globalThis as unknown as SpeechEnv & { SpeechSynthesisUtterance?: SpeechEnv["Utterance"] };
  const synth = env.speechSynthesis === undefined ? g.speechSynthesis : env.speechSynthesis;
  const Utterance = env.Utterance ?? g.SpeechSynthesisUtterance;
  const Audio = env.Audio ?? g.Audio;

  if (synth && Utterance) {
    stopFile?.();
    const voice = await koreanVoice(synth, env.timeout ?? VOICE_WAIT_MS);
    if (voice && (await speak(synth, Utterance, voice, text))) return "tts";
  }
  return playFile(fallbackUrl, Audio);
}
