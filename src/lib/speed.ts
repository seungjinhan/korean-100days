// Playback speed (spec §4.4): three levels saved in the browser, separate from the progress record.

export const SPEEDS = ["slow", "normal", "fast"] as const;
export type Speed = (typeof SPEEDS)[number];

export const SPEED_KEY = "k100.speed.v1";
export const DEFAULT_SPEED: Speed = "normal";

/** Web Speech `SpeechSynthesisUtterance.rate` for each level. */
export const SPEED_RATE: Record<Speed, number> = { slow: 0.6, normal: 0.8, fast: 1.0 };

/** The mp3s were made at speed 0.9, so playbackRate 1 means "rate 0.9". */
const MP3_BASE_RATE = 0.9;

/** `playbackRate` for the pre-made mp3 that gives the same pace as the speech rate of `speed`. */
export const mp3PlaybackRate = (speed: Speed): number => SPEED_RATE[speed] / MP3_BASE_RATE;

export const isSpeed = (v: unknown): v is Speed => typeof v === "string" && (SPEEDS as readonly string[]).includes(v);

function defaultStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSpeed(storage: Storage | null = defaultStorage()): Speed {
  try {
    const v = storage?.getItem(SPEED_KEY);
    return isSpeed(v) ? v : DEFAULT_SPEED;
  } catch {
    return DEFAULT_SPEED;
  }
}

export function saveSpeed(speed: Speed, storage: Storage | null = defaultStorage()): void {
  try {
    storage?.setItem(SPEED_KEY, speed);
  } catch {
    /* storage unavailable: the choice just isn't remembered */
  }
}
