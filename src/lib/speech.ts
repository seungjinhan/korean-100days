// The only audio entry point (spec §4.4): the browser's Korean voice first, the pre-made mp3 otherwise.
import { loadSpeed, mp3PlaybackRate, SPEED_RATE, type Speed } from "./speed";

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
  playbackRate?: number;
  preservesPitch?: boolean;
  play(): Promise<void>;
  pause(): void;
}
export interface SpeechEnv {
  speechSynthesis?: SynthLike | null;
  Utterance?: new (text: string) => UtteranceLike;
  Audio?: new (url: string) => AudioLike;
  /** Playback speed level; defaults to the saved setting. */
  speed?: Speed;
  /** How long to wait for voices to load, in ms. */
  timeout?: number;
}
export type PlayResult = "tts" | "file" | "unavailable";

const VOICE_WAIT_MS = 1000;
const isKo = (v: VoiceLike) => v.lang.toLowerCase().startsWith("ko");

// Synths whose voice list stayed empty for a whole wait: later calls check getVoices() without waiting,
// so a voice that loads late is still picked up, but no tap waits twice.
const waited = new WeakSet<SynthLike>();

function koreanVoice(synth: SynthLike, timeout: number): Promise<VoiceLike | null> {
  const voices = synth.getVoices();
  if (voices.length || waited.has(synth) || !synth.addEventListener) {
    return Promise.resolve(voices.find(isKo) ?? null);
  }
  return new Promise((resolve) => {
    const done = (v: VoiceLike | null) => {
      clearTimeout(timer);
      synth.removeEventListener?.("voiceschanged", onChange);
      resolve(v);
    };
    const onChange = () => {
      const vs = synth.getVoices();
      if (vs.length) done(vs.find(isKo) ?? null);
    };
    const timer = setTimeout(() => {
      waited.add(synth);
      done(null);
    }, timeout);
    synth.addEventListener!("voiceschanged", onChange);
  });
}

// Stops the file that is playing now (if any) and settles its promise.
let stopFile: (() => void) | null = null;

function playFile(url: string, Audio: SpeechEnv["Audio"], speed: Speed): Promise<PlayResult> {
  stopFile?.();
  if (!Audio) return Promise.resolve("unavailable");
  return new Promise((resolve) => {
    const a = new Audio(url);
    a.playbackRate = mp3PlaybackRate(speed);
    a.preservesPitch = true;
    (a as { webkitPreservesPitch?: boolean }).webkitPreservesPitch = true;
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

// Strong reference to the utterance being spoken: Chrome can garbage-collect it and never fire onend.
let speaking: UtteranceLike | null = null;
// Tuned at rate 0.9; slower rates take proportionally longer, so scale by 0.9 / rate.
const watchdogMs = (text: string, rate: number) => Math.min((1500 + 250 * text.length) * (0.9 / rate), 25000);

function speak(synth: SynthLike, Utterance: NonNullable<SpeechEnv["Utterance"]>, voice: VoiceLike, text: string, rate: number) {
  return new Promise<boolean>((resolve) => {
    const u = new Utterance(text);
    const settle = (ok: boolean) => {
      clearTimeout(watchdog);
      if (speaking === u) speaking = null;
      resolve(ok);
    };
    u.lang = "ko-KR";
    u.rate = rate;
    u.voice = voice;
    u.onend = () => settle(true);
    // Being cut off by the next line is not a failure; anything else falls back to the file.
    u.onerror = (e) => settle(e?.error === "interrupted" || e?.error === "canceled");
    // If neither event ever fires (a known Chrome quirk), settle anyway so callers never hang.
    const watchdog = setTimeout(() => settle(true), watchdogMs(text, rate));
    synth.cancel();
    speaking = u;
    synth.speak(u);
  });
}

/** Play `text`; resolves when playback ends (or fails). */
export async function play(text: string, fallbackUrl: string, env: SpeechEnv = {}): Promise<PlayResult> {
  const g = globalThis as unknown as SpeechEnv & { SpeechSynthesisUtterance?: SpeechEnv["Utterance"] };
  const synth = env.speechSynthesis === undefined ? g.speechSynthesis : env.speechSynthesis;
  const Utterance = env.Utterance ?? g.SpeechSynthesisUtterance;
  const Audio = env.Audio ?? g.Audio;
  const speed = env.speed ?? loadSpeed(); // read per call, so a change applies from the next line

  if (synth && Utterance) {
    stopFile?.();
    const voice = await koreanVoice(synth, env.timeout ?? VOICE_WAIT_MS);
    if (voice && (await speak(synth, Utterance, voice, text, SPEED_RATE[speed]))) return "tts";
  }
  return playFile(fallbackUrl, Audio, speed);
}
