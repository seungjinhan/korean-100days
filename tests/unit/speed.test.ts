import { describe, expect, it } from "vitest";
import { loadSpeed, mp3PlaybackRate, saveSpeed, SPEED_KEY, SPEED_RATE } from "../../src/lib/speed";

function memoryStorage(initial: Record<string, string> = {}): Storage {
  const data = { ...initial };
  return {
    getItem: (k: string) => data[k] ?? null,
    setItem: (k: string, v: string) => void (data[k] = v),
  } as Storage;
}
const throwing = {
  getItem: () => {
    throw new Error("denied");
  },
  setItem: () => {
    throw new Error("denied");
  },
} as unknown as Storage;

describe("speed levels", () => {
  it("maps levels to speech rates", () => {
    expect(SPEED_RATE).toEqual({ slow: 0.6, normal: 0.8, fast: 1.0 });
  });
  it("maps levels to mp3 playbackRate relative to the 0.9 the files were made at", () => {
    expect(mp3PlaybackRate("slow")).toBeCloseTo(0.667, 3);
    expect(mp3PlaybackRate("normal")).toBeCloseTo(0.889, 3);
    expect(mp3PlaybackRate("fast")).toBeCloseTo(1.111, 3);
  });
});

describe("speed storage", () => {
  it("defaults to normal", () => {
    expect(loadSpeed(memoryStorage())).toBe("normal");
    expect(loadSpeed(null)).toBe("normal");
  });
  it("round-trips under its own key", () => {
    const s = memoryStorage();
    saveSpeed("slow", s);
    expect(s.getItem(SPEED_KEY)).toBe("slow");
    expect(loadSpeed(s)).toBe("slow");
  });
  it("treats unknown values as normal", () => {
    for (const bad of ["", "turbo", "0.6", "{}"]) expect(loadSpeed(memoryStorage({ [SPEED_KEY]: bad }))).toBe("normal");
  });
  it("survives a throwing storage", () => {
    expect(loadSpeed(throwing)).toBe("normal");
    expect(() => saveSpeed("fast", throwing)).not.toThrow();
  });
});
