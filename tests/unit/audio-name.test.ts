import { describe, expect, it } from "vitest";
import { audioFileName } from "../../src/lib/audio-name";

describe("audioFileName", () => {
  it("matches the Python sha1 vector", () => {
    expect(audioFileName("안녕하세요")).toBe("e9a95de0add7606b.mp3");
  });
  it("NFD and NFC give the same name", () => {
    expect(audioFileName("안녕하세요".normalize("NFD"))).toBe(audioFileName("안녕하세요".normalize("NFC")));
  });
});
